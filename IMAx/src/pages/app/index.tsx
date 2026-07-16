import { useState, useMemo, useEffect, useCallback, useRef } from "react";
import { ChatArea } from "./components/completion/ChatArea";
import { CompletionInput } from "./components/completion/CompletionInput";
import { TranscriptPanel } from "@/components/TranscriptPanel";
import { ThreadList } from "@/components/ThreadList";
import { useAppOverlay, useCompletion, useSystemAudio, useThreads, useModes, useShortcuts, usePromoAccess } from "@/hooks";
import { useApp } from "@/contexts/app.context";
import { ModeSelector } from "@/components/ModeSelector";
import { ScreenPicker } from "@/components/ScreenPicker";
import { AudioModePicker } from "@/components/AudioModePicker";
import { useSession } from "@/contexts/session.context";
import { useTheme } from "@/contexts/theme.context";
import { isQuestion, detectTriggerPhrase, stripTriggerPhrase } from "@/lib/audioTriggers";
import {
  SquareIcon,
  GripVerticalIcon,
  XIcon,
  HomeIcon,
  SparklesIcon,
  MessageSquareIcon,
  HelpCircleIcon,
  RefreshCwIcon,
  ZapIcon,
  DollarSignIcon,
  ShieldIcon,
  ShieldOffIcon,
  ListIcon,
  FilePlus2Icon,
  FileTextIcon,
  ImageIcon,
  Maximize2Icon,
  Minimize2Icon,
  BrainIcon,
  GlobeIcon,
  ChevronDown,
} from "lucide-react";
import { ErrorBoundary } from "react-error-boundary";
import { ErrorLayout } from "@/layouts";
import { SyncManager } from "@/components/SyncManager";
import { FILE_INPUT_ACCEPT, formatFileSize } from "@/config";

type OverlayTab = "chat" | "threads" | "transcript";
const LIVE_TRANSCRIPT_CONTEXT_MAX_AGE_MS = 90_000;
type PipelineStage =
  | "idle"
  | "listening"
  | "audio-detected"
  | "transcribing"
  | "transcribed"
  | "sending-to-model"
  | "reasoning"
  | "generating-response"
  | "response-ready";

// Icon map for mode quick actions
const ICON_MAP: Record<string, React.ReactNode> = {
  sparkles: <SparklesIcon className="size-3" />,
  "message-circle": <MessageSquareIcon className="size-3" />,
  "help-circle": <HelpCircleIcon className="size-3" />,
  list: <RefreshCwIcon className="size-3" />,
  star: <SparklesIcon className="size-3" />,
  shield: <ShieldIcon className="size-3" />,
  target: <ZapIcon className="size-3" />,
  "dollar-sign": <DollarSignIcon className="size-3" />,
  clipboard: <ListIcon className="size-3" />,
  lightbulb: <SparklesIcon className="size-3" />,
  "book-open": <ListIcon className="size-3" />,
  "file-text": <ListIcon className="size-3" />,
};

const FALLBACK_QUICK_ACTIONS = [
  { label: "Assist", icon: <SparklesIcon className="size-3" />, prompt: "Assist me with the current context." },
  { label: "Say what?", icon: <MessageSquareIcon className="size-3" />, prompt: "What should I say?" },
  { label: "Follow-up", icon: <HelpCircleIcon className="size-3" />, prompt: "Suggest follow-up questions." },
  { label: "Recap", icon: <RefreshCwIcon className="size-3" />, prompt: "Give me a quick recap." },
];

const formatTimer = (ms: number): string => {
  const totalSeconds = Math.floor(ms / 1000);
  const hours = Math.floor(totalSeconds / 3600);
  const minutes = Math.floor((totalSeconds % 3600) / 60);
  const seconds = totalSeconds % 60;
  const pad = (n: number) => n.toString().padStart(2, "0");
  if (hours > 0) return `${pad(hours)}:${pad(minutes)}:${pad(seconds)}`;
  return `${pad(minutes)}:${pad(seconds)}`;
};

const formatCost = (cost: number): string => {
  if (cost === 0) return "$0.00";
  if (cost < 0.01) return `$${cost.toFixed(6)}`;
  if (cost < 1) return `$${cost.toFixed(4)}`;
  return `$${cost.toFixed(2)}`;
};

const App = () => {
  const { isHidden } = useAppOverlay();
  const { selectedAIProvider, customizable, toggleContentProtected } = useApp();
  const { getQuickActions } = useModes();
  const { status, endSession, pauseSession, elapsed, currentSession, updateSessionMeta } = useSession();
  const completion = useCompletion(currentSession?.id);
  const systemAudio = useSystemAudio();
  const { hasAccess: hasPromoAccess } = usePromoAccess();
  const threadList = useThreads({ enabled: hasPromoAccess });
  // Register global shortcuts on mount — reads bindings from localStorage
  // and calls invoke("update_shortcuts") to register them with the OS.
  useShortcuts();
  const [activeTab, setActiveTab] = useState<OverlayTab>("chat");
  const [useScreen, setUseScreen] = useState(false);
  const [selectedMonitor, setSelectedMonitor] = useState<number | null>(null);
  const [isCapturing, setIsCapturing] = useState(false);
  const [smartMode, setSmartMode] = useState(true);
  const stealth = customizable.stealth.contentProtected;
  const [reasoningEnabled, setReasoningEnabled] = useState(true); // reasoning toggle for reasoning models
  const [webSearchEnabled, setWebSearchEnabled] = useState(false); // web search toggle for OpenAI models
  const [selectedEffort, setSelectedEffort] = useState<"low" | "medium" | "high">("medium"); // reasoning effort level
  const [showEffortDropdown, setShowEffortDropdown] = useState(false); // dropdown visibility
  const [showContextPanel, setShowContextPanel] = useState(false);
  const contextFileInputRef = useRef<HTMLInputElement>(null);

  // Close effort dropdown on any click outside
  useEffect(() => {
    if (!showEffortDropdown) return;
    const close = () => setShowEffortDropdown(false);
    const timer = setTimeout(() => document.addEventListener("click", close), 0);
    return () => { clearTimeout(timer); document.removeEventListener("click", close); };
  }, [showEffortDropdown]);

  const { transparency, onSetTransparency } = useTheme();
  // Compute overlay opacity from theme transparency (0–100 → 1.0–0.0)
  const overlayOpacity = (100 - transparency) / 100;
  const [isMaximized, setIsMaximized] = useState(false);

  // ── Model capability detection ──────────────────────────────────────
  // Based on official OpenAI docs per model family:
  //   o1*          → reasoning: yes, web search: NO (doesn't support tools)
  //   o3*, o4*     → reasoning: yes, web search: yes (not at "minimal" effort)
  //   gpt-5*       → reasoning: yes, web search: yes (not at "minimal" effort)
  //   gpt-4o/4.1/* → reasoning: no,  web search: yes
  //   Non-OpenAI   → neither toggle shown
  const currentModel = (completion as any)?.model || selectedAIProvider?.variables?.model || "";
  const modelCapabilities = useMemo(() => {
    const provider = (selectedAIProvider?.provider || "").toLowerCase();
    const m = currentModel.toLowerCase();
    if (provider !== "openai") return { reasoning: false, webSearch: false };
    const isO1 = m.startsWith("o1");
    const isReasoning = ["o1", "o3", "o4", "gpt-5"].some((p) => m.startsWith(p));
    return { reasoning: isReasoning, webSearch: !isO1 };
  }, [selectedAIProvider?.provider, currentModel]);

  // Reasoning effort value based on toggle and selected level
  const reasoningEffort = modelCapabilities.reasoning && !reasoningEnabled ? "none" : modelCapabilities.reasoning && reasoningEnabled ? selectedEffort : undefined;

  // Auto-reset toggles when switching to a model that doesn't support them
  useEffect(() => {
    if (!modelCapabilities.webSearch && webSearchEnabled) setWebSearchEnabled(false);
  }, [modelCapabilities.webSearch]);
  useEffect(() => {
    if (!modelCapabilities.reasoning && !reasoningEnabled) setReasoningEnabled(true);
  }, [modelCapabilities.reasoning]);

  // Keep a ref to the latest completion object so event listeners never use stale closures
  const completionRef = useRef(completion);
  completionRef.current = completion;

  // Refs for transparency to avoid stale closure in shortcut handlers
  const transparencyRef = useRef(transparency);
  transparencyRef.current = transparency;
  const onSetTransparencyRef = useRef(onSetTransparency);
  onSetTransparencyRef.current = onSetTransparency;

  // Ref for system audio to avoid stale closure — prevents listener leaks
  const systemAudioRef = useRef(systemAudio);
  systemAudioRef.current = systemAudio;

  // Ref for reasoning effort so event listeners use current value
  const reasoningEffortRef = useRef(reasoningEffort);
  reasoningEffortRef.current = reasoningEffort;

  // Ref for web search so event listeners use current value
  const webSearchRef = useRef(webSearchEnabled);
  webSearchRef.current = webSearchEnabled;

  // Capture the selected (or primary) monitor screenshot and attach it
  const captureScreen = useCallback(async () => {
    if (isCapturing) return;
    setIsCapturing(true);
    try {
      const { invoke } = await import("@tauri-apps/api/core");
      // If no monitor explicitly selected, default to 0 (primary)
      const monitorIdx = selectedMonitor ?? 0;
      const base64: string = await invoke("capture_monitor_screenshot", {
        monitorIndex: monitorIdx,
      });
      // Convert base64 to a File-like Blob and attach
      const byteChars = atob(base64);
      const bytes = new Uint8Array(byteChars.length);
      for (let i = 0; i < byteChars.length; i++) bytes[i] = byteChars.charCodeAt(i);
      const blob = new Blob([bytes], { type: "image/jpeg" });
      const file = new File([blob], `screenshot-${Date.now()}.jpg`, { type: "image/jpeg" });
      completion.addFiles?.([file]);
    } catch (err) {
      console.error("Screen capture failed:", err);
    } finally {
      setIsCapturing(false);
    }
  }, [isCapturing, selectedMonitor, completion]);

  // Toggle screen capture: activate/deactivate, and when activating capture immediately
  const handleScreenToggle = useCallback(async () => {
    const next = !useScreen;
    setUseScreen(next);
    if (next) {
      await captureScreen();
    }
  }, [useScreen, captureScreen]);

  const handleContextFileChange = useCallback(
    (event: React.ChangeEvent<HTMLInputElement>) => {
      const files = Array.from(event.target.files || []);
      if (files.length > 0) {
        completion.addMeetingContextFiles?.(files);
      }
      event.target.value = "";
    },
    [completion],
  );

  const meetingContextSummary = useMemo(() => {
    const textBytes = new Blob([completion.meetingContextText || ""]).size;
    const fileBytes = completion.meetingContextFiles.reduce(
      (sum, file) => sum + (file.size || 0),
      0,
    );
    const parts = [];
    if (completion.meetingContextText.trim()) parts.push("text");
    if (completion.meetingContextFiles.length > 0) {
      parts.push(`${completion.meetingContextFiles.length} file${completion.meetingContextFiles.length === 1 ? "" : "s"}`);
    }
    return {
      active: parts.length > 0,
      label: parts.length > 0 ? parts.join(" + ") : "No context attached",
      size: formatFileSize(textBytes + fileBytes),
    };
  }, [completion.meetingContextText, completion.meetingContextFiles]);

  const combinedTranscriptions = useMemo(
    () =>
      systemAudio.transcriptions.map((item) => ({
        ...item,
        source: "system" as const,
      })),
    [systemAudio.transcriptions],
  );
  const latestLiveTranscript = useMemo(
    () => combinedTranscriptions[combinedTranscriptions.length - 1],
    [combinedTranscriptions],
  );

  const activeAudioSources = useMemo(() => {
    const sources: string[] = [];
    if (systemAudio.capturing) sources.push("system");
    return sources;
  }, [systemAudio.capturing]);

  const liveStatus = useMemo(
    () => [
      {
        label: "Interviewer",
        active: systemAudio.capturing,
        detail: activeAudioSources.length > 0
          ? activeAudioSources.join("+")
          : systemAudio.capturing
          ? systemAudio.audioMode === "auto"
            ? "auto"
            : "manual"
          : "off",
      },
      {
        label: "Screen",
        active: useScreen,
        detail: useScreen ? "on" : "off",
      },
      {
        label: "Context",
        active: meetingContextSummary.active,
        detail: meetingContextSummary.active
          ? `${completion.meetingContextFiles.length || 1}`
          : "off",
      },
      {
        label: "Smart",
        active: smartMode,
        detail: smartMode ? "on" : "off",
      },
    ],
    [
      completion.meetingContextFiles.length,
      meetingContextSummary.active,
      activeAudioSources,
      smartMode,
      systemAudio.audioMode,
      systemAudio.capturing,
      useScreen,
    ],
  );

  const captureError = systemAudio.error;

  const [pipelineStage, setPipelineStage] = useState<PipelineStage>("idle");
  const pipelineTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  const lastAssistantCountRef = useRef(0);

  const setPacedPipelineStage = useCallback(
    (nextStage: PipelineStage, holdMs = 900) => {
      if (pipelineTimerRef.current) {
        clearTimeout(pipelineTimerRef.current);
        pipelineTimerRef.current = null;
      }
      setPipelineStage(nextStage);
      if (
        nextStage === "transcribed" ||
        nextStage === "response-ready"
      ) {
        pipelineTimerRef.current = setTimeout(() => {
          setPipelineStage(
            systemAudio.capturing
              ? "listening"
              : "idle",
          );
        }, holdMs);
      }
    },
    [systemAudio.capturing],
  );

  useEffect(() => {
    const nextStage =
      systemAudio.stage === "transcribing"
        ? "transcribing"
        : systemAudio.stage === "audio-detected"
          ? "audio-detected"
          : systemAudio.stage === "transcribed"
            ? "transcribed"
            : systemAudio.capturing
              ? "listening"
              : "idle";
    setPacedPipelineStage(nextStage, nextStage === "transcribed" ? 1500 : 900);
  }, [
    setPacedPipelineStage,
    systemAudio.capturing,
    systemAudio.stage,
  ]);

  useEffect(() => {
    if (completion.isLoading) {
      setPacedPipelineStage(
        completion.response
          ? "generating-response"
          : completion.reasoningContent
            ? "reasoning"
            : "sending-to-model",
      );
      return;
    }

    const assistantCount = completion.conversationHistory.filter(
      (message) => message.role === "assistant",
    ).length;
    if (assistantCount > lastAssistantCountRef.current) {
      lastAssistantCountRef.current = assistantCount;
      setPacedPipelineStage("response-ready", 1800);
    }
  }, [
    completion.conversationHistory,
    completion.isLoading,
    completion.reasoningContent,
    completion.response,
    setPacedPipelineStage,
  ]);

  useEffect(
    () => () => {
      if (pipelineTimerRef.current) clearTimeout(pipelineTimerRef.current);
    },
    [],
  );

  const emptyHint = useMemo(() => {
    if (systemAudio.capturing) {
      return `Listening via ${activeAudioSources.join(" + ")}`;
    }
    return "Turn on system audio, then ask for help anytime";
  }, [activeAudioSources, systemAudio.capturing]);

  const chatActivityStatus = useMemo(() => {
    if (completion.isLoading) {
      if (completion.response && completion.reasoningContent) {
        return "Generating final response...";
      }
      if (completion.response) return "Model is responding...";
      if (completion.reasoningContent) return "Reasoning...";
      return "Sending message to model...";
    }

    switch (pipelineStage) {
      case "audio-detected":
        return "Audio detected";
      case "transcribing":
        return "Transcribing audio...";
      case "transcribed":
        return "Transcription completed";
      case "response-ready":
        return "Ready for next input";
      case "listening":
        return "Listening...";
      case "idle":
        return systemAudio.capturing ? "Listening..." : undefined;
      default:
        return undefined;
    }
  }, [
    completion.isLoading,
    completion.reasoningContent,
    completion.response,
    pipelineStage,
    systemAudio.capturing,
  ]);

  const emptyActions = useMemo(() => {
    if (systemAudio.capturing) return null;

    return (
      <div className="flex flex-wrap items-center justify-center gap-1.5">
        {!systemAudio.capturing && (
          <button
            onClick={() => systemAudio.startCapture()}
            disabled={systemAudio.isToggling}
            className="rounded-full bg-emerald-500 px-3 py-1 text-[11px] font-medium text-white shadow-[0_0_18px_rgba(16,185,129,0.18)] transition-colors hover:bg-emerald-400 disabled:cursor-wait disabled:opacity-70"
          >
            {systemAudio.isToggling ? "Starting..." : "Start interviewer audio"}
          </button>
        )}
      </div>
    );
  }, [
    systemAudio.capturing,
    systemAudio.isToggling,
    systemAudio.startCapture,
  ]);

  const toggleStealth = async () => {
    const next = !stealth;
    try {
      const { getCurrentWindow } = await import("@tauri-apps/api/window");
      const win = getCurrentWindow();
      await win.setContentProtected(next);
      await toggleContentProtected(next);
    } catch {
      // Browser fallback — just toggle the UI state
      await toggleContentProtected(next);
    }
  };

  const handleToggleMaximize = useCallback(async () => {
    try {
      const { invoke } = await import("@tauri-apps/api/core");
      const maximized: boolean = await invoke("toggle_maximize_overlay");
      setIsMaximized(maximized);
    } catch { /* not in tauri */ }
  }, []);

  // Listen for global shortcut-action events from Rust
  useEffect(() => {
    let cancelled = false;
    let unlisten: (() => void) | null = null;
    let unlistenScreenshot: (() => void) | null = null;
    let unlistenAudioToggle: (() => void) | null = null;
    (async () => {
      try {
        const { listen } = await import("@tauri-apps/api/event");
        if (cancelled) return;
        const { invoke } = await import("@tauri-apps/api/core");
        const { getCurrentWindow } = await import("@tauri-apps/api/window");
        if (cancelled) return;

        // Listen for cross-window audio toggle request (from OverlayBar button)
        unlistenAudioToggle = await listen("system-audio-toggle", () => {
          if (systemAudioRef.current.capturing) {
            systemAudioRef.current.stopCapture();
          } else {
            systemAudioRef.current.startCapture();
          }
        });

        // Listen for screenshot-captured events from the capture overlay
        unlistenScreenshot = await listen<{ image: string }>("screenshot-captured", (event) => {
          try {
            const base64 = event.payload.image;
            const byteChars = atob(base64);
            const bytes = new Uint8Array(byteChars.length);
            for (let i = 0; i < byteChars.length; i++) bytes[i] = byteChars.charCodeAt(i);
            const blob = new Blob([bytes], { type: "image/jpeg" });
            const file = new File([blob], `screenshot-${Date.now()}.jpg`, { type: "image/jpeg" });
            completionRef.current.addFiles?.([file]);
          } catch (err) {
            console.error("Failed to process screenshot:", err);
          }
        });

        unlisten = await listen<{ action: string }>("shortcut-action", async (event) => {
          switch (event.payload.action) {
            case "toggle_window": {
              const win = getCurrentWindow();
              const visible = await win.isVisible();
              if (visible) {
                await win.hide();
                // Also hide dashboard if it exists
                try {
                  const { WebviewWindow } = await import("@tauri-apps/api/webviewWindow");
                  const dashboard = await WebviewWindow.getByLabel("dashboard");
                  if (dashboard) await dashboard.hide();
                } catch { /* no dashboard */ }
              } else {
                await win.show();
                await win.setFocus();
              }
              break;
            }
            case "focus_input": {
              // Query DOM for the text input inside CompletionInput
              const input = document.querySelector<HTMLInputElement>('input[placeholder]');
              input?.focus();
              break;
            }
            case "move_window_up":
              await invoke("move_window", { dx: 0, dy: -12 });
              break;
            case "move_window_down":
              await invoke("move_window", { dx: 0, dy: 12 });
              break;
            case "move_window_left":
              await invoke("move_window", { dx: -12, dy: 0 });
              break;
            case "move_window_right":
              await invoke("move_window", { dx: 12, dy: 0 });
              break;
            case "increase_opacity":
              onSetTransparencyRef.current(Math.max(0, transparencyRef.current - 10));
              break;
            case "decrease_opacity":
              onSetTransparencyRef.current(Math.min(85, transparencyRef.current + 10));
              break;
            case "toggle_maximize":
              try {
                const maximized: boolean = await invoke("toggle_maximize_overlay");
                setIsMaximized(maximized);
              } catch { /* not in tauri */ }
              break;
            case "screenshot":
              // Ctrl+Shift+S — capture the monitor the session window is on, attach only (no send)
              try {
                const base64: string = await invoke("capture_overlay_monitor");
                const byteChars = atob(base64);
                const bytes = new Uint8Array(byteChars.length);
                for (let i = 0; i < byteChars.length; i++) bytes[i] = byteChars.charCodeAt(i);
                const blob = new Blob([bytes], { type: "image/jpeg" });
                const file = new File([blob], `screenshot-${Date.now()}.jpg`, { type: "image/jpeg" });
                completionRef.current.addFiles?.([file]);
              } catch { /* capture not available */ }
              break;
            case "screenshot_capture": {
              // Ctrl+Shift+X — capture screenshot and send to LLM automatically
              try {
                const b64: string = await invoke("capture_overlay_monitor");
                // Build AttachedFile directly from base64 to avoid async race
                const attachedFile = {
                  id: crypto.randomUUID(),
                  name: `screenshot-${Date.now()}.jpg`,
                  type: "image/jpeg",
                  base64: b64,
                  size: Math.round(b64.length * 0.75),
                };
                // Submit with files passed directly — rapid mode for speed
                completionRef.current.submitMessage?.("Analyze this screenshot", [attachedFile], { rapid: true, reasoning_effort: reasoningEffortRef.current, web_search: webSearchRef.current || undefined });
              } catch { /* capture not available */ }
              break;
            }
            case "toggle_system_audio":
              if (systemAudioRef.current.capturing) {
                systemAudioRef.current.stopCapture();
              } else {
                systemAudioRef.current.startCapture();
              }
              break;
            case "scroll_chat_up": {
              const viewport = document.querySelector("[data-radix-scroll-area-viewport]") as HTMLElement | null;
              if (viewport) viewport.scrollTop = Math.max(0, viewport.scrollTop - 150);
              break;
            }
            case "scroll_chat_down": {
              const viewport = document.querySelector("[data-radix-scroll-area-viewport]") as HTMLElement | null;
              if (viewport) viewport.scrollTop += 150;
              break;
            }
            default:
              break;
          }
        });
      } catch {
        // Not in Tauri context
      }
    })();
    return () => { cancelled = true; unlisten?.(); unlistenScreenshot?.(); unlistenAudioToggle?.(); };
  }, []); // eslint-disable-line react-hooks/exhaustive-deps

  // Broadcast system-audio-state to other windows (OverlayBar) when capturing changes
  useEffect(() => {
    (async () => {
      try {
        const { emit } = await import("@tauri-apps/api/event");
        await emit("system-audio-state", { capturing: systemAudio.capturing });
      } catch {
        // Not in Tauri context
      }
    })();
  }, [systemAudio.capturing]);

  // On mount (or when the session changes), restore the conversation for the active session.
  // This effect also fires when the overlay receives cross-window session updates via storage events.
  const prevSessionRef = useRef<string | null>(null);
  useEffect(() => {
    if (currentSession?.status !== "in-progress") return;

    const sessionKey = `${currentSession.id}:${currentSession.conversationId || "none"}`;
    const isSame = prevSessionRef.current === sessionKey;
    prevSessionRef.current = sessionKey;

    if (currentSession.conversationId) {
      // If already showing this exact conversation, skip
      if (isSame && completion.currentConversationId === currentSession.conversationId) return;
      // Clear old state and load the correct conversation
      completion.startNewConversation?.();
      // Use requestAnimationFrame to ensure state clears before loading
      requestAnimationFrame(() => {
        completion.loadConversation(currentSession.conversationId!);
      });
    } else if (!isSame) {
      // New session with no conversation — start fresh
      completion.startNewConversation?.();
    }
  }, [currentSession?.id, currentSession?.conversationId, currentSession?.status]); // eslint-disable-line react-hooks/exhaustive-deps

  // Calculate total session cost from conversation history
  const sessionCost = useMemo(() => {
    return completion.conversationHistory
      .filter((msg) => msg.role === "assistant" && msg.cost_usd)
      .reduce((sum, msg) => sum + (msg.cost_usd || 0), 0);
  }, [completion.conversationHistory]);

  // Link conversation to session and track message count + auto-name session
  useEffect(() => {
    if (!currentSession) return;
    const convId = completion.currentConversationId;
    const userMsgCount = completion.conversationHistory.filter((m) => m.role === "user").length;
    const title = completion.conversationTitle;
    const meta: { conversationId?: string; messageCount?: number; title?: string } = {};
    let changed = false;

    if (convId && convId !== currentSession.conversationId) {
      meta.conversationId = convId;
      changed = true;
    }
    if (userMsgCount !== currentSession.messageCount) {
      meta.messageCount = userMsgCount;
      changed = true;
    }
    // Auto-name the session from AI-generated conversation title (only if still default)
    if (title && title !== "Untitled" && (currentSession.title === "Interview Session" || currentSession.title === "Untitled")) {
      meta.title = title;
      changed = true;
    }

    if (changed) {
      updateSessionMeta(meta);
    }
  }, [completion.currentConversationId, completion.conversationHistory.length, completion.conversationTitle]); // eslint-disable-line react-hooks/exhaustive-deps

  const focusDashboard = async () => {
    try {
      const { invoke } = await import("@tauri-apps/api/core");
      await invoke("open_dashboard");
    } catch (error) {
      console.error("Failed to focus dashboard:", error);
      window.location.href = "/dashboard";
    }
  };

  const handleClose = async () => {
    if (status === "in-progress") {
      // Pause instead of ending — allows resuming from session history
      pauseSession();
    }
    try {
      // Re-open dashboard before closing session window
      const { invoke } = await import("@tauri-apps/api/core");
      await invoke("open_dashboard");
      const { getCurrentWindow } = await import("@tauri-apps/api/window");
      const win = getCurrentWindow();
      await win.hide();
    } catch {
      window.location.href = "/dashboard";
    }
  };

  /**
   * Submit with optional Smart enrichment.
   * Smart mode may add a fresh screenshot, but audio responses continue even
   * when Smart mode is off.
   */
  const lastSubmittedTranscriptAtRef = useRef<number>(0);
  // Turn-aggregation state: buffer the fragments of an in-progress spoken turn
  // and submit once (after a short idle gap) so one question -> one answer.
  const turnBufferRef = useRef<{ text: string; timestamp: number }[]>([]);
  const turnIdleTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  const turnStartedAtRef = useRef<number>(0);
  const lastAutoSubmitAtRef = useRef<number>(0);
  const handleSmartSubmit = useCallback(
    async (
      messageText?: string,
      submitOptions?: { source?: "manual" | "auto" },
    ) => {
      const submitSource = submitOptions?.source ?? "manual";

      // A manual (typed) submit ends any in-progress spoken turn so a queued
      // auto flush can't shadow it with a second answer.
      if (submitSource === "manual") {
        turnBufferRef.current = [];
        if (turnIdleTimerRef.current) {
          clearTimeout(turnIdleTimerRef.current);
          turnIdleTimerRef.current = null;
        }
      }

      // 1. Auto-capture screenshot when Smart + Screen are active.
      if (smartMode && useScreen && !isCapturing) {
        try {
          const { invoke } = await import("@tauri-apps/api/core");
          const monitorIdx = selectedMonitor ?? 0;
          const base64: string = await invoke("capture_monitor_screenshot", {
            monitorIndex: monitorIdx,
          });
          const byteChars = atob(base64);
          const bytes = new Uint8Array(byteChars.length);
          for (let i = 0; i < byteChars.length; i++) bytes[i] = byteChars.charCodeAt(i);
          const blob = new Blob([bytes], { type: "image/jpeg" });
          const file = new File([blob], `smart-screenshot-${Date.now()}.jpg`, { type: "image/jpeg" });
          completion.addFiles?.([file]);
        } catch (err) {
          console.error("Smart screen capture failed:", err);
        }
      }

      // 2. Keep transcript context hidden from the chat UI and only send fresh
      // chunks so the same old audio is not replayed every turn.
      let hiddenTranscriptContext = "";
      if (systemAudio.capturing && combinedTranscriptions.length > 0) {
        const now = Date.now();
        const freshTranscripts = combinedTranscriptions
          .filter((t) => t.timestamp > lastSubmittedTranscriptAtRef.current)
          .filter((t) => now - t.timestamp <= LIVE_TRANSCRIPT_CONTEXT_MAX_AGE_MS)
          .sort((a, b) => a.timestamp - b.timestamp)
          .slice(-6);
        const latestFallback =
          freshTranscripts.length === 0 &&
          latestLiveTranscript &&
          now - latestLiveTranscript.timestamp <= 15_000
            ? [latestLiveTranscript]
            : [];
        const transcriptSegments =
          freshTranscripts.length > 0 ? freshTranscripts : latestFallback;

        hiddenTranscriptContext = transcriptSegments
          .map((t) => t.text)
          .filter(Boolean)
          .join(" ");
        if (transcriptSegments.length > 0) {
          lastSubmittedTranscriptAtRef.current = Math.max(
            lastSubmittedTranscriptAtRef.current,
            ...transcriptSegments.map((t) => t.timestamp),
          );
        }
      }

      const systemState = [
        `mode=${systemAudio.audioMode}`,
        `smart_mode=${smartMode ? "on" : "off"}`,
        `listening=${systemAudio.capturing ? "on" : "off"}`,
        `response_status=${completion.isLoading ? "busy" : "ready"}`,
      ].join(", ");

      // Small delay so addFiles state propagates before submit
      await new Promise((r) => setTimeout(r, 50));
      completion.submitMessage?.(messageText, undefined, {
        reasoning_effort: reasoningEffort,
        web_search: webSearchEnabled || undefined,
        hiddenContext: hiddenTranscriptContext || undefined,
        systemState,
        suppressVisibleUserMessage: submitSource === "auto",
        visibleText: submitSource === "auto" ? "" : undefined,
      });
    },
    [
      smartMode,
      useScreen,
      isCapturing,
      selectedMonitor,
      systemAudio.audioMode,
      systemAudio.capturing,
      combinedTranscriptions,
      latestLiveTranscript,
      completion,
      reasoningEffort,
      webSearchEnabled,
    ],
  );

  // ── Auto-respond logic based on audio listen mode ─────────────────
  const AUTO_FALLBACK_MIN_CHARS = 12;
  // Auto mode: wait this long after the last fragment before answering, so a
  // paused question is captured whole (one question -> one answer).
  const AUTO_AGGREGATION_IDLE_MS = 1_300;
  // Hard flush for a non-stop talker; matches the Rust ~8s force-emit cap.
  const AUTO_AGGREGATION_MAX_MS = 8_000;
  // Anti-thrash: don't abort/replace a running answer more than once per window.
  const AUTO_SUPERSEDE_MIN_GAP_MS = 800;
  // General (trigger-phrase) mode keeps its simple one-at-a-time cooldown.
  const AUTO_TRIGGER_COOLDOWN_MS = 3_000;
  const lastAutoTriggerRef = useRef<number>(0);
  const lastProcessedTranscriptAtRef = useRef<number>(0);
  const pendingAutoTriggerTimeoutRef = useRef<ReturnType<typeof setTimeout> | null>(null);

  // Flush the buffered spoken turn as a single AI request. If an answer is
  // already streaming (a follow-up question), replace it: abort and answer the
  // latest. Latest-ref pattern so pending timers always call the current fn.
  const flushTurnRef = useRef<() => void>(() => {});
  const flushTurn = () => {
    if (turnIdleTimerRef.current) {
      clearTimeout(turnIdleTimerRef.current);
      turnIdleTimerRef.current = null;
    }
    const buffer = turnBufferRef.current;
    if (buffer.length === 0) {
      turnStartedAtRef.current = 0;
      return;
    }
    const hasQuestion = buffer.some((b) => isQuestion(b.text));
    const combinedChars = buffer.reduce((n, b) => n + b.text.trim().length, 0);
    if (!hasQuestion && combinedChars < AUTO_FALLBACK_MIN_CHARS) {
      turnBufferRef.current = [];
      turnStartedAtRef.current = 0;
      return;
    }
    const now = Date.now();
    // A follow-up wants to replace the in-progress answer, but one just started
    // — wait a beat and re-check instead of thrashing. Keep the buffer.
    if (
      completionRef.current?.isLoading &&
      now - lastAutoSubmitAtRef.current < AUTO_SUPERSEDE_MIN_GAP_MS
    ) {
      turnIdleTimerRef.current = setTimeout(
        () => flushTurnRef.current(),
        AUTO_AGGREGATION_IDLE_MS,
      );
      return;
    }
    if (completionRef.current?.isLoading) {
      completionRef.current.stopGeneration?.();
    }
    turnBufferRef.current = [];
    turnStartedAtRef.current = 0;
    lastAutoSubmitAtRef.current = now;
    handleSmartSubmit(
      hasQuestion
        ? "Answer the latest question from the conversation."
        : "Respond to the latest live conversation turn.",
      { source: "auto" },
    );
  };
  flushTurnRef.current = flushTurn;

  useEffect(() => {
    if (!systemAudio.capturing) return;

    const now = Date.now();
    const newTranscripts = combinedTranscriptions
      .filter((t) => t.timestamp > lastProcessedTranscriptAtRef.current)
      .filter((t) => now - t.timestamp <= LIVE_TRANSCRIPT_CONTEXT_MAX_AGE_MS);
    if (newTranscripts.length === 0) return;

    // Always advance the processed pointer, even while an answer is streaming,
    // so segments aren't re-evaluated (and re-answered) after it finishes.
    lastProcessedTranscriptAtRef.current = Math.max(
      lastProcessedTranscriptAtRef.current,
      ...newTranscripts.map((t) => t.timestamp),
    );

    if (systemAudio.audioMode === "auto") {
      // Buffer meaningful fragments and (re)arm the idle debounce. Consecutive
      // fragments within the window merge into one turn; flushTurn submits once
      // and supersedes any in-progress answer on a follow-up.
      let added = false;
      for (const t of newTranscripts) {
        const text = t.text.trim();
        if (!text) continue;
        if (isQuestion(t.text) || text.length >= AUTO_FALLBACK_MIN_CHARS) {
          turnBufferRef.current.push({ text: t.text, timestamp: t.timestamp });
          added = true;
        }
      }
      if (!added) return;

      if (turnStartedAtRef.current === 0) turnStartedAtRef.current = now;
      if (turnIdleTimerRef.current) clearTimeout(turnIdleTimerRef.current);
      if (now - turnStartedAtRef.current >= AUTO_AGGREGATION_MAX_MS) {
        flushTurnRef.current();
      } else {
        turnIdleTimerRef.current = setTimeout(
          () => flushTurnRef.current(),
          AUTO_AGGREGATION_IDLE_MS,
        );
      }
    } else if (systemAudio.audioMode === "general") {
      // General mode: verbal trigger phrases, one answer at a time (no supersede).
      if (completionRef.current?.isLoading) return;
      const cooldownRemaining =
        AUTO_TRIGGER_COOLDOWN_MS - (now - lastAutoTriggerRef.current);
      const scheduleDelayedSubmit = (prompt: string) => {
        if (pendingAutoTriggerTimeoutRef.current) return;
        pendingAutoTriggerTimeoutRef.current = setTimeout(() => {
          pendingAutoTriggerTimeoutRef.current = null;
          if (completionRef.current?.isLoading) return;
          lastAutoTriggerRef.current = Date.now();
          handleSmartSubmit(prompt, { source: "auto" });
        }, Math.max(0, cooldownRemaining));
      };
      for (const t of newTranscripts) {
        const trigger = detectTriggerPhrase(t.text);
        if (trigger) {
          const cleaned = stripTriggerPhrase(t.text, trigger);
          if (cleaned && cleaned !== t.text) {
            // Mutate in place so the submitted context omits "give a response".
            t.text = cleaned;
          }
          if (cooldownRemaining > 0) {
            scheduleDelayedSubmit("Based on the conversation so far, provide a helpful response.");
          } else {
            if (pendingAutoTriggerTimeoutRef.current) {
              clearTimeout(pendingAutoTriggerTimeoutRef.current);
              pendingAutoTriggerTimeoutRef.current = null;
            }
            lastAutoTriggerRef.current = now;
            handleSmartSubmit("Based on the conversation so far, provide a helpful response.", {
              source: "auto",
            });
          }
          break;
        }
      }
    }
  }, [
    combinedTranscriptions,
    systemAudio.capturing,
    systemAudio.audioMode,
    handleSmartSubmit,
  ]);

  // Reset transcript index when capture stops
  useEffect(() => {
    if (!systemAudio.capturing) {
      lastProcessedTranscriptAtRef.current = 0;
      lastSubmittedTranscriptAtRef.current = 0;
      turnBufferRef.current = [];
      turnStartedAtRef.current = 0;
      lastAutoSubmitAtRef.current = 0;
      if (turnIdleTimerRef.current) {
        clearTimeout(turnIdleTimerRef.current);
        turnIdleTimerRef.current = null;
      }
      if (pendingAutoTriggerTimeoutRef.current) {
        clearTimeout(pendingAutoTriggerTimeoutRef.current);
        pendingAutoTriggerTimeoutRef.current = null;
      }
    }
  }, [systemAudio.capturing]);

  useEffect(() => {
    return () => {
      if (pendingAutoTriggerTimeoutRef.current) {
        clearTimeout(pendingAutoTriggerTimeoutRef.current);
        pendingAutoTriggerTimeoutRef.current = null;
      }
    };
  }, []);

  return (
    <ErrorBoundary
      fallbackRender={() => {
        return <ErrorLayout isCompact />;
      }}
      resetKeys={["app-error"]}
      onReset={() => {
        console.log("Reset");
      }}
    >
      {/* Start Supabase sync so chat data is pushed to the cloud */}
      <SyncManager />
      <div
        className={`w-screen h-screen overflow-hidden rounded-2xl bg-transparent ${
          isHidden ? "hidden pointer-events-none" : ""
        }`}
      >
        <div
          className="flex h-full min-h-0 flex-col overflow-hidden rounded-2xl border border-white/10 bg-[#202124]/90 ring-1 ring-black/20 backdrop-blur-2xl"
          style={{ opacity: overlayOpacity }}
        >
        {/* ─── Unified Header ─── drag region + tabs + timer + window controls */}
        <div
          className="flex items-center gap-0.5 min-[500px]:gap-1 px-1.5 min-[500px]:px-2.5 py-1.5 bg-black/15 border-b border-white/[0.07] select-none shrink-0"
          data-tauri-drag-region
        >
          {/* Dashboard */}
          <button
            onClick={focusDashboard}
            className="flex size-6 items-center justify-center rounded-lg text-zinc-400 hover:bg-white/[0.08] hover:text-white cursor-pointer transition-colors shrink-0"
            title="Dashboard"
          >
            <HomeIcon className="size-3" />
          </button>

          {/* Tabs */}
          <button
            onClick={() => setActiveTab("chat")}
            className={`px-2.5 py-1 text-[11px] font-medium rounded-full transition-colors cursor-pointer ${
              activeTab === "chat"
                ? "bg-white/[0.14] text-white shadow-inner"
                : "text-zinc-400 hover:text-zinc-100 hover:bg-white/[0.06]"
            }`}
          >
            Chat
          </button>
          <button
            onClick={() => { setActiveTab("threads"); threadList.refresh(); }}
            className={`flex items-center gap-1 px-2 min-[500px]:px-2.5 py-1 text-[11px] font-medium rounded-full transition-colors cursor-pointer ${
              activeTab === "threads"
                ? "bg-white/[0.14] text-white shadow-inner"
                : "text-zinc-400 hover:text-zinc-100 hover:bg-white/[0.06]"
            }`}
          >
            <ListIcon className="size-3" />
            <span className="hidden min-[420px]:inline">Threads</span>
          </button>
          <button
            onClick={() => setActiveTab("transcript")}
            className={`px-2 min-[500px]:px-2.5 py-1 text-[11px] font-medium rounded-full transition-colors cursor-pointer ${
              activeTab === "transcript"
                ? "bg-white/[0.14] text-white shadow-inner"
                : "text-zinc-400 hover:text-zinc-100 hover:bg-white/[0.06]"
            }`}
          >
            <span className="min-[420px]:hidden">Trans</span>
            <span className="hidden min-[420px]:inline">Transcript</span>
          </button>

          {/* Spacer — draggable */}
          <div className="flex-1 min-w-2" data-tauri-drag-region />

          {/* Session timer */}
          {status === "in-progress" && (
            <div className="flex items-center gap-0.5">
              <span className="rounded-full bg-white/[0.06] px-1.5 py-0.5 text-[10px] font-mono text-zinc-400 tabular-nums">
                {formatTimer(elapsed)}
              </span>
              <button
                onClick={() => endSession()}
                className="flex size-5 items-center justify-center rounded-lg text-zinc-400 hover:bg-red-500/20 hover:text-red-200 cursor-pointer transition-colors"
                title="Stop session"
              >
                <SquareIcon className="size-2.5" />
              </button>
            </div>
          )}

          {/* Session cost (single place) */}
          {sessionCost > 0 && (
            <span className="text-[10px] font-mono tabular-nums text-emerald-400/80 px-1">
              {formatCost(sessionCost)}
            </span>
          )}

          {/* Window controls */}
          <div
            className="flex size-5 items-center justify-center rounded-lg text-zinc-500 hover:bg-white/[0.08] hover:text-zinc-200 cursor-grab active:cursor-grabbing shrink-0"
            data-tauri-drag-region
            title="Drag"
          >
            <GripVerticalIcon className="size-3 pointer-events-none" />
          </div>
          <button
            onClick={handleToggleMaximize}
            className="flex size-5 items-center justify-center rounded-lg text-zinc-500 hover:bg-white/[0.08] hover:text-zinc-200 cursor-pointer transition-colors shrink-0"
            title={isMaximized ? "Restore" : "Maximize"}
          >
            {isMaximized ? (
              <Minimize2Icon className="size-3" />
            ) : (
              <Maximize2Icon className="size-3" />
            )}
          </button>
          <button
            onClick={handleClose}
            className="flex size-5 items-center justify-center rounded-lg text-zinc-500 hover:bg-red-500/20 hover:text-red-200 cursor-pointer transition-colors shrink-0"
            title="Close"
          >
            <XIcon className="size-3" />
          </button>
        </div>

        {/* ─── Scrollable Content Area (hero — takes all remaining space) ─── */}
        <div
          className="flex-1 flex flex-col min-h-0 bg-[#202124]/80"
          style={{
            background:
              "radial-gradient(circle at 50% 0%, rgba(255,255,255,0.055), transparent 42%), rgba(32,33,36,0.82)",
          }}
        >
          {activeTab === "chat" && (
            <ChatArea
              response={completion.response}
              conversationHistory={completion.conversationHistory}
              isLoading={completion.isLoading}
              error={completion.error}
              activityStatus={chatActivityStatus}
              reasoningContent={completion.reasoningContent}
              sources={completion.sources}
              searchQuery={completion.searchQuery}
              emptyHint={emptyHint}
              emptyActions={emptyActions}
              liveTranscript={latestLiveTranscript?.text}
            />
          )}
          {activeTab === "threads" && (
            <ThreadList
              threads={threadList.threads}
              isLoading={threadList.isLoading}
              activeThreadId={completion.currentConversationId}
              onSelect={async (id) => {
                await completion.loadConversation?.(id);
                setActiveTab("chat");
              }}
              onNew={() => {
                completion.startNewConversation?.();
                setActiveTab("chat");
              }}
              onDelete={(id) => {
                threadList.remove(id);
                // If deleted thread is currently active, start new
                if (completion.currentConversationId === id) {
                  completion.startNewConversation?.();
                }
              }}
              onPin={(id) => threadList.togglePin(id)}
              onRefresh={() => threadList.refresh()}
            />
          )}
          {activeTab === "transcript" && (
            <TranscriptPanel
              transcriptions={combinedTranscriptions}
              capturing={systemAudio.capturing}
              isProcessing={systemAudio.isProcessing}
              activeSources={activeAudioSources}
            />
          )}
        </div>

        {/* ─── Compact Footer: Input + Toolbar (hidden on threads tab) ─── */}
        {activeTab !== "threads" && (
        <div className="shrink-0 bg-[#1f2023]/92 border-t border-white/[0.07]">
          <div className="flex flex-wrap items-center gap-1 border-b border-white/[0.06] px-2.5 py-1.5">
            <span className="mr-1 text-[10px] font-semibold uppercase tracking-[0.16em] text-zinc-500">
              Live
            </span>
            {liveStatus.map((item) => (
              <span
                key={item.label}
                className={`inline-flex items-center gap-1 rounded-full px-2 py-0.5 text-[10px] ${
                  item.active
                    ? "bg-emerald-500/15 text-emerald-200"
                    : "bg-white/[0.045] text-zinc-500"
                }`}
              >
                <span
                  className={`size-1.5 rounded-full ${
                    item.active ? "bg-emerald-400" : "bg-zinc-600"
                  }`}
                />
                {item.label}
                <span className="opacity-70">{item.detail}</span>
              </span>
            ))}
            <span className="ml-auto inline-flex items-center gap-1 rounded-full bg-white/[0.045] px-2 py-0.5 text-[10px] text-zinc-300">
              <span className={`size-1.5 rounded-full ${
                pipelineStage === "response-ready"
                  ? "bg-emerald-400"
                  : pipelineStage === "reasoning"
                    ? "bg-fuchsia-400"
                    : pipelineStage === "sending-to-model"
                      ? "bg-blue-400"
                  : pipelineStage === "generating-response"
                    ? "bg-cyan-400"
                    : pipelineStage === "transcribing"
                      ? "bg-amber-400"
                      : pipelineStage === "audio-detected"
                        ? "bg-sky-400"
                        : pipelineStage === "transcribed"
                          ? "bg-violet-400"
                          : "bg-zinc-500"
              }`} />
              {pipelineStage === "audio-detected" && "Audio detected"}
              {pipelineStage === "transcribing" && "Transcription in progress"}
              {pipelineStage === "transcribed" && "Transcription completed"}
              {pipelineStage === "sending-to-model" && "Sending to model"}
              {pipelineStage === "reasoning" && "Reasoning"}
              {pipelineStage === "generating-response" && "Generating response"}
              {pipelineStage === "response-ready" && "Response ready"}
              {pipelineStage === "listening" && "Listening"}
              {pipelineStage === "idle" && "Ready"}
            </span>
          </div>

          {captureError && (
            <div className="border-b border-red-400/15 bg-red-500/10 px-2.5 py-1.5 text-[11px] text-red-200">
              {captureError}
            </div>
          )}

          {showContextPanel && (
            <div className="border-b border-white/[0.07] bg-black/20 px-2.5 py-2.5">
              <div className="flex items-center justify-between gap-2 mb-2">
                <div className="flex items-center gap-1.5 text-[11px] font-medium text-zinc-200">
                  <FilePlus2Icon className="size-3.5 text-blue-300" />
                  Meeting context
                  {meetingContextSummary.active && (
                    <span className="rounded-full bg-blue-500/15 px-1.5 py-0.5 text-[10px] text-blue-200">
                      active
                    </span>
                  )}
                </div>
                <div className="flex items-center gap-1">
                  <button
                    onClick={() => completion.clearMeetingContext?.()}
                    disabled={!completion.meetingContextText.trim() && completion.meetingContextFiles.length === 0}
                    className="px-1.5 py-0.5 text-[10px] rounded-full text-zinc-500 hover:text-zinc-200 hover:bg-white/[0.08] disabled:opacity-30 disabled:hover:bg-transparent cursor-pointer"
                  >
                    Clear
                  </button>
                  <button
                    onClick={() => setShowContextPanel(false)}
                    className="px-1.5 py-0.5 text-[10px] rounded-full text-zinc-500 hover:text-zinc-200 hover:bg-white/[0.08] cursor-pointer"
                  >
                    Done
                  </button>
                </div>
              </div>

              <textarea
                value={completion.meetingContextText}
                onChange={(event) => completion.setMeetingContextText?.(event.target.value)}
                placeholder="Paste meeting brief, agenda, role, rubric, company notes, questions, or anything the model should remember."
                className="h-16 w-full resize-none rounded-xl border border-white/[0.08] bg-white/[0.055] px-2.5 py-2 text-xs text-zinc-100 placeholder:text-zinc-500 outline-none focus:border-blue-400/70 focus:ring-1 focus:ring-blue-400/20"
              />

              <div className="mt-1.5 flex items-center justify-between gap-2 text-[10px] text-zinc-500">
                <span>{meetingContextSummary.label}</span>
                <span>{meetingContextSummary.size}</span>
              </div>

              <div className="mt-2 flex flex-wrap items-center gap-1.5">
                <input
                  ref={contextFileInputRef}
                  type="file"
                  className="hidden"
                  multiple
                  accept={FILE_INPUT_ACCEPT}
                  onChange={handleContextFileChange}
                />
                <button
                  onClick={() => contextFileInputRef.current?.click()}
                  className="flex items-center gap-1.5 rounded-full border border-white/[0.08] bg-white/[0.06] px-2.5 py-1 text-[11px] text-zinc-200 hover:border-blue-400/60 hover:text-blue-100 cursor-pointer"
                >
                  <FilePlus2Icon className="size-3" />
                  Add files
                </button>
                <span className="flex items-center gap-1 text-[10px] text-zinc-500">
                  <ImageIcon className="size-3" />
                  images
                </span>
                <span className="flex items-center gap-1 text-[10px] text-zinc-500">
                  <FileTextIcon className="size-3" />
                  PDF, Word, Excel, PowerPoint, text
                </span>

                {completion.meetingContextFiles.map((file) => (
                  <span
                    key={file.id}
                    className="flex max-w-[150px] items-center gap-1 rounded-full bg-white/[0.07] px-1.5 py-1 text-[10px] text-zinc-300"
                  >
                    {file.type.startsWith("image/") ? (
                      <ImageIcon className="size-3 shrink-0" />
                    ) : (
                      <FileTextIcon className="size-3 shrink-0" />
                    )}
                    <span className="truncate">{file.name}</span>
                    <button
                      onClick={() => completion.removeMeetingContextFile?.(file.id)}
                      className="text-zinc-500 hover:text-zinc-100 cursor-pointer"
                      title="Remove context file"
                    >
                      <XIcon className="size-3" />
                    </button>
                  </span>
                ))}
              </div>
            </div>
          )}

          {/* Quick Actions — always visible above input */}
          <div className="flex items-center gap-2 px-2.5 pt-1.5 pb-0.5 overflow-x-auto select-none">
            {(() => {
              const modeActions = getQuickActions();
              const actions = modeActions.length > 0
                ? modeActions.map((a) => ({
                    label: a.label,
                    icon: ICON_MAP[a.icon] || <SparklesIcon className="size-3" />,
                    prompt: a.prompt,
                  }))
                : FALLBACK_QUICK_ACTIONS;
              return actions.map((action, i) => (
                <div key={action.label} className="flex items-center gap-2">
                  {i > 0 && <span className="text-white/10">·</span>}
                  <button
                    className="flex items-center gap-1 rounded-full px-1.5 py-0.5 text-[11px] text-zinc-500 hover:bg-white/[0.06] hover:text-zinc-200 transition-colors whitespace-nowrap cursor-pointer"
                    onClick={() => handleSmartSubmit(action.prompt)}
                    disabled={completion.isLoading}
                  >
                    {action.icon}
                    <span>{action.label}</span>
                  </button>
                </div>
              ));
            })()}
          </div>

          {/* Input */}
          <CompletionInput
            input={completion.input}
            setInput={completion.setInput}
            isLoading={completion.isLoading}
            isHidden={isHidden}
            onSubmit={() => handleSmartSubmit()}
            onStop={() => completion.stopGeneration?.()}
            onClear={() => completion.startNewConversation?.()}
            attachedFiles={completion.attachedFiles}
            onAddFiles={(files) => completion.addFiles?.(files)}
            onRemoveFile={(id) => completion.removeFile(id)}
            hasConversation={completion.conversationHistory.length > 0}
          />

          {/* Toolbar row */}
          <div className="flex flex-wrap items-center gap-1 px-2 min-[500px]:px-2.5 py-1.5 select-none">
            {/* Voice / Audio Mode */}
            <AudioModePicker
              capturing={systemAudio.capturing}
              isToggling={systemAudio.isToggling}
              audioMode={systemAudio.audioMode}
              onToggleCapture={() => systemAudio.capturing ? systemAudio.stopCapture() : systemAudio.startCapture()}
              onSetMode={systemAudio.setAudioMode}
              isProcessing={systemAudio.isProcessing}
            />

            {/* Screen */}
            <ScreenPicker
              active={useScreen}
              onToggle={handleScreenToggle}
              selectedMonitor={selectedMonitor}
              onSelectMonitor={setSelectedMonitor}
              capturing={isCapturing}
            />

            {/* Persistent meeting context */}
            <button
              onClick={() => setShowContextPanel((value) => !value)}
              className={`flex items-center gap-1 px-1.5 py-0.5 text-[11px] font-medium rounded-md transition-all cursor-pointer ${
                showContextPanel || meetingContextSummary.active
                  ? "bg-blue-500 text-white shadow-[0_0_18px_rgba(59,130,246,0.22)]"
                  : "text-zinc-500 hover:text-zinc-200 hover:bg-white/[0.07]"
              }`}
              title="Add persistent meeting context from text, images, PDF, Word, Excel, or PowerPoint"
            >
              <FilePlus2Icon className="size-3" />
              <span className="hidden min-[500px]:inline">Context</span>
              {meetingContextSummary.active && (
                <span className="text-[10px] tabular-nums opacity-80">
                  {completion.meetingContextFiles.length || "T"}
                </span>
              )}
            </button>

            {/* Smart */}
            <button
              onClick={() => setSmartMode(!smartMode)}
              className={`flex items-center gap-1 px-1.5 py-0.5 text-[11px] font-medium rounded-md transition-all cursor-pointer ${
                smartMode
                  ? "bg-orange-500 text-white shadow-[0_0_18px_rgba(249,115,22,0.24)]"
                  : "text-zinc-500 hover:text-zinc-200 hover:bg-white/[0.07]"
              }`}
              title="Smart mode — auto-captures screen & includes transcript context"
            >
              <ZapIcon className="size-3" />
              <span className="hidden min-[500px]:inline">Smart</span>
            </button>

            {/* Mode */}
            <ModeSelector />

            {/* Reasoning toggle with effort dropdown — shown for OpenAI, blurred if model lacks reasoning */}
            {selectedAIProvider?.provider?.toLowerCase() === "openai" && (
              <div className="relative">
                <button
                  onClick={() => {
                    if (!modelCapabilities.reasoning) return;
                    if (reasoningEnabled) {
                      setShowEffortDropdown(!showEffortDropdown);
                    } else {
                      setReasoningEnabled(true);
                    }
                  }}
                  onContextMenu={(e) => {
                    e.preventDefault();
                    if (modelCapabilities.reasoning && reasoningEnabled) {
                      setReasoningEnabled(false);
                      setShowEffortDropdown(false);
                    }
                  }}
                  disabled={!modelCapabilities.reasoning}
                  className={`flex items-center gap-1 px-1.5 py-0.5 text-[11px] font-medium rounded-md transition-all ${
                    !modelCapabilities.reasoning
                      ? "opacity-30 cursor-not-allowed"
                      : reasoningEnabled
                        ? "bg-cyan-500 text-white cursor-pointer"
                        : "text-zinc-500 hover:text-zinc-200 hover:bg-white/[0.07] cursor-pointer"
                  }`}
                  title={
                    !modelCapabilities.reasoning
                      ? "Reasoning not available for this model"
                      : reasoningEnabled
                        ? `Reasoning: ${selectedEffort} — click to change, right-click to turn off`
                        : "Click to enable reasoning"
                  }
                >
                  <BrainIcon className="size-3" />
                  <span className="hidden min-[500px]:inline">
                    {reasoningEnabled ? selectedEffort.charAt(0).toUpperCase() + selectedEffort.slice(1) : "Reason"}
                  </span>
                  {reasoningEnabled && <ChevronDown className="size-2.5 opacity-60" />}
                </button>
                {showEffortDropdown && reasoningEnabled && (
                  <div className="absolute bottom-full left-0 mb-1 bg-zinc-900/95 border border-white/[0.09] rounded-xl shadow-2xl z-50 min-w-[128px] py-1 backdrop-blur-xl">
                    {(["low", "medium", "high"] as const).map((level) => (
                      <button
                        key={level}
                        onClick={() => { setSelectedEffort(level); setShowEffortDropdown(false); }}
                        className={`w-full text-left px-2.5 py-1 text-[11px] transition-colors cursor-pointer ${
                          selectedEffort === level
                            ? "text-cyan-300 bg-cyan-600/20"
                            : "text-zinc-300 hover:bg-white/[0.08]"
                        }`}
                      >
                        {level === "low" && "Low — Fast"}
                        {level === "medium" && "Medium — Balanced"}
                        {level === "high" && "High — Thorough"}
                      </button>
                    ))}
                    <div className="border-t border-white/[0.08] mt-0.5 pt-0.5">
                      <button
                        onClick={() => { setReasoningEnabled(false); setShowEffortDropdown(false); }}
                        className="w-full text-left px-2.5 py-1 text-[11px] text-red-400 hover:bg-white/[0.08] transition-colors cursor-pointer"
                      >
                        Turn Off
                      </button>
                    </div>
                  </div>
                )}
              </div>
            )}

            {/* Web Search toggle — shown for OpenAI, blurred if model lacks web search */}
            {selectedAIProvider?.provider?.toLowerCase() === "openai" && (
              <button
                onClick={() => modelCapabilities.webSearch && setWebSearchEnabled(!webSearchEnabled)}
                disabled={!modelCapabilities.webSearch}
                className={`flex items-center gap-1 px-1.5 py-0.5 text-[11px] font-medium rounded-md transition-all ${
                  !modelCapabilities.webSearch
                    ? "opacity-30 cursor-not-allowed"
                    : webSearchEnabled
                      ? "bg-blue-500 text-white cursor-pointer"
                      : "text-zinc-500 hover:text-zinc-200 hover:bg-white/[0.07] cursor-pointer"
                }`}
                title={
                  !modelCapabilities.webSearch
                    ? "Web search not available for this model"
                    : webSearchEnabled ? "Web Search ON — model can search the web" : "Web Search OFF"
                }
              >
                <GlobeIcon className="size-3" />
                <span className="hidden min-[500px]:inline">Search</span>
              </button>
            )}

            {/* Stealth */}
            <button
              onClick={toggleStealth}
              className={`flex items-center gap-1 px-1.5 py-0.5 text-[11px] font-medium rounded-md transition-all cursor-pointer ${
                stealth
                  ? "bg-violet-500 text-white shadow-[0_0_18px_rgba(139,92,246,0.2)]"
                  : "text-zinc-500 hover:text-zinc-200 hover:bg-white/[0.07]"
              }`}
              title={stealth ? "Stealth ON" : "Stealth OFF"}
            >
              {stealth ? <ShieldIcon className="size-3" /> : <ShieldOffIcon className="size-3" />}
              <span className="hidden min-[500px]:inline">Stealth</span>
            </button>

            {/* Spacer */}
            <div className="flex-1" />

            {/* Inline cost */}
            {sessionCost > 0 && (
              <span className="flex items-center gap-0.5 text-[10px] font-mono tabular-nums text-emerald-400/70">
                <DollarSignIcon className="size-2.5" />
                {formatCost(sessionCost)}
              </span>
            )}
          </div>
        </div>
        )}
      </div>
      </div>
    </ErrorBoundary>
  );
};

export default App;
