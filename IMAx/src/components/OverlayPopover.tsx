// OverlayPopover — Expanded content area showing streaming AI response,
// conversation history (when Keep Engaged), and error display.

import { useRef, useEffect, useState } from "react";
import { AlertCircle, RotateCcw, ChevronDown } from "lucide-react";
import { Markdown } from "./Markdown";
import { getResponseSettings } from "@/lib/storage/response-settings.storage";
import type { ChatMessage } from "@/types/completion";

interface OverlayPopoverProps {
  response: string;
  isLoading: boolean;
  error: string | null;
  conversationHistory: ChatMessage[];
  isKeepEngaged: boolean;
  onClose: () => void;
  onRetry: () => void;
}

export function OverlayPopover({
  response,
  isLoading,
  error,
  conversationHistory,
  isKeepEngaged,
  onClose,
  onRetry,
}: OverlayPopoverProps) {
  const scrollRef = useRef<HTMLDivElement>(null);
  const [retryCountdown, setRetryCountdown] = useState<number | null>(null);
  const [autoScroll, setAutoScroll] = useState(true);

  // Read auto-scroll preference
  useEffect(() => {
    setAutoScroll(getResponseSettings().autoScroll);
  }, []);

  // Auto-scroll to bottom on new content (if enabled)
  useEffect(() => {
    if (!autoScroll) return;
    if (scrollRef.current) {
      scrollRef.current.scrollTop = scrollRef.current.scrollHeight;
    }
  }, [response, conversationHistory.length]);

  // Countdown timer for auto-retry display
  useEffect(() => {
    if (error) {
      setRetryCountdown(3);
      const interval = setInterval(() => {
        setRetryCountdown((prev) => {
          if (prev === null || prev <= 1) {
            clearInterval(interval);
            return null;
          }
          return prev - 1;
        });
      }, 1000);
      return () => clearInterval(interval);
    } else {
      setRetryCountdown(null);
    }
  }, [error]);

  // Handle Escape key to collapse
  useEffect(() => {
    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.key === "Escape") {
        onClose();
      }
    };
    window.addEventListener("keydown", handleKeyDown);
    return () => window.removeEventListener("keydown", handleKeyDown);
  }, [onClose]);

  // Filter conversation history for display
  // Show past messages when Keep Engaged is active, otherwise only current response
  const pastMessages = isKeepEngaged
    ? conversationHistory.filter(
        (_, i) => i < conversationHistory.length - (response ? 0 : 1)
      )
    : [];

  return (
    <div className="flex flex-1 flex-col min-h-0 border-t border-zinc-700/50">
      {/* Keep Engaged header with turn badge */}
      {isKeepEngaged && conversationHistory.length > 0 && (
        <div className="flex items-center justify-between px-4 py-1.5 border-b border-zinc-700/30 bg-amber-500/5">
          <span className="text-xs font-medium text-amber-400">
            Keep Engaged
          </span>
          <span className="text-[10px] text-amber-400/60 bg-amber-400/10 px-1.5 py-0.5 rounded-full">
            {Math.ceil(conversationHistory.length / 2)} turn{Math.ceil(conversationHistory.length / 2) !== 1 ? "s" : ""}
          </span>
        </div>
      )}

      {/* Scrollable content area */}
      <div
        ref={scrollRef}
        className="flex-1 overflow-y-auto px-4 py-3 space-y-3 [&::-webkit-scrollbar]:w-1.5 [&::-webkit-scrollbar-track]:bg-transparent [&::-webkit-scrollbar-thumb]:bg-zinc-700 [&::-webkit-scrollbar-thumb]:rounded-full"
      >
        {/* Keep Engaged: show conversation history */}
        {isKeepEngaged &&
          pastMessages.map((msg) => (
            <div
              key={msg.id}
              className={`text-sm ${
                msg.role === "user"
                  ? "text-zinc-400 font-medium"
                  : "text-zinc-200"
              }`}
            >
              {msg.role === "user" ? (
                <div className="flex items-start gap-2 py-1">
                  <span className="text-zinc-500 text-xs mt-0.5">You:</span>
                  <span>{msg.content}</span>
                </div>
              ) : (
                <div className="overlay-response prose prose-invert prose-sm max-w-none">
                  <Markdown>{msg.content}</Markdown>
                </div>
              )}
            </div>
          ))}

        {/* Error display with auto-retry countdown */}
        {error && (
          <div className="flex items-center gap-2 p-3 rounded-lg bg-red-500/10 border border-red-500/20">
            <AlertCircle className="size-4 text-red-400 shrink-0" />
            <span className="text-sm text-red-300 flex-1">
              {error}
              {retryCountdown !== null && (
                <span className="text-red-400/60 ml-1">
                  (retrying in {retryCountdown}s)
                </span>
              )}
            </span>
            <span className="text-xs text-red-400/50 mr-1">Enter to retry</span>
            <button
              onClick={onRetry}
              className="flex items-center gap-1 text-xs text-red-400 hover:text-red-300 cursor-pointer transition-colors"
            >
              <RotateCcw className="size-3" />
              Retry
            </button>
          </div>
        )}

        {/* Current streaming response */}
        {response && !error && (
          <div className="overlay-response prose prose-invert prose-sm max-w-none">
            <Markdown isStreaming={isLoading}>{response}</Markdown>
          </div>
        )}

        {/* Loading state with no response yet */}
        {isLoading && !response && !error && (
          <div className="flex items-center gap-2 py-4 justify-center">
            <div className="flex gap-1">
              <span className="size-1.5 bg-zinc-500 rounded-full animate-bounce [animation-delay:-0.3s]" />
              <span className="size-1.5 bg-zinc-500 rounded-full animate-bounce [animation-delay:-0.15s]" />
              <span className="size-1.5 bg-zinc-500 rounded-full animate-bounce" />
            </div>
            <span className="text-xs text-zinc-500">Thinking...</span>
          </div>
        )}
      </div>

      {/* Bottom bar: collapse button */}
      <div className="flex items-center justify-center px-4 py-1.5 border-t border-zinc-700/30">
        <button
          onClick={onClose}
          className="flex items-center gap-1 text-xs text-zinc-500 hover:text-zinc-300 cursor-pointer transition-colors"
          title="Collapse (Esc)"
        >
          <ChevronDown className="size-3" />
          Collapse
        </button>
      </div>
    </div>
  );
}
