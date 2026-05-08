/**
 * ChatArea — Scrollable chat history with all messages visible.
 * Shows quick actions in empty state. Auto-scrolls on new content.
 * Scrolls to the latest user question when streaming completes.
 */

import { useRef, useEffect, useState, useCallback, type ReactNode } from "react";
import { Loader2, BrainIcon, GlobeIcon, SearchIcon, ChevronDown, ChevronRight } from "lucide-react";
import { ScrollArea, Markdown } from "@/components";
import { getResponseSettings } from "@/lib/storage/response-settings.storage";
import type { ChatMessage } from "@/types/completion";

interface QuickAction {
  label: string;
  icon: ReactNode;
  prompt: string;
}

interface ChatAreaProps {
  response: string;
  conversationHistory: ChatMessage[];
  isLoading: boolean;
  error: string | null;
  /** Quick actions shown only when conversation is empty */
  quickActions?: QuickAction[];
  onQuickAction?: (prompt: string) => void;
  /** Real-time reasoning summary from reasoning models */
  reasoningContent?: string;
  /** Web search sources/citations */
  sources?: string[];
  /** Live web search query indicator */
  searchQuery?: string;
}

export const ChatArea = ({
  response,
  conversationHistory,
  isLoading,
  error,
  quickActions,
  onQuickAction,
  reasoningContent,
  sources,
  searchQuery,
}: ChatAreaProps) => {
  const scrollRef = useRef<HTMLDivElement>(null);
  const [autoScroll, setAutoScroll] = useState(true);
  const prevIsLoadingRef = useRef(false);
  const [reasoningExpanded, setReasoningExpanded] = useState(true);

  // Get the radix scroll viewport element
  const getViewport = useCallback(() => {
    return scrollRef.current?.querySelector("[data-radix-scroll-area-viewport]") as HTMLElement | null;
  }, []);

  // Read auto-scroll preference from localStorage
  useEffect(() => {
    setAutoScroll(getResponseSettings().autoScroll);
  }, []);

  // Listen for storage changes (settings updated from dashboard)
  useEffect(() => {
    const onStorage = (e: StorageEvent) => {
      if (e.key?.includes("response")) {
        setAutoScroll(getResponseSettings().autoScroll);
      }
    };
    window.addEventListener("storage", onStorage);
    return () => window.removeEventListener("storage", onStorage);
  }, []);

  // When streaming completes, scroll to the latest user question
  useEffect(() => {
    const wasLoading = prevIsLoadingRef.current;
    prevIsLoadingRef.current = isLoading;

    // Detect streaming complete: was loading, now not loading, and response cleared
    if (wasLoading && !isLoading && !response) {
      // Use setTimeout to ensure DOM is fully updated with the new assistant message
      setTimeout(() => {
        const viewport = getViewport();
        if (!viewport) return;
        // Find the last user message element
        const userMessages = viewport.querySelectorAll("[data-role='user']");
        const lastUserMsg = userMessages[userMessages.length - 1] as HTMLElement | undefined;
        if (lastUserMsg) {
          // Calculate offset and scroll directly (scrollIntoView doesn't work well in Radix ScrollArea)
          const containerRect = viewport.getBoundingClientRect();
          const msgRect = lastUserMsg.getBoundingClientRect();
          const scrollOffset = msgRect.top - containerRect.top + viewport.scrollTop - 8;
          viewport.scrollTo({ top: Math.max(0, scrollOffset), behavior: "smooth" });
        }
      }, 100);
      return;
    }
  }, [isLoading, response, getViewport]);

  // Auto-scroll to bottom while streaming (if enabled)
  useEffect(() => {
    if (!autoScroll || !response) return;
    const el = getViewport();
    if (el) {
      el.scrollTop = el.scrollHeight;
    }
  }, [response, autoScroll, getViewport]);

  const hasContent =
    response || conversationHistory.length > 0 || isLoading || error;

  if (!hasContent) {
    return (
      <div className="flex-1 flex flex-col items-center justify-center p-4 gap-3">
        <p className="text-xs text-zinc-500 select-none">
          Ask about your screen or conversation
        </p>
        {quickActions && quickActions.length > 0 && (
          <div className="flex flex-wrap items-center justify-center gap-1.5">
            {quickActions.map((action) => (
              <button
                key={action.label}
                className="flex items-center gap-1.5 px-2.5 py-1 text-[11px] text-zinc-400 hover:text-zinc-100 hover:bg-white/[0.07] rounded-full transition-colors cursor-pointer border border-white/[0.07]"
                onClick={() => onQuickAction?.(action.prompt)}
              >
                {action.icon}
                <span>{action.label}</span>
              </button>
            ))}
          </div>
        )}
      </div>
    );
  }

  return (
    <ScrollArea ref={scrollRef} className="flex-1 min-h-0 overflow-hidden">
      <div className="px-2 min-[500px]:px-3 py-2 space-y-2 max-w-full overflow-hidden">
        {/* All conversation messages */}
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
              data-role={message.role}
              className={`text-sm ${
                message.role === "user"
                  ? "text-emerald-400 border-l-2 border-emerald-500/40 pl-2 py-0.5"
                  : "text-zinc-200"
              }`}
            >
              {message.role === "user" ? (
                <p className="text-xs leading-relaxed text-emerald-400">{message.content}</p>
              ) : (
                <div className="overlay-response prose prose-invert prose-sm max-w-none">
                  <Markdown>{message.content}</Markdown>
                </div>
              )}
            </div>
          ))}

        {/* Error */}
        {error && (
          <div className="p-2 bg-red-500/10 border border-red-500/20 rounded text-xs text-red-400">
            {error}
          </div>
        )}

        {/* Loading */}
        {isLoading && !response && !reasoningContent && !searchQuery && (
          <div className="flex items-center gap-2 text-zinc-400 animate-pulse select-none py-1">
            <Loader2 className="size-3 animate-spin" />
            <span className="text-xs">Thinking...</span>
          </div>
        )}

        {/* Live web search indicator */}
        {searchQuery && (
          <div className="flex items-center gap-2 py-1.5 px-2 rounded-md border border-blue-500/20 bg-blue-500/5 animate-pulse">
            <SearchIcon className="size-3 text-blue-400 flex-shrink-0" />
            <span className="text-[11px] text-blue-300">
              Searching for: <span className="text-blue-200 italic">"{searchQuery}"</span>
            </span>
            <Loader2 className="size-2.5 animate-spin text-blue-400 ml-auto" />
          </div>
        )}

        {/* Reasoning summary (collapsible, streams in real-time) */}
        {reasoningContent && (
          <div className="rounded-md border border-cyan-500/20 bg-cyan-500/5 overflow-hidden">
            <button
              className="flex items-center gap-1.5 w-full px-2 py-1.5 text-[11px] text-cyan-400 hover:bg-cyan-500/10 transition-colors"
              onClick={() => setReasoningExpanded(!reasoningExpanded)}
            >
              <BrainIcon className="size-3 flex-shrink-0" />
              <span className="font-medium">Reasoning</span>
              {isLoading && !response && (
                <Loader2 className="size-2.5 animate-spin ml-1" />
              )}
              {reasoningExpanded ? (
                <ChevronDown className="size-3 ml-auto" />
              ) : (
                <ChevronRight className="size-3 ml-auto" />
              )}
            </button>
            {reasoningExpanded && (
              <div className="px-2 pb-2 text-[11px] text-cyan-300/70 leading-relaxed whitespace-pre-wrap">
                {reasoningContent}
              </div>
            )}
          </div>
        )}

        {/* Streaming response */}
        {response && (
          <div className="overlay-response prose prose-invert prose-sm max-w-none">
            <Markdown isStreaming={isLoading}>{response}</Markdown>
          </div>
        )}

        {/* Web sources / citations */}
        {sources && sources.length > 0 && (
          <div className="rounded-md border border-blue-500/20 bg-blue-500/5 px-2 py-1.5">
            <div className="flex items-center gap-1.5 mb-1">
              <GlobeIcon className="size-3 text-blue-400" />
              <span className="text-[11px] font-medium text-blue-400">Sources</span>
            </div>
            <div className="flex flex-wrap gap-1">
              {sources.map((url, i) => {
                let hostname = url;
                try { hostname = new URL(url).hostname.replace("www.", ""); } catch {}
                return (
                  <a
                    key={i}
                    href={url}
                    target="_blank"
                    rel="noopener noreferrer"
                    className="inline-flex items-center gap-1 px-1.5 py-0.5 text-[10px] text-blue-300 bg-blue-500/10 hover:bg-blue-500/20 rounded transition-colors"
                    title={url}
                  >
                    <span className="truncate max-w-[120px]">{hostname}</span>
                  </a>
                );
              })}
            </div>
          </div>
        )}
      </div>
    </ScrollArea>
  );
};
