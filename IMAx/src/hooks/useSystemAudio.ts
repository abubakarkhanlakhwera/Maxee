/**
 * useSystemAudio — System audio capture hook for maxee.
 *
 * Captures system/speaker audio via Tauri WASAPI loopback commands,
 * sends detected speech segments to the backend /api/transcribe endpoint,
 * and processes transcriptions through the chat completion pipeline.
 *
 * Ported from pluely/src/hooks/useSystemAudio.ts, adapted for maxee backend API.
 */
import { useEffect, useState, useCallback, useRef } from "react";
import { api } from "@/lib/api";

// ── Types ───────────────────────────────────────────────────────────────

export interface VadConfig {
  enabled: boolean;
  hop_size: number;
  sensitivity_rms: number;
  peak_threshold: number;
  silence_chunks: number;
  min_speech_chunks: number;
  pre_speech_chunks: number;
  noise_gate_threshold: number;
  max_recording_duration_secs: number;
}

const DEFAULT_VAD_CONFIG: VadConfig = {
  enabled: true,
  hop_size: 1024,
  sensitivity_rms: 0.012,
  peak_threshold: 0.035,
  // ~0.68s of silence ends a turn (32 * 1024/48000). Long enough to ride over
  // normal mid-sentence/thinking pauses; the frontend turn debounce (~1.3s) is
  // the real turn boundary, this just reduces source fragmentation.
  silence_chunks: 32,
  min_speech_chunks: 7,
  pre_speech_chunks: 12,
  noise_gate_threshold: 0.003,
  max_recording_duration_secs: 180,
};

interface AudioTranscription {
  text: string;
  provider: string;
  model: string;
}

const STALE_TRANSCRIPTION_RESULT_MS = 60_000;

/** Audio listening mode — Auto detects questions, General responds on trigger phrase */
export type AudioListenMode = "auto" | "general";
export type TranscriptionStage =
  | "idle"
  | "listening"
  | "audio-detected"
  | "transcribing"
  | "transcribed";

export type UseSystemAudioReturn = ReturnType<typeof useSystemAudio>;

type StoredApiKeyRecord = {
  provider_key?: string;
  api_key?: string;
  is_active?: boolean;
};

const SELECTED_AUDIO_DEVICE_KEY = "imax_audio_device_id";

const getStoredApiKeyForProvider = (
  raw: string | null,
  provider: string,
): string => {
  if (!raw) return "";
  try {
    const parsed = JSON.parse(raw);
    if (Array.isArray(parsed)) {
      const match = parsed.find(
        (entry: StoredApiKeyRecord) =>
          entry?.provider_key === provider &&
          entry?.is_active !== false &&
          typeof entry?.api_key === "string",
      );
      return match?.api_key?.trim() || "";
    }
    if (parsed && typeof parsed === "object") {
      const value = (parsed as Record<string, unknown>)[provider];
      return typeof value === "string" ? value.trim() : "";
    }
  } catch {
    // Ignore malformed localStorage values.
  }
  return "";
};

// ── Hook ────────────────────────────────────────────────────────────────

export function useSystemAudio() {
  const [capturing, setCapturing] = useState(false);
  const [isToggling, setIsToggling] = useState(false);
  const [isProcessing, setIsProcessing] = useState(false);
  const [lastTranscription, setLastTranscription] = useState("");
  const [transcriptions, setTranscriptions] = useState<
    { text: string; timestamp: number }[]
  >([]);
  const [error, setError] = useState("");
  const [vadConfig, setVadConfig] = useState<VadConfig>(DEFAULT_VAD_CONFIG);
  const [recordingProgress, setRecordingProgress] = useState(0);
  const [isContinuousMode, setIsContinuousMode] = useState(false);
  const [isRecordingInContinuousMode, setIsRecordingInContinuousMode] =
    useState(false);
  const [stage, setStage] = useState<TranscriptionStage>("idle");

  // Audio listen mode: "auto" (detect questions) or "general" (respond on trigger)
  const [audioMode, setAudioModeState] = useState<AudioListenMode>(() => {
    try {
      const saved = localStorage.getItem("imax_audio_mode");
      if (saved === "auto" || saved === "general") return saved;
    } catch { /* ignore */ }
    return "auto";
  });

  const abortControllerRef = useRef<AbortController | null>(null);
  const transcriptionSequenceRef = useRef(0);
  const latestAcceptedSequenceRef = useRef(0);
  const inFlightTranscriptionsRef = useRef(0);
  const captureGenerationRef = useRef(0);
  const stageResetTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);

  // Ref mirrors the `capturing` state so the speech-detected listener
  // (registered once on mount) always reads the latest value without
  // needing to re-register and risk losing events during the async gap.
  const capturingRef = useRef(false);

  // ── Tauri Invoke Helper ─────────────────────────────────────────────

  const tauriInvoke = useCallback(
    async <T>(cmd: string, args?: Record<string, unknown>): Promise<T> => {
      try {
        const { invoke } = await import("@tauri-apps/api/core");
        return await invoke<T>(cmd, args);
      } catch (err) {
        const detail =
          err instanceof Error
            ? err.message
            : typeof err === "string"
              ? err
              : JSON.stringify(err);
        throw new Error(
          detail
            ? `Tauri command "${cmd}" failed: ${detail}`
            : `Tauri command "${cmd}" failed`,
        );
      }
    },
    [],
  );

  const tauriListen = useCallback(
    async (event: string, handler: (payload: unknown) => void) => {
      try {
        const { listen } = await import("@tauri-apps/api/event");
        return await listen(event, (e: { payload: unknown }) =>
          handler(e.payload),
        );
      } catch {
        return () => {}; // noop unlisten in browser
      }
    },
    [],
  );

  // ── Load VAD config from localStorage ─────────────────────────────

  useEffect(() => {
    try {
      const saved = localStorage.getItem("imax_vad_config");
      if (saved) {
        const parsed = JSON.parse(saved) as Partial<VadConfig>;
        setVadConfig({
          ...DEFAULT_VAD_CONFIG,
          ...parsed,
          // Roll legacy defaults forward (45 = original, 24 = too-aggressive
          // release that fragmented questions) to the current default, while
          // preserving any genuinely user-customized value.
          silence_chunks:
            parsed.silence_chunks === 45 || parsed.silence_chunks === 24
              ? DEFAULT_VAD_CONFIG.silence_chunks
              : parsed.silence_chunks ?? DEFAULT_VAD_CONFIG.silence_chunks,
        });
      }
    } catch {
      // ignore
    }
  }, []);

  // ── Event listeners (Tauri) ───────────────────────────────────────

  useEffect(() => {
    const unlisteners: (() => void)[] = [];

    (async () => {
      try {
        const isCapturing = await tauriInvoke<boolean>("get_capture_status");
        capturingRef.current = isCapturing;
        setCapturing(isCapturing);
      } catch {
        // Ignore status sync failures outside Tauri.
      }

      unlisteners.push(
        await tauriListen("capture-started", () => {
          capturingRef.current = true;
          setCapturing(true);
          setStage("listening");
          setError("");
        }),
      );
      unlisteners.push(
        await tauriListen("capture-stopped", () => {
          capturingRef.current = false;
          captureGenerationRef.current += 1;
          inFlightTranscriptionsRef.current = 0;
          setCapturing(false);
          setIsProcessing(false);
          setIsContinuousMode(false);
          setIsRecordingInContinuousMode(false);
          setRecordingProgress(0);
          setStage("idle");
        }),
      );
      unlisteners.push(
        await tauriListen("speech-start", () => {
          setStage("audio-detected");
        }),
      );
      unlisteners.push(
        await tauriListen("recording-progress", (payload) => {
          setRecordingProgress(payload as number);
        }),
      );
      unlisteners.push(
        await tauriListen("continuous-recording-start", () => {
          setRecordingProgress(0);
          setIsRecordingInContinuousMode(true);
        }),
      );
      unlisteners.push(
        await tauriListen("continuous-recording-stopped", () => {
          setRecordingProgress(0);
          setIsRecordingInContinuousMode(false);
        }),
      );
      unlisteners.push(
        await tauriListen("audio-encoding-error", (payload) => {
          setError(`Audio error: ${payload}`);
          setIsProcessing(false);
          setIsRecordingInContinuousMode(false);
        }),
      );
      unlisteners.push(
        await tauriListen("speech-discarded", () => {
          // Expected when speech is too short — no error
        }),
      );
    })();

    return () => {
      unlisteners.forEach((u) => u());
      if (stageResetTimerRef.current) {
        clearTimeout(stageResetTimerRef.current);
      }
    };
  }, [tauriInvoke, tauriListen]);

  // ── Helpers: read STT config from localStorage ─────────────────────

  /** Map frontend STT provider IDs to backend provider keys */
  const STT_PROVIDER_MAP: Record<string, string> = {
    "openai-whisper": "openai",
    groq: "groq",
    "deepgram-stt": "deepgram",
    deepgram: "deepgram",
    "google-stt": "google",
    "elevenlabs-stt": "elevenlabs",
    "assemblyai-stt": "assemblyai",
    "azure-stt": "azure",
  };

  const getSttConfig = useCallback(() => {
    let provider = "openai";
    let apiKey = "";
    let model: string | undefined;

    try {
      // 1. Read selected STT provider from app context (persisted in localStorage)
      const savedStt = localStorage.getItem("imax_selected_stt_provider");
      if (savedStt) {
        const parsed = JSON.parse(savedStt);
        if (parsed.provider) {
          provider = STT_PROVIDER_MAP[parsed.provider] || "openai";
        }
        // STT provider config may carry its own api_key variable
        if (parsed.variables?.api_key) {
          apiKey = parsed.variables.api_key;
        }
        // Read model from saved STT config (set via settings dropdown)
        if (parsed.variables?.model) {
          model = parsed.variables.model;
        }
      }
    } catch {
      /* use defaults */
    }

    // 2. If no key from STT provider config, try the general API keys store
    if (!apiKey) {
      try {
        const savedKeys = localStorage.getItem("imax_api_keys");
        apiKey = getStoredApiKeyForProvider(savedKeys, provider);
      } catch {
        /* ignore */
      }
    }

    return { provider, apiKey, model };
  }, []);

  const getSelectedAudioDeviceId = useCallback((): string | null => {
    try {
      const selected = localStorage.getItem(SELECTED_AUDIO_DEVICE_KEY);
      return selected?.trim() || null;
    } catch {
      return null;
    }
  }, []);

  // ── Speech detection → transcription pipeline ─────────────────────
  // Registered ONCE on mount.  Uses capturingRef to read latest state
  // without re-registering the listener (avoids async gap where events
  // would be silently dropped during listener teardown/setup).

  useEffect(() => {
    let unlisten: (() => void) | undefined;

    (async () => {
      unlisten = await tauriListen(
        "speech-detected",
        async (payload) => {
          if (!capturingRef.current) {
            console.debug("[STT] speech-detected ignored — not capturing");
            return;
          }

          const base64Audio = payload as string;
          const detectedAt = Date.now();
          const sequence = ++transcriptionSequenceRef.current;
          const captureGeneration = captureGenerationRef.current;
          console.debug(`[STT] speech detected (${Math.round(base64Audio.length / 1024)}KB)`);
          inFlightTranscriptionsRef.current += 1;
          setIsProcessing(true);
          setStage("transcribing");

          try {
            // Read user's STT provider + API key + model from localStorage
            const { provider, apiKey, model } = getSttConfig();
            console.debug(`[STT] transcribing via ${provider} (model=${model || "default"}, hasKey=${!!apiKey})`);

            if (!apiKey) {
              const msg = `No API key for STT provider "${provider}". Configure one in Settings → STT.`;
              console.warn(`[STT] ${msg}`);
              setError(msg);
              setIsProcessing(false);
              return;
            }

            // Send to backend transcription endpoint
            const result = await api.post<AudioTranscription>(
              "/api/transcribe",
              {
                audio_base64: base64Audio,
                provider,
                api_key: apiKey || undefined,
                model: model || undefined,
              },
            );

            if (result.text?.trim()) {
              const text = result.text.trim();
              const resultAgeMs = Date.now() - detectedAt;
              if (
                captureGeneration !== captureGenerationRef.current ||
                !capturingRef.current
              ) {
                console.debug("[STT] ignoring transcription from inactive capture session");
                return;
              }
              if (resultAgeMs > STALE_TRANSCRIPTION_RESULT_MS) {
                console.warn(
                  `[STT] dropping stale transcription result (${Math.round(resultAgeMs / 1000)}s old)`,
                );
                return;
              }
              console.debug("[STT] transcription received");
              setTranscriptions((prev) => [
                ...prev,
                { text, timestamp: detectedAt },
              ]);
              if (sequence >= latestAcceptedSequenceRef.current) {
                latestAcceptedSequenceRef.current = sequence;
                setLastTranscription(text);
              }
              setError("");
              setStage("transcribed");
              if (stageResetTimerRef.current) {
                clearTimeout(stageResetTimerRef.current);
              }
              stageResetTimerRef.current = setTimeout(() => {
                if (capturingRef.current) setStage("listening");
              }, 1500);
            } else {
              console.warn("[STT] empty transcription received");
              setError("Empty transcription received");
            }
          } catch (err) {
            const msg =
              err instanceof Error ? err.message : "Transcription failed";
            console.error(`[STT] transcription error: ${msg}`);
            setError(msg);
          } finally {
            inFlightTranscriptionsRef.current = Math.max(
              0,
              inFlightTranscriptionsRef.current - 1,
            );
            setIsProcessing(inFlightTranscriptionsRef.current > 0);
          }
        },
      );
    })();

    return () => {
      if (unlisten) unlisten();
    };
  }, [tauriListen, getSttConfig]);  // eslint-disable-line react-hooks/exhaustive-deps

  // ── Start capture ─────────────────────────────────────────────────

  const startCapture = useCallback(async () => {
    setIsToggling(true);
    try {
      setError("");

      // Pre-check: is STT provider configured with an API key?
      const { provider, apiKey } = getSttConfig();
      if (!apiKey) {
        console.warn(`[STT] No API key for provider "${provider}". Configure in Settings > STT.`);
        setError(`No API key for STT provider "${provider}". Configure one in Settings > Speech-to-Text.`);
        return;
      }

      const hasAccess = await tauriInvoke<boolean>(
        "check_system_audio_access",
      );
      if (!hasAccess) {
        setError(
          "System audio access not available. Check your audio setup.",
        );
        return;
      }

      const isContinuous = !vadConfig.enabled;
      captureGenerationRef.current += 1;
      setTranscriptions([]);
      setLastTranscription("");
      latestAcceptedSequenceRef.current = 0;
      console.debug(`[STT] starting capture (mode=${isContinuous ? 'continuous' : 'vad'}, provider=${provider})`);

      // Force-stop any stale native task first so the UI toggle can recover
      // from desynced frontend/backend capture state.
      await tauriInvoke("stop_system_audio_capture");
      await tauriInvoke("start_system_audio_capture", {
        vadConfig,
        deviceId: getSelectedAudioDeviceId(),
      });
      const nativeCapturing = await tauriInvoke<boolean>("get_capture_status");
      if (!nativeCapturing) {
        throw new Error("System audio did not start. Check your playback device and try again.");
      }

      capturingRef.current = true;
      setCapturing(true);
      setStage("listening");
      setIsContinuousMode(isContinuous);
      setRecordingProgress(0);
      if (isContinuous) {
        setIsRecordingInContinuousMode(false);
      }
      console.debug("[STT] audio capture started");
    } catch (err) {
      const msg = err instanceof Error ? err.message : String(err);
      console.error(`[STT] startCapture error: ${msg}`);
      capturingRef.current = false;
      captureGenerationRef.current += 1;
      inFlightTranscriptionsRef.current = 0;
      setCapturing(false);
      setError(msg);
    } finally {
      setIsToggling(false);
    }
  }, [vadConfig, tauriInvoke, getSttConfig, getSelectedAudioDeviceId]);

  // ── Stop capture ──────────────────────────────────────────────────

  const stopCapture = useCallback(async () => {
    setIsToggling(true);
    try {
      if (abortControllerRef.current) {
        abortControllerRef.current.abort();
        abortControllerRef.current = null;
      }

      await tauriInvoke("stop_system_audio_capture");
      const nativeCapturing = await tauriInvoke<boolean>("get_capture_status");
      if (nativeCapturing) {
        throw new Error("System audio is still active. Try stopping it again.");
      }
      console.debug("[STT] audio capture stopped");

      capturingRef.current = false;
      captureGenerationRef.current += 1;
      inFlightTranscriptionsRef.current = 0;
      setCapturing(false);
      setIsProcessing(false);
      setIsContinuousMode(false);
      setIsRecordingInContinuousMode(false);
      setRecordingProgress(0);
      setLastTranscription("");
      setError("");
      setStage("idle");
    } catch (err) {
      setError(`Failed to stop: ${err}`);
    } finally {
      setIsToggling(false);
    }
  }, [tauriInvoke]);

  // ── Continuous recording controls ─────────────────────────────────

  const startContinuousRecording = useCallback(async () => {
    try {
      setRecordingProgress(0);
      setError("");
      await tauriInvoke("start_system_audio_capture", {
        vadConfig,
        deviceId: getSelectedAudioDeviceId(),
      });
    } catch (err) {
      setError(`Failed to start recording: ${err}`);
    }
  }, [vadConfig, tauriInvoke, getSelectedAudioDeviceId]);

  const stopContinuousRecording = useCallback(async () => {
    try {
      await tauriInvoke("manual_stop_continuous");
      setIsProcessing(true);
    } catch (err) {
      setError(`Failed to stop recording: ${err}`);
    }
  }, [tauriInvoke]);

  const ignoreContinuousRecording = useCallback(async () => {
    try {
      if (!isContinuousMode || !isRecordingInContinuousMode) return;
      await tauriInvoke("stop_system_audio_capture");
      setRecordingProgress(0);
      setIsProcessing(false);
      setIsRecordingInContinuousMode(false);
    } catch (err) {
      setError(`Failed to ignore recording: ${err}`);
    }
  }, [isContinuousMode, isRecordingInContinuousMode, tauriInvoke]);

  // ── Update VAD config ─────────────────────────────────────────────

  const updateVadConfig = useCallback(
    async (newConfig: Partial<VadConfig>) => {
      const updated = { ...vadConfig, ...newConfig };
      setVadConfig(updated);
      try {
        localStorage.setItem("imax_vad_config", JSON.stringify(updated));
        await tauriInvoke("update_vad_config", { config: updated });
      } catch {
        // ignore — not critical
      }
    },
    [vadConfig, tauriInvoke],
  );

  const clearTranscriptions = useCallback(() => {
    setTranscriptions([]);
    setLastTranscription("");
    latestAcceptedSequenceRef.current = 0;
  }, []);

  const setAudioMode = useCallback((mode: AudioListenMode) => {
    setAudioModeState(mode);
    try {
      localStorage.setItem("imax_audio_mode", mode);
    } catch { /* ignore */ }
  }, []);

  return {
    // State
    capturing,
    isToggling,
    isProcessing,
    lastTranscription,
    transcriptions,
    error,
    vadConfig,
    recordingProgress,
    isContinuousMode,
    isRecordingInContinuousMode,
    audioMode,
    stage,

    // Actions
    startCapture,
    stopCapture,
    startContinuousRecording,
    stopContinuousRecording,
    ignoreContinuousRecording,
    updateVadConfig,
    setLastTranscription,
    clearTranscriptions,
    setAudioMode,
  };
}
