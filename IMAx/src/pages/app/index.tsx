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
  Maximize2Icon,
  Minimize2Icon,
  BrainIcon,
  GlobeIcon,
  ChevronDown,
} from "lucide-react";
import { ErrorBoundary } from "react-error-boundary";
import { ErrorLayout } from "@/layouts";
import { SyncManager } from "@/components/SyncManager";

type OverlayTab = "chat" | "threads" | "transcript";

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
            case "toggle_recording":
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
   * Smart Submit: wraps completion.submitMessage with automatic context gathering.
   * When Smart mode is ON:
   *  - Auto-captures a fresh screenshot if Screen is active
   *  - Prepends recent transcript to the message if Mic is active
   */
  const handleSmartSubmit = useCallback(
    async (messageText?: string) => {
      if (!smartMode) {
        completion.submitMessage?.(messageText, undefined, { reasoning_effort: reasoningEffort, web_search: webSearchEnabled || undefined });
        return;
      }

      // 1. Auto-capture screenshot when Screen toggle is active
      if (useScreen && !isCapturing) {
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

      // 2. Prepend recent transcript text if Mic is active
      let enrichedText = messageText || undefined;
      if (systemAudio.capturing && systemAudio.transcriptions.length > 0) {
        // Gather last ~5 transcript chunks as context
        const recentTranscripts = systemAudio.transcriptions
          .slice(-5)
          .map((t) => t.text)
          .filter(Boolean)
          .join(" ");
        if (recentTranscripts.trim()) {
          const prefix = `[Live transcript context]: "${recentTranscripts.trim()}"\n\n`;
          enrichedText = prefix + (messageText || completion.input || "");
        }
      }

      // Small delay so addFiles state propagates before submit
      await new Promise((r) => setTimeout(r, 50));
      completion.submitMessage?.(enrichedText, undefined, { reasoning_effort: reasoningEffort, web_search: webSearchEnabled || undefined });
    },
    [smartMode, useScreen, isCapturing, selectedMonitor, systemAudio.capturing, systemAudio.transcriptions, completion, reasoningEffort, webSearchEnabled]
  );

  // ── Auto-respond logic based on audio listen mode ─────────────────
  const AUTO_TRIGGER_COOLDOWN_MS = 8_000;
  const lastAutoTriggerRef = useRef<number>(0);
  const lastProcessedTranscriptIdx = useRef<number>(0);
  const pendingAutoTriggerTimeoutRef = useRef<ReturnType<typeof setTimeout> | null>(null);

  useEffect(() => {
    if (!systemAudio.capturing || !smartMode) return;
    if (completion.isLoading) return;

    const transcripts = systemAudio.transcriptions;
    if (transcripts.length === 0) return;
    // Only process new transcriptions
    if (transcripts.length <= lastProcessedTranscriptIdx.current) return;

    const newTranscripts = transcripts.slice(lastProcessedTranscriptIdx.current);

    // Cooldown: don't auto-trigger more than once every 8 seconds.
    // If a trigger is detected during cooldown, queue one delayed submit
    // instead of dropping it.
    const now = Date.now();
    const cooldownRemaining = AUTO_TRIGGER_COOLDOWN_MS - (now - lastAutoTriggerRef.current);

    const scheduleDelayedSubmit = (prompt: string) => {
      if (pendingAutoTriggerTimeoutRef.current) return;
      pendingAutoTriggerTimeoutRef.current = setTimeout(() => {
        pendingAutoTriggerTimeoutRef.current = null;
        if (completionRef.current?.isLoading) return;
        lastAutoTriggerRef.current = Date.now();
        handleSmartSubmit(prompt);
      }, cooldownRemaining);
    };

    if (systemAudio.audioMode === "auto") {
      // Auto mode: check if any new transcription contains a question
      const questionTranscript = newTranscripts.find((t) => isQuestion(t.text));
      if (questionTranscript) {
        if (cooldownRemaining > 0) {
          scheduleDelayedSubmit("Answer the latest question from the conversation.");
        } else {
          if (pendingAutoTriggerTimeoutRef.current) {
            clearTimeout(pendingAutoTriggerTimeoutRef.current);
            pendingAutoTriggerTimeoutRef.current = null;
          }
          lastAutoTriggerRef.current = now;
          handleSmartSubmit("Answer the latest question from the conversation.");
        }
      }
    } else if (systemAudio.audioMode === "general") {
      // General mode: check for verbal trigger phrases
      for (const t of newTranscripts) {
        const trigger = detectTriggerPhrase(t.text);
        if (trigger) {
          // Remove the trigger phrase from the transcript entry
          const cleaned = stripTriggerPhrase(t.text, trigger);
          if (cleaned && cleaned !== t.text) {
            // Mutate in place so the submitted context doesn't include "give a response"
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
            handleSmartSubmit("Based on the conversation so far, provide a helpful response.");
          }
          break;
        }
      }
    }

    lastProcessedTranscriptIdx.current = transcripts.length;
  }, [systemAudio.transcriptions.length, systemAudio.capturing, systemAudio.audioMode, smartMode, completion.isLoading, handleSmartSubmit]);

  // Reset transcript index when capture stops
  useEffect(() => {
    if (!systemAudio.capturing) {
      lastProcessedTranscriptIdx.current = 0;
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
        className={`w-screen h-screen flex flex-col overflow-hidden bg-transparent ${
          isHidden ? "hidden pointer-events-none" : ""
        }`}
        style={{ opacity: overlayOpacity }}
      >
        {/* ─── Unified Header ─── drag region + tabs + timer + window controls */}
        <div
          className="flex items-center gap-0.5 min-[500px]:gap-1 px-1 min-[500px]:px-2 py-1 bg-zinc-900/95 backdrop-blur-sm border-b border-zinc-700/40 select-none shrink-0"
          data-tauri-drag-region
        >
          {/* Dashboard */}
          <button
            onClick={focusDashboard}
            className="flex size-6 items-center justify-center rounded-md hover:bg-zinc-700/60 cursor-pointer transition-colors shrink-0"
            title="Dashboard"
          >
            <HomeIcon className="size-3 text-zinc-400" />
          </button>

          {/* Tabs */}
          <button
            onClick={() => setActiveTab("chat")}
            className={`px-2 py-0.5 text-[11px] font-medium rounded-md transition-colors cursor-pointer ${
              activeTab === "chat"
                ? "bg-zinc-700/70 text-zinc-100"
                : "text-zinc-500 hover:text-zinc-300 hover:bg-zinc-800/50"
            }`}
          >
            Chat
          </button>
          <button
            onClick={() => { setActiveTab("threads"); threadList.refresh(); }}
            className={`flex items-center gap-1 px-1.5 min-[500px]:px-2 py-0.5 text-[11px] font-medium rounded-md transition-colors cursor-pointer ${
              activeTab === "threads"
                ? "bg-zinc-700/70 text-zinc-100"
                : "text-zinc-500 hover:text-zinc-300 hover:bg-zinc-800/50"
            }`}
          >
            <ListIcon className="size-3" />
            <span className="hidden min-[420px]:inline">Threads</span>
          </button>
          <button
            onClick={() => setActiveTab("transcript")}
            className={`px-1.5 min-[500px]:px-2 py-0.5 text-[11px] font-medium rounded-md transition-colors cursor-pointer ${
              activeTab === "transcript"
                ? "bg-zinc-700/70 text-zinc-100"
                : "text-zinc-500 hover:text-zinc-300 hover:bg-zinc-800/50"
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
              <span className="text-[10px] font-mono text-zinc-500 tabular-nums">
                {formatTimer(elapsed)}
              </span>
              <button
                onClick={() => endSession()}
                className="flex size-5 items-center justify-center rounded hover:bg-red-500/20 cursor-pointer transition-colors"
                title="Stop session"
              >
                <SquareIcon className="size-2.5 text-zinc-400" />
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
            className="flex size-5 items-center justify-center rounded hover:bg-zinc-700 cursor-grab active:cursor-grabbing shrink-0"
            data-tauri-drag-region
            title="Drag"
          >
            <GripVerticalIcon className="size-3 text-zinc-500 pointer-events-none" />
          </div>
          <button
            onClick={handleToggleMaximize}
            className="flex size-5 items-center justify-center rounded hover:bg-zinc-700 cursor-pointer transition-colors shrink-0"
            title={isMaximized ? "Restore" : "Maximize"}
          >
            {isMaximized ? (
              <Minimize2Icon className="size-3 text-zinc-500" />
            ) : (
              <Maximize2Icon className="size-3 text-zinc-500" />
            )}
          </button>
          <button
            onClick={handleClose}
            className="flex size-5 items-center justify-center rounded hover:bg-red-500/20 cursor-pointer transition-colors shrink-0"
            title="Close"
          >
            <XIcon className="size-3 text-zinc-500" />
          </button>
        </div>

        {/* ─── Scrollable Content Area (hero — takes all remaining space) ─── */}
        <div className="flex-1 flex flex-col min-h-0 bg-zinc-900/95 backdrop-blur-sm">
          {activeTab === "chat" && (
            <ChatArea
              response={completion.response}
              conversationHistory={completion.conversationHistory}
              isLoading={completion.isLoading}
              error={completion.error}
              reasoningContent={completion.reasoningContent}
              sources={completion.sources}
              searchQuery={completion.searchQuery}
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
              transcriptions={systemAudio.transcriptions}
              capturing={systemAudio.capturing}
              isProcessing={systemAudio.isProcessing}
            />
          )}
        </div>

        {/* ─── Compact Footer: Input + Toolbar (hidden on threads tab) ─── */}
        {activeTab !== "threads" && (
        <div className="shrink-0 bg-zinc-900/95 backdrop-blur-sm border-t border-zinc-700/40">
          {/* Quick Actions — always visible above input */}
          <div className="flex items-center gap-2 px-2 pt-1.5 pb-0.5 overflow-x-auto select-none">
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
                  {i > 0 && <span className="text-zinc-700">·</span>}
                  <button
                    className="flex items-center gap-1 px-1.5 py-0.5 text-[11px] text-zinc-500 hover:text-zinc-200 transition-colors whitespace-nowrap cursor-pointer"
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
          <div className="flex flex-wrap items-center gap-1 px-1.5 min-[500px]:px-2 py-1 select-none">
            {/* Voice / Audio Mode */}
            <AudioModePicker
              capturing={systemAudio.capturing}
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

            {/* Smart */}
            <button
              onClick={() => setSmartMode(!smartMode)}
              className={`flex items-center gap-1 px-1.5 py-0.5 text-[11px] font-medium rounded-md transition-all cursor-pointer ${
                smartMode
                  ? "bg-amber-600/90 text-white"
                  : "text-zinc-500 hover:text-zinc-300 hover:bg-zinc-800"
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
                        ? "bg-cyan-600 text-white cursor-pointer"
                        : "text-zinc-500 hover:text-zinc-300 hover:bg-zinc-800 cursor-pointer"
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
                  <div className="absolute bottom-full left-0 mb-1 bg-zinc-800 border border-zinc-700 rounded-md shadow-xl z-50 min-w-[100px] py-0.5">
                    {(["low", "medium", "high"] as const).map((level) => (
                      <button
                        key={level}
                        onClick={() => { setSelectedEffort(level); setShowEffortDropdown(false); }}
                        className={`w-full text-left px-2.5 py-1 text-[11px] transition-colors cursor-pointer ${
                          selectedEffort === level
                            ? "text-cyan-300 bg-cyan-600/20"
                            : "text-zinc-300 hover:bg-zinc-700"
                        }`}
                      >
                        {level === "low" && "Low — Fast"}
                        {level === "medium" && "Medium — Balanced"}
                        {level === "high" && "High — Thorough"}
                      </button>
                    ))}
                    <div className="border-t border-zinc-700 mt-0.5 pt-0.5">
                      <button
                        onClick={() => { setReasoningEnabled(false); setShowEffortDropdown(false); }}
                        className="w-full text-left px-2.5 py-1 text-[11px] text-red-400 hover:bg-zinc-700 transition-colors cursor-pointer"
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
                      ? "bg-blue-600 text-white cursor-pointer"
                      : "text-zinc-500 hover:text-zinc-300 hover:bg-zinc-800 cursor-pointer"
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
                  ? "bg-violet-600 text-white"
                  : "text-zinc-500 hover:text-zinc-300 hover:bg-zinc-800"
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
    </ErrorBoundary>
  );
};

export default App;
