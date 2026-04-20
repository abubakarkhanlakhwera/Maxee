/**
 * OverlayPanel — Floating overlay panel that appears on top of the dashboard.
 * In browser dev mode, this replaces the Tauri overlay window.
 * Designed to look like Cluely's floating assistant panel.
 */

import { useState, useRef, useCallback, useEffect } from "react";
import { Card } from "@/components";
import { ChatArea } from "@/pages/app/components/completion/ChatArea";
import { CompletionInput } from "@/pages/app/components/completion/CompletionInput";
import { useCompletion } from "@/hooks";
import { ModeSelector } from "@/components/ModeSelector";
import { useSession } from "@/contexts/session.context";
import { useMeetingDetection, getMeetingLabel } from "@/hooks/useMeetingDetection";
import {
  EyeIcon,
  PauseIcon,
  SquareIcon,
  ChevronUpIcon,
  GripVerticalIcon,
  XIcon,
  SparklesIcon,
  MessageSquareIcon,
  HelpCircleIcon,
  RefreshCwIcon,
  MonitorIcon,
  ZapIcon,
  ScrollTextIcon,
  VideoIcon,
} from "lucide-react";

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

const OVERLAY_POS_KEY = "imax_overlay_pos";
const OVERLAY_SIZE_KEY = "imax_overlay_size";

interface OverlayPanelProps {
  onClose: () => void;
}

export const OverlayPanel = ({ onClose }: OverlayPanelProps) => {
  const { status, endSession, elapsed } = useSession();
  const completion = useCompletion();
  const meeting = useMeetingDetection();

  const [activeTab, setActiveTab] = useState<OverlayTab>("chat");
  const [useScreen, setUseScreen] = useState(false);
  const [smartMode, setSmartMode] = useState(true);
  const [minimized, setMinimized] = useState(false);

  // Dragging state
  const [position, setPosition] = useState(() => {
    try {
      const stored = localStorage.getItem(OVERLAY_POS_KEY);
      if (stored) return JSON.parse(stored);
    } catch {}
    return { x: window.innerWidth - 580, y: 40 };
  });
  const [size] = useState(() => {
    try {
      const stored = localStorage.getItem(OVERLAY_SIZE_KEY);
      if (stored) return JSON.parse(stored);
    } catch {}
    return { width: 540, height: 480 };
  });

  const isDragging = useRef(false);
  const dragOffset = useRef({ x: 0, y: 0 });
  const panelRef = useRef<HTMLDivElement>(null);

  // Save position on change
  useEffect(() => {
    try {
      localStorage.setItem(OVERLAY_POS_KEY, JSON.stringify(position));
    } catch {}
  }, [position]);

  useEffect(() => {
    try {
      localStorage.setItem(OVERLAY_SIZE_KEY, JSON.stringify(size));
    } catch {}
  }, [size]);

  // Drag handlers
  const onDragStart = useCallback(
    (e: React.MouseEvent) => {
      isDragging.current = true;
      dragOffset.current = {
        x: e.clientX - position.x,
        y: e.clientY - position.y,
      };
      e.preventDefault();
    },
    [position]
  );

  useEffect(() => {
    const onMouseMove = (e: MouseEvent) => {
      if (!isDragging.current) return;
      setPosition({
        x: Math.max(0, Math.min(e.clientX - dragOffset.current.x, window.innerWidth - 200)),
        y: Math.max(0, Math.min(e.clientY - dragOffset.current.y, window.innerHeight - 100)),
      });
    };
    const onMouseUp = () => {
      isDragging.current = false;
    };
    window.addEventListener("mousemove", onMouseMove);
    window.addEventListener("mouseup", onMouseUp);
    return () => {
      window.removeEventListener("mousemove", onMouseMove);
      window.removeEventListener("mouseup", onMouseUp);
    };
  }, []);

  const handleClose = () => {
    if (status === "in-progress") {
      endSession();
    }
    onClose();
  };

  // Minimized view — just the control pill
  if (minimized) {
    return (
      <div
        ref={panelRef}
        className="fixed z-[9999]"
        style={{ left: position.x, top: position.y }}
      >
        <div className="flex items-center gap-0.5 bg-zinc-800/95 backdrop-blur-sm rounded-full px-2 py-1 shadow-2xl border border-zinc-700/50">
          <button
            onClick={() => setMinimized(false)}
            className="flex size-7 items-center justify-center rounded-full hover:bg-zinc-700 cursor-pointer transition-colors"
            title="Expand"
          >
            <EyeIcon className="size-3.5 text-zinc-300" />
          </button>

          {status === "in-progress" && (
            <span className="text-[10px] font-mono text-zinc-400 tabular-nums px-1">
              {formatTimer(elapsed)}
            </span>
          )}

          {meeting.activeMeeting && (
            <div className="flex items-center gap-1 px-1.5 py-0.5 bg-green-500/20 rounded-full">
              <VideoIcon className="size-2.5 text-green-400" />
              <span className="text-[9px] text-green-400 font-medium">
                {getMeetingLabel(meeting.activeMeeting.platform)}
              </span>
            </div>
          )}

          <div
            className="flex size-7 items-center justify-center rounded-full hover:bg-zinc-700 cursor-move"
            onMouseDown={onDragStart}
            title="Drag to move"
          >
            <GripVerticalIcon className="size-3.5 text-zinc-400" />
          </div>

          <button
            onClick={handleClose}
            className="flex size-7 items-center justify-center rounded-full hover:bg-red-500/20 cursor-pointer transition-colors"
            title="Close"
          >
            <XIcon className="size-3.5 text-zinc-400" />
          </button>
        </div>
      </div>
    );
  }

  return (
    <div
      ref={panelRef}
      className="fixed z-[9999] flex flex-col"
      style={{
        left: position.x,
        top: position.y,
        width: size.width,
        height: size.height,
      }}
    >
      {/* ─── Top Control Bar (Cluely-style pill) ─── */}
      <div className="flex items-center justify-center py-1.5 select-none">
        <div className="flex items-center gap-0.5 bg-zinc-800/95 backdrop-blur-sm rounded-full px-2 py-1 shadow-2xl border border-zinc-700/50">
          {/* Eye / Stealth indicator */}
          <button
            onClick={() => setMinimized(true)}
            className="flex size-7 items-center justify-center rounded-full hover:bg-zinc-700 cursor-pointer transition-colors"
            title="Minimize to pill"
          >
            <EyeIcon className="size-3.5 text-zinc-300" />
          </button>

          {/* Session controls */}
          {status === "in-progress" && (
            <div className="flex items-center gap-0.5 ml-0.5">
              <span className="text-[10px] font-mono text-zinc-400 tabular-nums px-1">
                {formatTimer(elapsed)}
              </span>
              <button
                className="flex size-7 items-center justify-center rounded-full hover:bg-zinc-700 cursor-pointer transition-colors"
                title="Pause"
              >
                <PauseIcon className="size-3.5 text-zinc-300" />
              </button>
              <button
                onClick={() => endSession()}
                className="flex size-7 items-center justify-center rounded-full hover:bg-red-500/20 cursor-pointer transition-colors"
                title="Stop session"
              >
                <SquareIcon className="size-3 text-zinc-300" />
              </button>
            </div>
          )}

          {/* Meeting indicator */}
          {meeting.activeMeeting && (
            <div className="flex items-center gap-1 px-2 py-0.5 bg-green-500/20 rounded-full ml-1">
              <VideoIcon className="size-2.5 text-green-400" />
              <span className="text-[9px] text-green-400 font-medium">
                {getMeetingLabel(meeting.activeMeeting.platform)}
              </span>
            </div>
          )}

          {/* Minimize */}
          <button
            onClick={() => setMinimized(true)}
            className="flex size-7 items-center justify-center rounded-full hover:bg-zinc-700 cursor-pointer transition-colors"
            title="Minimize"
          >
            <ChevronUpIcon className="size-3.5 text-zinc-400" />
          </button>

          {/* Drag handle */}
          <div
            className="flex size-7 items-center justify-center rounded-full hover:bg-zinc-700 cursor-move"
            onMouseDown={onDragStart}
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
      <Card className="flex-1 flex flex-col p-0 overflow-hidden bg-zinc-900/95 backdrop-blur-sm border border-zinc-700/60 rounded-2xl shadow-2xl">
        {/* Tab Bar: Chat / Transcript */}
        <div className="flex items-center gap-1 px-3 pt-2.5 pb-0 select-none">
          <div className="flex size-7 items-center justify-center rounded-lg">
            <SparklesIcon className="size-3.5 text-zinc-400" />
          </div>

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
        </div>

        {/* Meeting detection banner */}
        {meeting.activeMeeting && (
          <div className="flex items-center gap-2 mx-3 px-3 py-1.5 bg-green-500/10 border border-green-500/20 rounded-lg text-xs">
            <VideoIcon className="size-3.5 text-green-400 shrink-0" />
            <span className="text-green-300">
              <strong>{getMeetingLabel(meeting.activeMeeting.platform)}</strong> detected — maxee is ready to assist
            </span>
          </div>
        )}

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
            <div className="flex-1 flex items-center justify-center p-4">
              <div className="text-center space-y-2">
                <ScrollTextIcon className="size-8 text-zinc-600 mx-auto" />
                <p className="text-xs text-zinc-500">
                  Live transcript will appear here during your conversation
                </p>
              </div>
            </div>
          )}
        </div>

        {/* Quick Actions — always visible above input */}
        <div className="flex items-center gap-2 px-3 pt-1.5 pb-0.5 overflow-x-auto select-none">
          {QUICK_ACTIONS.map((action, i) => (
            <div key={action.label} className="flex items-center gap-2">
              {i > 0 && <span className="text-zinc-700">·</span>}
              <button
                className="flex items-center gap-1 px-1.5 py-0.5 text-[11px] text-zinc-500 hover:text-zinc-200 transition-colors whitespace-nowrap cursor-pointer"
                onClick={() => completion.submitMessage?.(action.prompt)}
                disabled={completion.isLoading}
              >
                {action.icon}
                <span>{action.label}</span>
              </button>
            </div>
          ))}
        </div>

        {/* Input Area */}
        <CompletionInput
          input={completion.input}
          setInput={completion.setInput}
          isLoading={completion.isLoading}
          isHidden={false}
          onSubmit={() => completion.submitMessage?.()}
          onStop={() => completion.stopGeneration?.()}
          onClear={() => completion.clearState?.()}
          attachedFiles={completion.attachedFiles}
          onAddFiles={(files) => completion.addFiles?.(files)}
          onRemoveFile={(id) => completion.removeFile(id)}
          hasConversation={completion.conversationHistory.length > 0}
        />

        {/* Bottom Bar: Use Screen + Smart + Mode Selector */}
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
  );
};
