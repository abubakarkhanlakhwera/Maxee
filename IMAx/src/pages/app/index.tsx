import { useState, useMemo } from "react";
import { Card } from "@/components";
import { ChatArea } from "./components/completion/ChatArea";
import { CompletionInput } from "./components/completion/CompletionInput";
import { TranscriptPanel } from "@/components/TranscriptPanel";
import { useAppOverlay, useCompletion, useSystemAudio } from "@/hooks";
import { ModeSelector } from "@/components/ModeSelector";
import { useSession } from "@/contexts/session.context";
import {
  SquareIcon,
  ChevronUpIcon,
  GripVerticalIcon,
  XIcon,
  HomeIcon,
  SparklesIcon,
  MessageSquareIcon,
  HelpCircleIcon,
  RefreshCwIcon,
  MonitorIcon,
  ZapIcon,
  DollarSignIcon,
  CoinsIcon,
} from "lucide-react";
import { ErrorBoundary } from "react-error-boundary";
import { ErrorLayout } from "@/layouts";

type OverlayTab = "chat" | "transcript";

const QUICK_ACTIONS = [
  { label: "Assist", icon: <SparklesIcon className="size-3" />, prompt: "Assist me with the current context." },
  { label: "What should I say?", icon: <MessageSquareIcon className="size-3" />, prompt: "What should I say?" },
  { label: "Follow-up questions", icon: <HelpCircleIcon className="size-3" />, prompt: "Suggest follow-up questions." },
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
  const { status, endSession, elapsed } = useSession();
  const completion = useCompletion();
  const systemAudio = useSystemAudio();
  const [activeTab, setActiveTab] = useState<OverlayTab>("chat");
  const [useScreen, setUseScreen] = useState(false);
  const [smartMode, setSmartMode] = useState(true);

  // Calculate total session cost from conversation history
  const sessionCost = useMemo(() => {
    return completion.conversationHistory
      .filter((msg) => msg.role === "assistant" && msg.cost_usd)
      .reduce((sum, msg) => sum + (msg.cost_usd || 0), 0);
  }, [completion.conversationHistory]);

  // Calculate total tokens
  const sessionTokens = useMemo(() => {
    const msgs = completion.conversationHistory.filter((msg) => msg.role === "assistant");
    return {
      input: msgs.reduce((sum, msg) => sum + (msg.input_tokens || 0), 0),
      output: msgs.reduce((sum, msg) => sum + (msg.output_tokens || 0), 0),
    };
  }, [completion.conversationHistory]);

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
      endSession();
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

  const handleCollapse = async () => {
    try {
      const { getCurrentWindow } = await import("@tauri-apps/api/window");
      const win = getCurrentWindow();
      await win.minimize();
    } catch {
      // Not in Tauri
    }
  };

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
      <div
        className={`w-screen h-screen flex flex-col overflow-hidden bg-transparent ${
          isHidden ? "hidden pointer-events-none" : ""
        }`}
      >
        {/* ─── Top Control Bar (Cluely-style pill) ─── */}
        <div className="flex items-center justify-center py-2 px-2 select-none">
          <div className="flex items-center gap-0.5 bg-zinc-800/95 backdrop-blur-sm rounded-full px-2 py-1 shadow-lg border border-zinc-700/50">
            {/* Dashboard button */}
            <button
              onClick={focusDashboard}
              className="flex size-7 items-center justify-center rounded-full hover:bg-zinc-700 cursor-pointer transition-colors"
              title="Open Dashboard"
            >
              <HomeIcon className="size-3.5 text-zinc-300" />
            </button>

            {/* Session timer + controls */}
            {status === "in-progress" && (
              <div className="flex items-center gap-0.5 ml-0.5">
                <span className="text-[10px] font-mono text-zinc-400 tabular-nums px-1">
                  {formatTimer(elapsed)}
                </span>
                <button
                  onClick={() => endSession()}
                  className="flex size-7 items-center justify-center rounded-full hover:bg-red-500/20 cursor-pointer transition-colors"
                  title="Stop session"
                >
                  <SquareIcon className="size-3 text-zinc-300" />
                </button>
              </div>
            )}

            {/* Cost display in top bar */}
            {sessionCost > 0 && (
              <div className="flex items-center gap-1 px-2 py-0.5 bg-emerald-500/10 rounded-full border border-emerald-500/20">
                <DollarSignIcon className="size-3 text-emerald-400" />
                <span className="text-[10px] font-mono text-emerald-400 tabular-nums">
                  {formatCost(sessionCost)}
                </span>
              </div>
            )}

            {/* Collapse */}
            <button
              onClick={handleCollapse}
              className="flex size-7 items-center justify-center rounded-full hover:bg-zinc-700 cursor-pointer transition-colors"
              title="Minimize"
            >
              <ChevronUpIcon className="size-3.5 text-zinc-400" />
            </button>

            {/* Drag handle */}
            <div
              className="flex size-7 items-center justify-center rounded-full hover:bg-zinc-700 cursor-move"
              data-tauri-drag-region
              title="Drag to move"
            >
              <GripVerticalIcon className="size-3.5 text-zinc-400" />
            </div>

            {/* Close */}
            <button
              onClick={handleClose}
              className="flex size-7 items-center justify-center rounded-full hover:bg-red-500/20 cursor-pointer transition-colors"
              title="Close"
            >
              <XIcon className="size-3.5 text-zinc-400" />
            </button>
          </div>
        </div>

        {/* ─── Main Content Card ─── */}
        <Card className="flex-1 flex flex-col mx-2 mb-2 p-0 overflow-hidden bg-zinc-900/95 backdrop-blur-sm border border-zinc-700/60 rounded-2xl shadow-2xl">
          {/* Tab Bar: Chat / Transcript */}
          <div className="flex items-center gap-1 px-3 pt-2.5 pb-0 select-none">
            <button
              onClick={focusDashboard}
              className="flex size-7 items-center justify-center rounded-lg hover:bg-zinc-800 cursor-pointer transition-colors"
              title="Dashboard"
            >
              <HomeIcon className="size-3.5 text-zinc-400" />
            </button>

            <button
              onClick={() => setActiveTab("chat")}
              className={`px-3 py-1.5 text-xs font-medium rounded-lg transition-colors cursor-pointer ${
                activeTab === "chat"
                  ? "bg-zinc-700/80 text-zinc-100"
                  : "text-zinc-400 hover:text-zinc-200 hover:bg-zinc-800/60"
              }`}
            >
              Chat
            </button>

            <button
              onClick={() => setActiveTab("transcript")}
              className={`px-3 py-1.5 text-xs font-medium rounded-lg transition-colors cursor-pointer ${
                activeTab === "transcript"
                  ? "bg-zinc-700/80 text-zinc-100"
                  : "text-zinc-400 hover:text-zinc-200 hover:bg-zinc-800/60"
              }`}
            >
              Transcript
            </button>

            {/* Spacer */}
            <div className="flex-1" />

            {/* Live cost badge in tab bar */}
            <div className="flex items-center gap-2 text-[10px] text-zinc-500">
              {sessionTokens.input + sessionTokens.output > 0 && (
                <span className="font-mono tabular-nums">
                  {(sessionTokens.input + sessionTokens.output).toLocaleString()} tokens
                </span>
              )}
              {sessionCost > 0 && (
                <span className="flex items-center gap-0.5 font-mono tabular-nums text-emerald-400/80 bg-emerald-500/10 px-1.5 py-0.5 rounded">
                  <CoinsIcon className="size-2.5" />
                  {formatCost(sessionCost)}
                </span>
              )}
            </div>
          </div>

          {/* Quick Actions */}
          <div className="flex items-center gap-3 px-3 py-2 select-none overflow-x-auto">
            {QUICK_ACTIONS.map((action, i) => (
              <div key={action.label} className="flex items-center gap-3">
                {i > 0 && <span className="text-zinc-700">·</span>}
                <button
                  className="flex items-center gap-1.5 text-xs text-zinc-500 hover:text-zinc-200 transition-colors whitespace-nowrap cursor-pointer"
                  onClick={() => completion.submitMessage?.(action.prompt)}
                  disabled={completion.isLoading}
                >
                  {action.icon}
                  <span>{action.label}</span>
                </button>
              </div>
            ))}
          </div>

          {/* Tab Content */}
          <div className="flex-1 flex flex-col min-h-0">
            {activeTab === "chat" ? (
              <ChatArea
                response={completion.response}
                conversationHistory={completion.conversationHistory}
                isLoading={completion.isLoading}
                error={completion.error}
              />
            ) : (
              <TranscriptPanel
                transcriptions={systemAudio.transcriptions}
                capturing={systemAudio.capturing}
                isProcessing={systemAudio.isProcessing}
              />
            )}
          </div>

          {/* Input Area */}
          <CompletionInput
            input={completion.input}
            setInput={completion.setInput}
            isLoading={completion.isLoading}
            isHidden={isHidden}
            onSubmit={() => completion.submitMessage?.()}
            onStop={() => completion.stopGeneration?.()}
            onClear={() => completion.clearState?.()}
            attachedFiles={completion.attachedFiles}
            onAddFiles={(files) => completion.addFiles?.(files)}
            onRemoveFile={(id) => completion.removeFile(id)}
            hasConversation={completion.conversationHistory.length > 0}
          />

          {/* Bottom Bar: Use Screen + Smart + Cost Info */}
          <div className="flex items-center gap-2 px-3 py-1.5 border-t border-zinc-700/40 select-none">
            {/* Use Screen toggle */}
            <button
              onClick={() => setUseScreen(!useScreen)}
              className={`flex items-center gap-1.5 px-2.5 py-1 text-xs font-medium rounded-lg transition-all cursor-pointer ${
                useScreen
                  ? "bg-blue-600 text-white shadow-sm shadow-blue-500/30"
                  : "text-zinc-400 hover:text-zinc-200 hover:bg-zinc-800"
              }`}
            >
              <MonitorIcon className="size-3" />
              <span>Use Screen</span>
            </button>

            {/* Smart mode toggle */}
            <button
              onClick={() => setSmartMode(!smartMode)}
              className={`flex items-center gap-1.5 px-2.5 py-1 text-xs font-medium rounded-lg transition-all cursor-pointer ${
                smartMode
                  ? "bg-amber-600/90 text-white shadow-sm shadow-amber-500/30"
                  : "text-zinc-400 hover:text-zinc-200 hover:bg-zinc-800"
              }`}
            >
              <ZapIcon className="size-3" />
              <span>Smart</span>
            </button>

            {/* Mode Selector */}
            <ModeSelector />

            {/* Spacer */}
            <div className="flex-1" />

            {/* Running cost indicator */}
            <div className="flex items-center gap-1.5 text-[10px] text-zinc-400">
              {sessionCost > 0 && (
                <div className="flex items-center gap-1 px-2 py-0.5 bg-zinc-800 rounded-md border border-zinc-700/50">
                  <DollarSignIcon className="size-3 text-emerald-400" />
                  <span className="font-mono tabular-nums text-emerald-400">
                    {formatCost(sessionCost)}
                  </span>
                </div>
              )}
            </div>

            {/* Send button */}
            <button
              onClick={() => completion.submitMessage?.()}
              disabled={!completion.input.trim() && completion.attachedFiles.length === 0}
              className="flex size-7 items-center justify-center rounded-full bg-blue-600 hover:bg-blue-500 text-white transition-colors cursor-pointer disabled:opacity-30 disabled:cursor-not-allowed"
              title="Send"
            >
              <svg
                className="size-3"
                viewBox="0 0 24 24"
                fill="none"
                stroke="currentColor"
                strokeWidth="2"
                strokeLinecap="round"
                strokeLinejoin="round"
              >
                <path d="m5 12 7-7 7 7" />
                <path d="M12 19V5" />
              </svg>
            </button>
          </div>
        </Card>
      </div>
    </ErrorBoundary>
  );
};

export default App;
