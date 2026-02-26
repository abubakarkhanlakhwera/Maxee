/**
 * useSystemAudio — System audio capture hook for IMAx.
 *
 * Captures system/speaker audio via Tauri WASAPI loopback commands,
 * sends detected speech segments to the backend /api/transcribe endpoint,
 * and processes transcriptions through the chat completion pipeline.
 *
 * Ported from pluely/src/hooks/useSystemAudio.ts, adapted for IMAx backend API.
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
  silence_chunks: 45,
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

/** Audio listening mode — Auto detects questions, General responds on trigger phrase */
export type AudioListenMode = "auto" | "general";

export type UseSystemAudioReturn = ReturnType<typeof useSystemAudio>;

// ── Hook ────────────────────────────────────────────────────────────────

export function useSystemAudio() {
  const [capturing, setCapturing] = useState(false);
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

  // Audio listen mode: "auto" (detect questions) or "general" (respond on trigger)
  const [audioMode, setAudioModeState] = useState<AudioListenMode>(() => {
    try {
      const saved = localStorage.getItem("imax_audio_mode");
      if (saved === "auto" || saved === "general") return saved;
    } catch { /* ignore */ }
    return "auto";
  });

  const abortControllerRef = useRef<AbortController | null>(null);

  // ── Tauri Invoke Helper ─────────────────────────────────────────────

  const tauriInvoke = useCallback(
    async <T>(cmd: string, args?: Record<string, unknown>): Promise<T> => {
      try {
        const { invoke } = await import("@tauri-apps/api/core");
        return await invoke<T>(cmd, args);
      } catch {
        throw new Error(`Tauri command "${cmd}" failed or not available`);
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
      if (saved) setVadConfig(JSON.parse(saved));
    } catch {
      // ignore
    }
  }, []);

  // ── Event listeners (Tauri) ───────────────────────────────────────

  useEffect(() => {
    const unlisteners: (() => void)[] = [];

    (async () => {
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
    };
  }, [tauriListen]);

  // ── Helpers: read STT config from localStorage ─────────────────────

  /** Map frontend STT provider IDs to backend provider keys */
  const STT_PROVIDER_MAP: Record<string, string> = {
    "openai-whisper": "openai",
    groq: "groq",
    deepgram: "deepgram",
  };

  const getSttConfig = useCallback(() => {
    let provider = "openai";
    let apiKey = "";

    try {
      // 1. Read selected STT provider from app context (persisted in localStorage)
      const savedStt = localStorage.getItem("imax_selected_stt_provider");
      if (savedStt) {
        const parsed = JSON.parse(savedStt);
        if (parsed.provider) {
          provider = STT_PROVIDER_MAP[parsed.provider] || "openai";
        }
        // STT provider config may carry its own API_KEY variable
        if (parsed.variables?.API_KEY) {
          apiKey = parsed.variables.API_KEY;
        }
      }
    } catch {
      /* use defaults */
    }

    // 2. If no key from STT provider config, try the general API keys store
    if (!apiKey) {
      try {
        const savedKeys = localStorage.getItem("imax_api_keys");
        if (savedKeys) {
          const keys = JSON.parse(savedKeys);
          // Map: backend "openai" → keys["openai"], "groq" → keys["groq"]
          apiKey = keys[provider] || "";
        }
      } catch {
        /* ignore */
      }
    }

    return { provider, apiKey };
  }, []);

  // ── Speech detection → transcription pipeline ─────────────────────

  useEffect(() => {
    let unlisten: (() => void) | undefined;

    (async () => {
      unlisten = await tauriListen(
        "speech-detected",
        async (payload) => {
          if (!capturing) return;

          const base64Audio = payload as string;
          setIsProcessing(true);

          try {
            // Read user's STT provider + API key from localStorage
            const { provider, apiKey } = getSttConfig();

            // Send to backend transcription endpoint
            const result = await api.post<AudioTranscription>(
              "/api/transcribe",
              {
                audio_base64: base64Audio,
                provider,
                api_key: apiKey || undefined,
              },
            );

            if (result.text?.trim()) {
              const text = result.text.trim();
              setLastTranscription(text);
              setTranscriptions((prev) => [
                ...prev,
                { text, timestamp: Date.now() },
              ]);
              setError("");
            } else {
              setError("Empty transcription received");
            }
          } catch (err) {
            const msg =
              err instanceof Error ? err.message : "Transcription failed";
            setError(msg);
          } finally {
            setIsProcessing(false);
          }
        },
      );
    })();

    return () => {
      if (unlisten) unlisten();
    };
  }, [capturing, tauriListen]);

  // ── Start capture ─────────────────────────────────────────────────

  const startCapture = useCallback(async () => {
    try {
      setError("");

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
      setCapturing(true);
      setIsContinuousMode(isContinuous);
      setRecordingProgress(0);

      if (isContinuous) {
        setIsRecordingInContinuousMode(false);
        return;
      }

      // VAD mode — start immediately
      await tauriInvoke("stop_system_audio_capture");
      await tauriInvoke("start_system_audio_capture", {
        vadConfig,
        deviceId: null,
      });
    } catch (err) {
      const msg = err instanceof Error ? err.message : String(err);
      setError(msg);
    }
  }, [vadConfig, tauriInvoke]);

  // ── Stop capture ──────────────────────────────────────────────────

  const stopCapture = useCallback(async () => {
    try {
      if (abortControllerRef.current) {
        abortControllerRef.current.abort();
        abortControllerRef.current = null;
      }

      await tauriInvoke("stop_system_audio_capture");

      setCapturing(false);
      setIsProcessing(false);
      setIsContinuousMode(false);
      setIsRecordingInContinuousMode(false);
      setRecordingProgress(0);
      setLastTranscription("");
      setError("");
    } catch (err) {
      setError(`Failed to stop: ${err}`);
    }
  }, [tauriInvoke]);

  // ── Continuous recording controls ─────────────────────────────────

  const startContinuousRecording = useCallback(async () => {
    try {
      setRecordingProgress(0);
      setError("");
      await tauriInvoke("start_system_audio_capture", {
        vadConfig,
        deviceId: null,
      });
    } catch (err) {
      setError(`Failed to start recording: ${err}`);
    }
  }, [vadConfig, tauriInvoke]);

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
    isProcessing,
    lastTranscription,
    transcriptions,
    error,
    vadConfig,
    recordingProgress,
    isContinuousMode,
    isRecordingInContinuousMode,
    audioMode,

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
