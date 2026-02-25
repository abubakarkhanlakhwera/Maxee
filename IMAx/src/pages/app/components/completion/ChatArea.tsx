/**
 * ChatArea — Displays chat messages and AI responses inline within the overlay card.
 * Replaces the old Popover-based response display.
 */

import { useRef, useEffect } from "react";
import { Loader2 } from "lucide-react";
import { ScrollArea, Markdown } from "@/components";
import type { ChatMessage } from "@/types/completion";

interface ChatAreaProps {
  response: string;
  conversationHistory: ChatMessage[];
  isLoading: boolean;
  error: string | null;
}

export const ChatArea = ({
  response,
  conversationHistory,
  isLoading,
  error,
}: ChatAreaProps) => {
  const scrollRef = useRef<HTMLDivElement>(null);

  // Auto-scroll to bottom when new content arrives
  useEffect(() => {
    if (scrollRef.current) {
      const el = scrollRef.current.querySelector(
        "[data-radix-scroll-area-viewport]"
      );
      if (el) {
        el.scrollTop = el.scrollHeight;
      }
    }
  }, [response, conversationHistory.length]);

  const hasContent =
    response || conversationHistory.length > 0 || isLoading || error;

  if (!hasContent) {
    return (
      <div className="flex-1 flex items-center justify-center p-4">
        <p className="text-xs text-zinc-600 select-none">
          Ask about your screen or conversation
        </p>
      </div>
    );
  }

  return (
    <ScrollArea ref={scrollRef} className="flex-1">
      <div className="p-3 space-y-3">
        {/* Render older messages */}
        {conversationHistory
          .filter((_, index) => {
            // Skip the latest assistant message if we're showing streaming response
            if (response && index === conversationHistory.length - 1) {
              return conversationHistory[index].role !== "assistant";
            }
            return true;
          })
          .map((message) => (
            <div
              key={message.id}
              className={`text-sm ${
                message.role === "user"
                  ? "text-zinc-300 border-l-2 border-blue-500/40 pl-2"
                  : "text-zinc-200"
              }`}
            >
              {message.role === "user" ? (
                <p className="text-xs">{message.content}</p>
              ) : (
                <Markdown>{message.content}</Markdown>
              )}
            </div>
          ))}

        {/* Error display */}
        {error && (
          <div className="p-2 bg-red-500/10 border border-red-500/20 rounded text-xs text-red-400">
            {error}
          </div>
        )}

        {/* Loading indicator */}
        {isLoading && !response && (
          <div className="flex items-center gap-2 text-zinc-400 animate-pulse select-none">
            <Loader2 className="size-3.5 animate-spin" />
            <span className="text-xs">Thinking...</span>
          </div>
        )}

        {/* Current streaming response */}
        {response && (
          <div className="text-sm">
            <Markdown>{response}</Markdown>
          </div>
        )}
      </div>
    </ScrollArea>
  );
};
