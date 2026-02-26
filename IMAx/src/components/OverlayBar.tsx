// OverlayBar — 600×54px collapsed bar component with text input, dashboard button,
// drag handle, and close button. Manages expansion/collapse via set_window_height.

import { useState, useRef, useCallback, useEffect } from "react";
import {
  SparklesIcon,
  GripVerticalIcon,
  XIcon,
  SendIcon,
  Loader2,
  Volume2Icon,
  VolumeXIcon,
} from "lucide-react";
import { OverlayPopover } from "./OverlayPopover";
import { ModeSelector } from "./ModeSelector";
import { QuickActions } from "./QuickActions";
import { useModes } from "@/hooks";
import type { ChatMessage } from "@/types/completion";

interface OverlayBarProps {
  onOpenDashboard?: () => void;
}

export function OverlayBar({ onOpenDashboard }: OverlayBarProps) {
  const { activeMode, getQuickActions } = useModes();
  const [input, setInput] = useState("");
  const [isExpanded, setIsExpanded] = useState(false);
  const [isKeepEngaged, setIsKeepEngaged] = useState(false);
  const [isLoading, setIsLoading] = useState(false);
  const [response, setResponse] = useState("");
  const [error, setError] = useState<string | null>(null);
  const [conversationHistory, setConversationHistory] = useState<ChatMessage[]>([]);
  const [currentConversationId, setCurrentConversationId] = useState<string | null>(null);
  const [isTauri, setIsTauri] = useState(true);
  const [invisibleCursor] = useState(() => {
    try { return localStorage.getItem("imax_invisible_cursor") === "true"; } catch { return false; }
  });
  const [pendingScreenshot, setPendingScreenshot] = useState<{
    base64: string;
    width: number;
    height: number;
  } | null>(null);
  const [screenshotQueue, setScreenshotQueue] = useState<
    Array<{ base64: string; width: number; height: number }>
  >([]);
  const [isOnline, setIsOnline] = useState(navigator.onLine);
  const [isAudioCapturing, setIsAudioCapturing] = useState(false);
  const [isBackendOnline, setIsBackendOnline] = useState(true);
  const inputRef = useRef<HTMLInputElement>(null);
  const abortControllerRef = useRef<AbortController | null>(null);
  const autoRetryTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  const lastScreenshotPressRef = useRef<number>(0);
  const screenshotTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  // Keep a ref to screenshotQueue so async callbacks see the latest value
  const screenshotQueueRef = useRef(screenshotQueue);
  screenshotQueueRef.current = screenshotQueue;

  // Detect Tauri environment
  useEffect(() => {
    import("@tauri-apps/api/core").then(() => setIsTauri(true)).catch(() => setIsTauri(false));
  }, []);

  // Track online/offline status
  useEffect(() => {
    const goOnline = () => setIsOnline(true);
    const goOffline = () => setIsOnline(false);
    window.addEventListener("online", goOnline);
    window.addEventListener("offline", goOffline);
    return () => {
      window.removeEventListener("online", goOnline);
      window.removeEventListener("offline", goOffline);
    };
  }, []);

  // Toggle system audio capture (T072) — emit cross-window event so SessionApp
  // can control audio through useSystemAudio hook (which has the full transcription pipeline).
  const toggleSystemAudio = useCallback(async () => {
    try {
      const { emit } = await import("@tauri-apps/api/event");
      await emit("system-audio-toggle");
    } catch {
      // Not in Tauri or audio not available
    }
  }, []);

  // Listen for system-audio-state events from SessionApp to sync the icon
  useEffect(() => {
    let unlisten: (() => void) | null = null;
    (async () => {
      try {
        const { listen } = await import("@tauri-apps/api/event");
        unlisten = await listen<{ capturing: boolean }>("system-audio-state", (event) => {
          setIsAudioCapturing(event.payload.capturing);
        });
      } catch {
        // Not in Tauri context
      }
    })();
    return () => { if (unlisten) unlisten(); };
  }, []);

  // Listen for backend-status events (T075)
  useEffect(() => {
    let unlisten: (() => void) | null = null;
    (async () => {
      try {
        const { listen } = await import("@tauri-apps/api/event");
        unlisten = await listen<{ online: boolean }>("backend-status", (event) => {
          setIsBackendOnline(event.payload.online);
        });
      } catch {
        // Not in Tauri context
      }
    })();
    return () => { if (unlisten) unlisten(); };
  }, []);

  // Expand/collapse the window
  const setWindowHeight = useCallback(async (height: number) => {
    try {
      const { invoke } = await import("@tauri-apps/api/core");
      await invoke("set_window_height", { height });
    } catch {
      // Browser fallback: no-op
    }
  }, []);

  const expand = useCallback(async () => {
    await setWindowHeight(600);
    setIsExpanded(true);
  }, [setWindowHeight]);

  const collapse = useCallback(async () => {
    setIsExpanded(false);
    await setWindowHeight(54);
    if (!isKeepEngaged) {
      setConversationHistory([]);
      setCurrentConversationId(null);
      setInput("");
      setResponse("");
      setError(null);
    } else {
      setInput("");
      setResponse("");
    }
  }, [setWindowHeight, isKeepEngaged]);

  // Submit a query
  const submitQuery = useCallback(
    async (queryText?: string) => {
      const text = queryText || input;
      if (!text.trim()) return;

      setIsLoading(true);
      setError(null);
      setResponse("");

      if (!isExpanded) {
        await expand();
      }

      const userMessage: ChatMessage = {
        id: crypto.randomUUID(),
        role: "user",
        content: text,
        timestamp: Date.now(),
        ...(pendingScreenshot ? {
          attached_files: [{
            id: crypto.randomUUID(),
            name: `screenshot-${Date.now()}.png`,
            type: "image/png",
            base64: pendingScreenshot.base64,
            data: pendingScreenshot.base64,
            size: Math.round(pendingScreenshot.base64.length * 0.75),
          }],
        } : {}),
      };

      // Clear pending screenshot after attaching
      if (pendingScreenshot) {
        setPendingScreenshot(null);
      }

      let history = [...conversationHistory, userMessage];

      // Sliding window: keep last 20 messages if Keep Engaged
      if (isKeepEngaged && history.length > 20) {
        history = history.slice(-20);
      }

      setConversationHistory(history);
      setInput("");

      const messages = history.map((msg) => ({
        role: msg.role,
        content: msg.content,
      }));

      // Get provider config from localStorage
      let providerKey = "openai";
      let model = "gpt-4o";
      let apiKey = "";
      let systemPrompt = "You are a helpful AI assistant.";
      let responseSettings = { responseLength: "auto", language: "English" };

      try {
        const { safeLocalStorage } = await import("@/lib");
        const { STORAGE_KEYS } = await import("@/config");

        const providerData = safeLocalStorage.getItem(
          STORAGE_KEYS.SELECTED_AI_PROVIDER
        );
        if (providerData) {
          const parsed = JSON.parse(providerData);
          providerKey = parsed.provider || "openai";
          const vars = parsed.variables || {};
          model = vars.model || "gpt-4o";
          apiKey = vars.api_key || "";
        }

        // Try to get API key from API key pool
        if (!apiKey) {
          const poolData = safeLocalStorage.getItem("imax_api_keys");
          if (poolData) {
            const pool = JSON.parse(poolData);
            const key = pool.find(
              (k: any) => k.provider_key === providerKey && k.is_active
            );
            if (key) apiKey = key.api_key;
          }
        }

        const promptData = safeLocalStorage.getItem(
          STORAGE_KEYS.SELECTED_SYSTEM_PROMPT_ID
        );
        if (promptData) {
          // Placeholder — would need to fetch from backend
        }

        // Read response settings — passed as separate fields to the backend
        const { getResponseSettings } = await import(
          "@/lib/storage/response-settings.storage"
        );
        responseSettings = getResponseSettings();
      } catch {
        // Defaults used
      }

      // Get auth token from localStorage (shared by dashboard's AuthProvider)
      // Auth token is automatically handled by api.getAuthHeaders()

      const abortController = new AbortController();
      abortControllerRef.current = abortController;
      let fullResponse = "";

      try {
        const { api } = await import("@/lib/api");
        await api.streamChat(
          {
            provider_key: providerKey,
            model,
            messages,
            system_prompt: systemPrompt,
            api_key: apiKey || undefined,
            conversation_id: currentConversationId || undefined,
            mode_id: activeMode?.id || undefined,
            response_length: responseSettings.responseLength || undefined,
            language: responseSettings.language || undefined,
            stream: true,
          },
          (content) => {
            fullResponse += content;
            setResponse(fullResponse);
          },
          (meta) => {
            if (meta.conversation_id) {
              setCurrentConversationId(meta.conversation_id as string);
            }
          },
          (errorMsg) => {
            setError(errorMsg);
            setIsLoading(false);
          },
          (doneData) => {
            if (doneData.conversation_id) {
              setCurrentConversationId(doneData.conversation_id as string);
            }
            const assistantMessage: ChatMessage = {
              id: (doneData.message_id as string) || crypto.randomUUID(),
              role: "assistant",
              content: fullResponse,
              timestamp: Date.now(),
              input_tokens: doneData.input_tokens as number,
              output_tokens: doneData.output_tokens as number,
              cost_usd: doneData.cost_usd as number,
              model_used: doneData.model as string,
              provider_key: doneData.provider as string,
              latency_ms: doneData.latency_ms as number,
            };
            setConversationHistory((prev) => [...prev, assistantMessage]);
            setIsLoading(false);
          },
          abortController.signal
        );
      } catch (err: any) {
        if (err.name !== "AbortError") {
          setError(err.message || "Failed to get response");
        }
        setIsLoading(false);
      }
    },
    [input, conversationHistory, currentConversationId, isExpanded, expand, isKeepEngaged]
  );

  const stopGeneration = useCallback(() => {
    if (abortControllerRef.current) {
      abortControllerRef.current.abort();
      abortControllerRef.current = null;
    }
    setIsLoading(false);
  }, []);

  // Handle keyboard shortcuts
  const handleKeyDown = useCallback(
    (e: React.KeyboardEvent) => {
      if (e.key === "Enter" && !e.shiftKey) {
        e.preventDefault();
        if (error) {
          // Retry on Enter when there's an error
          setError(null);
          submitQuery(input);
        } else {
          submitQuery();
        }
      }
      if (e.key === "Escape") {
        collapse();
      }
    },
    [submitQuery, collapse, error, input]
  );

  // Listen for Ctrl+K for Keep Engaged toggle
  useEffect(() => {
    const handleGlobalKeyDown = (e: KeyboardEvent) => {
      if ((e.ctrlKey || e.metaKey) && e.key === "k") {
        e.preventDefault();
        setIsKeepEngaged((prev) => !prev);
      }
    };
    window.addEventListener("keydown", handleGlobalKeyDown);
    return () => window.removeEventListener("keydown", handleGlobalKeyDown);
  }, []);

  // Listen for Tauri shortcut-action events (T035 — global shortcuts)
  useEffect(() => {
    let unlisten: (() => void) | null = null;
    (async () => {
      try {
        const { listen } = await import("@tauri-apps/api/event");
        const { invoke } = await import("@tauri-apps/api/core");
        const { getCurrentWindow } = await import("@tauri-apps/api/window");
        unlisten = await listen<{ action: string }>("shortcut-action", async (event) => {
          switch (event.payload.action) {
            case "toggle_keep_engaged":
              setIsKeepEngaged((prev) => !prev);
              break;
            case "focus_input":
              inputRef.current?.focus();
              break;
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
            case "screenshot":
              try {
                await invoke("start_screen_capture");
              } catch { /* capture not available */ }
              break;
            case "screenshot_capture": {
              // Double-press detection: 400ms window
              const now = Date.now();
              const isDouble = now - lastScreenshotPressRef.current < 400;
              lastScreenshotPressRef.current = now;

              // Clear any pending single-press timer
              if (screenshotTimerRef.current) {
                clearTimeout(screenshotTimerRef.current);
                screenshotTimerRef.current = null;
              }

              try {
                const b64: string = await invoke("capture_monitor_screenshot", { monitorIndex: 0 });
                const shot = { base64: b64, width: 1920, height: 1080 };

                if (isDouble) {
                  // Double press: queue this screenshot, then send all to LLM
                  const allShots = [...screenshotQueueRef.current, shot];
                  setScreenshotQueue([]);

                  // Build attached_files from all queued screenshots
                  const attachedFiles = allShots.map((s, i) => ({
                    id: crypto.randomUUID(),
                    name: `screenshot-${i + 1}-${Date.now()}.png`,
                    type: "image/png",
                    base64: s.base64,
                    data: s.base64,
                    size: Math.round(s.base64.length * 0.75),
                  }));

                  // Auto-submit with screenshots
                  const userMessage: ChatMessage = {
                    id: crypto.randomUUID(),
                    role: "user",
                    content: input.trim() || `Analyze ${allShots.length === 1 ? "this screenshot" : `these ${allShots.length} screenshots`}`,
                    timestamp: Date.now(),
                    attached_files: attachedFiles,
                  };

                  // Clear pending screenshot if any
                  setPendingScreenshot(null);

                  setIsLoading(true);
                  setError(null);
                  setResponse("");

                  if (!isExpanded) {
                    await expand();
                  }

                  let history = [...conversationHistory, userMessage];
                  if (isKeepEngaged && history.length > 20) {
                    history = history.slice(-20);
                  }
                  setConversationHistory(history);
                  setInput("");

                  const messages = history.map((msg) => ({
                    role: msg.role,
                    content: msg.content,
                  }));

                  // Get provider config
                  let providerKey = "openai";
                  let model = "gpt-4o";
                  let apiKey = "";
                  let systemPrompt = "You are a helpful AI assistant.";
                  let responseSettings = { responseLength: "auto", language: "English" };
                  try {
                    const { safeLocalStorage } = await import("@/lib");
                    const { STORAGE_KEYS } = await import("@/config");
                    const providerData = safeLocalStorage.getItem(STORAGE_KEYS.SELECTED_AI_PROVIDER);
                    if (providerData) {
                      const parsed = JSON.parse(providerData);
                      providerKey = parsed.provider || "openai";
                      const vars = parsed.variables || {};
                      model = vars.model || "gpt-4o";
                      apiKey = vars.api_key || "";
                    }
                    if (!apiKey) {
                      const poolData = safeLocalStorage.getItem("imax_api_keys");
                      if (poolData) {
                        const pool = JSON.parse(poolData);
                        const key = pool.find((k: any) => k.provider_key === providerKey && k.is_active);
                        if (key) apiKey = key.api_key;
                      }
                    }
                    const { getResponseSettings } = await import("@/lib/storage/response-settings.storage");
                    responseSettings = getResponseSettings();
                  } catch { /* defaults */ }

                  const abortController = new AbortController();
                  abortControllerRef.current = abortController;
                  let fullResponse = "";
                  try {
                    const { api } = await import("@/lib/api");
                    await api.streamChat(
                      {
                        provider_key: providerKey,
                        model,
                        messages,
                        system_prompt: systemPrompt,
                        api_key: apiKey || undefined,
                        conversation_id: currentConversationId || undefined,
                        mode_id: activeMode?.id || undefined,
                        response_length: responseSettings.responseLength || undefined,
                        language: responseSettings.language || undefined,
                        stream: true,
                      },
                      (content) => { fullResponse += content; setResponse(fullResponse); },
                      (meta) => { if (meta.conversation_id) setCurrentConversationId(meta.conversation_id as string); },
                      (errorMsg) => { setError(errorMsg); setIsLoading(false); },
                      (doneData) => {
                        if (doneData.conversation_id) setCurrentConversationId(doneData.conversation_id as string);
                        const assistantMessage: ChatMessage = {
                          id: (doneData.message_id as string) || crypto.randomUUID(),
                          role: "assistant",
                          content: fullResponse,
                          timestamp: Date.now(),
                          input_tokens: doneData.input_tokens as number,
                          output_tokens: doneData.output_tokens as number,
                          cost_usd: doneData.cost_usd as number,
                          model_used: doneData.model as string,
                          provider_key: doneData.provider as string,
                          latency_ms: doneData.latency_ms as number,
                        };
                        setConversationHistory((prev) => [...prev, assistantMessage]);
                        setIsLoading(false);
                      },
                      abortController.signal
                    );
                  } catch (err: any) {
                    if (err.name !== "AbortError") setError(err.message || "Failed to get response");
                    setIsLoading(false);
                  }
                } else {
                  // Single press: queue the screenshot silently
                  setScreenshotQueue((prev) => [...prev, shot]);
                }
              } catch {
                // capture not available
              }
              break;
            }
            case "toggle_system_audio":
            case "toggle_recording":
              // SessionApp handles the actual toggle via useSystemAudio hook.
              // We receive state updates via system-audio-state event.
              break;
            default:
              break;
          }
        });
      } catch {
        // Not in Tauri context
      }
    })();
    return () => { if (unlisten) unlisten(); };
  }, [toggleSystemAudio, input, conversationHistory, currentConversationId, isExpanded, expand, isKeepEngaged, activeMode]);

  // Listen for screenshot-captured event (T066 — screenshot flow)
  useEffect(() => {
    let unlisten: (() => void) | null = null;
    (async () => {
      try {
        const { listen } = await import("@tauri-apps/api/event");
        unlisten = await listen<{ base64: string; width: number; height: number }>(
          "screenshot-captured",
          (event) => {
            setPendingScreenshot(event.payload);
            // Focus input so user can type a prompt for the screenshot
            inputRef.current?.focus();
          }
        );
      } catch {
        // Not in Tauri context
      }
    })();
    return () => { if (unlisten) unlisten(); };
  }, []);

  // Auto-retry on error after 3 seconds (T029 — FR-033)
  useEffect(() => {
    if (error && !isLoading) {
      autoRetryTimerRef.current = setTimeout(() => {
        const lastUserMsg = [...conversationHistory]
          .reverse()
          .find((m) => m.role === "user");
        if (lastUserMsg) {
          setError(null);
          submitQuery(lastUserMsg.content);
        }
      }, 3000);
      return () => {
        if (autoRetryTimerRef.current) {
          clearTimeout(autoRetryTimerRef.current);
          autoRetryTimerRef.current = null;
        }
      };
    }
  }, [error, isLoading, conversationHistory, submitQuery]);

  // Open dashboard handler
  const handleOpenDashboard = useCallback(async () => {
    if (onOpenDashboard) {
      onOpenDashboard();
      return;
    }
    try {
      const { invoke } = await import("@tauri-apps/api/core");
      await invoke("open_dashboard");
    } catch {
      window.open("/dashboard", "_blank");
    }
  }, [onOpenDashboard]);

  // Close handler
  const handleClose = useCallback(async () => {
    try {
      const { getCurrentWindow } = await import("@tauri-apps/api/window");
      await getCurrentWindow().hide();
    } catch {
      // Browser fallback
    }
  }, []);

  return (
    <div
      className={`w-150 bg-zinc-900/95 backdrop-blur-sm border border-zinc-700/50 flex flex-col overflow-hidden transition-all duration-200 ${
        isExpanded ? "rounded-xl" : "rounded-full"
      } ${invisibleCursor ? "cursor-none" : ""}`}
      style={
        isTauri
          ? { height: isExpanded ? "100vh" : undefined }
          : {
              position: "fixed",
              top: 0,
              left: "50%",
              transform: "translateX(-50%)",
              height: isExpanded ? "600px" : "54px",
              transition: "height 200ms ease",
              zIndex: 9999,
            }
      }
    >
      {/* Collapsed Bar — always visible */}
      <div
        className="flex items-center h-13.5 min-h-13.5 px-3 gap-2"
        data-tauri-drag-region="true"
      >
        {/* Dashboard button */}
        <button
          onClick={handleOpenDashboard}
          className="flex size-8 items-center justify-center rounded-full hover:bg-zinc-700/80 cursor-pointer transition-colors"
          title="Open Dashboard"
        >
          <SparklesIcon className="size-4 text-zinc-300" />
        </button>

        {/* Mode selector */}
        <ModeSelector />

        {/* Screenshot pending indicator */}
        {pendingScreenshot && (
          <button
            onClick={() => setPendingScreenshot(null)}
            className="flex items-center gap-1 text-[10px] font-medium text-blue-400 px-1.5 py-0.5 bg-blue-400/10 rounded-full hover:bg-blue-400/20 transition-colors"
            title="Screenshot attached — click to remove"
          >
            <svg className="w-3 h-3" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
              <rect x="3" y="3" width="18" height="18" rx="2" />
              <circle cx="8.5" cy="8.5" r="1.5" />
              <path d="m21 15-5-5L5 21" />
            </svg>
            <span>IMG</span>
            <XIcon className="w-2.5 h-2.5" />
          </button>
        )}

        {/* Screenshot queue indicator */}
        {screenshotQueue.length > 0 && (
          <button
            onClick={() => setScreenshotQueue([])}
            className="flex items-center gap-1 text-[10px] font-medium text-purple-400 px-1.5 py-0.5 bg-purple-400/10 rounded-full hover:bg-purple-400/20 transition-colors"
            title={`${screenshotQueue.length} screenshot${screenshotQueue.length > 1 ? "s" : ""} queued — press Ctrl+Shift+X twice to send. Click to clear.`}
          >
            <svg className="w-3 h-3" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
              <rect x="3" y="3" width="18" height="18" rx="2" />
              <circle cx="8.5" cy="8.5" r="1.5" />
              <path d="m21 15-5-5L5 21" />
            </svg>
            <span>{screenshotQueue.length}x</span>
            <XIcon className="w-2.5 h-2.5" />
          </button>
        )}

        {/* Input field */}
        <input
          ref={inputRef}
          type="text"
          value={input}
          onChange={(e) => setInput(e.target.value)}
          onKeyDown={handleKeyDown}
          placeholder={pendingScreenshot ? "Describe what you want to know about this screenshot..." : screenshotQueue.length > 0 ? `${screenshotQueue.length} screenshot${screenshotQueue.length > 1 ? "s" : ""} queued — double-press Ctrl+Shift+X to send` : "Ask anything..."}
          className="flex-1 bg-transparent text-sm text-zinc-100 placeholder:text-zinc-500 outline-none border-none"
          autoFocus
        />

        {/* Keep Engaged indicator */}
        {isKeepEngaged && (
          <span className="text-[10px] font-medium text-amber-400 px-1.5 py-0.5 bg-amber-400/10 rounded-full">
            KE {conversationHistory.length > 0 ? `(${Math.ceil(conversationHistory.length / 2)})` : ""}
          </span>
        )}

        {/* Offline indicator */}
        {!isOnline && (
          <span
            className="text-[10px] font-medium text-red-400 px-1.5 py-0.5 bg-red-400/10 rounded-full"
            title="No internet connection — sync paused"
          >
            Offline
          </span>
        )}

        {/* Backend offline indicator (T075) */}
        {!isBackendOnline && (
          <span
            className="text-[10px] font-medium text-orange-400 px-1.5 py-0.5 bg-orange-400/10 rounded-full"
            title="Backend is offline — requests will fail"
          >
            Backend
          </span>
        )}

        {/* System audio toggle (T072) */}
        <button
          onClick={toggleSystemAudio}
          className={`flex size-8 items-center justify-center rounded-full cursor-pointer transition-colors ${
            isAudioCapturing
              ? "bg-blue-500/20 hover:bg-blue-500/30"
              : "hover:bg-zinc-700/80"
          }`}
          title={isAudioCapturing ? "Stop system audio capture" : "Start system audio capture"}
        >
          {isAudioCapturing ? (
            <Volume2Icon className="size-4 text-blue-400" />
          ) : (
            <VolumeXIcon className="size-4 text-zinc-500" />
          )}
        </button>

        {/* Submit / Loading */}
        {isLoading ? (
          <button
            onClick={stopGeneration}
            className="flex size-8 items-center justify-center rounded-full hover:bg-zinc-700/80 cursor-pointer transition-colors"
            title="Stop"
          >
            <Loader2 className="size-4 text-zinc-400 animate-spin" />
          </button>
        ) : (
          <button
            onClick={() => submitQuery()}
            disabled={!input.trim()}
            className="flex size-8 items-center justify-center rounded-full hover:bg-zinc-700/80 cursor-pointer transition-colors disabled:opacity-30"
            title="Send"
          >
            <SendIcon className="size-4 text-zinc-300" />
          </button>
        )}

        {/* Drag handle */}
        <div
          className="flex size-8 items-center justify-center rounded-full hover:bg-zinc-700/80 cursor-move"
          data-tauri-drag-region="true"
          title="Drag to move"
        >
          <GripVerticalIcon className="size-4 text-zinc-500" />
        </div>

        {/* Close */}
        <button
          onClick={handleClose}
          className="flex size-8 items-center justify-center rounded-full hover:bg-red-500/20 cursor-pointer transition-colors"
          title="Close"
        >
          <XIcon className="size-4 text-zinc-500" />
        </button>
      </div>

      {/* Quick Actions — mode-specific action buttons */}
      {!isExpanded && getQuickActions().length > 0 && (
        <QuickActions
          actions={getQuickActions()}
          onAction={(prompt) => submitQuery(prompt)}
          disabled={isLoading}
        />
      )}

      {/* Expanded content — Popover area */}
      {isExpanded && (
        <>
          <QuickActions
            actions={getQuickActions()}
            onAction={(prompt) => submitQuery(prompt)}
            disabled={isLoading}
          />
          <OverlayPopover
            response={response}
            isLoading={isLoading}
            error={error}
            conversationHistory={conversationHistory}
            isKeepEngaged={isKeepEngaged}
            onClose={collapse}
            onRetry={() => {
              setError(null);
              const lastUserMsg = [...conversationHistory]
                .reverse()
                .find((m) => m.role === "user");
              if (lastUserMsg) submitQuery(lastUserMsg.content);
            }}
          />
        </>
      )}
    </div>
  );
}
