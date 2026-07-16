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
  activityStatus?: string;
  /** Quick actions shown only when conversation is empty */
  quickActions?: QuickAction[];
  onQuickAction?: (prompt: string) => void;
  /** Real-time reasoning summary from reasoning models */
  reasoningContent?: string;
  /** Web search sources/citations */
  sources?: string[];
  /** Live web search query indicator */
  searchQuery?: string;
  /** Context-aware empty-state guidance for the live session */
  emptyHint?: string;
  /** Primary setup actions shown before the conversation starts */
  emptyActions?: ReactNode;
  /** Latest live transcript segment shown separately from chat history */
  liveTranscript?: string;
}

export const ChatArea = ({
  response,
  conversationHistory,
  isLoading,
  error,
  activityStatus,
  quickActions,
  onQuickAction,
  reasoningContent,
  sources,
  searchQuery,
  emptyHint = "Ask about your screen or conversation",
  emptyActions,
  liveTranscript,
}: ChatAreaProps) => {
  const scrollRef = useRef<HTMLDivElement>(null);
  const streamingRef = useRef<HTMLDivElement>(null);
  const [autoScroll, setAutoScroll] = useState(true);
  const prevIsLoadingRef = useRef(false);
  const prevResponseEmptyRef = useRef(true);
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

  // When streaming completes, keep the just-finished answer top-aligned (the
  // streaming block was top-aligned; realign to the now-rendered assistant
  // message so it doesn't jump).
  useEffect(() => {
    const wasLoading = prevIsLoadingRef.current;
    prevIsLoadingRef.current = isLoading;

    if (!autoScroll) return;
    // Detect streaming complete: was loading, now not loading, and response cleared
    if (wasLoading && !isLoading && !response) {
      // setTimeout so the DOM has the newly-appended assistant message
      setTimeout(() => {
        const viewport = getViewport();
        if (!viewport) return;
        // Align the newest ASSISTANT answer's top (auto user messages are hidden)
        const assistantMessages = viewport.querySelectorAll("[data-role='assistant']");
        const lastAssistantMsg = assistantMessages[assistantMessages.length - 1] as
          | HTMLElement
          | undefined;
        if (lastAssistantMsg) {
          // Offset-scroll (scrollIntoView is unreliable in Radix ScrollArea)
          const containerRect = viewport.getBoundingClientRect();
          const msgRect = lastAssistantMsg.getBoundingClientRect();
          const scrollOffset = msgRect.top - containerRect.top + viewport.scrollTop - 8;
          viewport.scrollTo({ top: Math.max(0, scrollOffset), behavior: "smooth" });
        }
      }, 100);
      return;
    }
  }, [isLoading, response, autoScroll, getViewport]);

  // When a new answer starts streaming, align its TOP to the viewport so it's
  // read from the beginning (instead of pinning to the bottom); it then grows
  // downward from that top-aligned start.
  useEffect(() => {
    const wasEmpty = prevResponseEmptyRef.current;
    prevResponseEmptyRef.current = !response;
    if (!autoScroll) return;
    if (!(wasEmpty && response)) return;
    setTimeout(() => {
      const viewport = getViewport();
      const el = streamingRef.current;
      if (!viewport || !el) return;
      const containerRect = viewport.getBoundingClientRect();
      const elRect = el.getBoundingClientRect();
      const scrollOffset = elRect.top - containerRect.top + viewport.scrollTop - 8;
      viewport.scrollTo({ top: Math.max(0, scrollOffset), behavior: "smooth" });
    }, 50);
  }, [response, autoScroll, getViewport]);

  const visibleConversationHistory = conversationHistory.filter(
    (message) =>
      !message.ui_hidden &&
      !/^\[(Live transcript context|Current transcript|System state)\]/i.test(
        message.content.trim(),
      ),
  );
  const hasContent =
    response ||
    visibleConversationHistory.length > 0 ||
    isLoading ||
    error ||
    activityStatus ||
    liveTranscript;

  if (!hasContent) {
    return (
      <div className="flex-1 flex flex-col items-center justify-center p-4 gap-3">
        <p className="text-xs text-zinc-500 select-none">
          {emptyHint}
        </p>
        {emptyActions}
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
        {activityStatus && (
          <div className="flex items-center gap-2 rounded-md border border-white/[0.07] bg-white/[0.035] px-2 py-1.5 text-[11px] text-zinc-300">
            <span className="relative flex size-1.5">
              <span className="absolute inline-flex h-full w-full animate-ping rounded-full bg-emerald-300/70" />
              <span className="relative inline-flex size-1.5 rounded-full bg-emerald-300" />
            </span>
            <span>{activityStatus}</span>
          </div>
        )}

        {liveTranscript && (
          <div className="rounded-md border border-emerald-400/15 bg-emerald-400/[0.06] px-2 py-1.5 text-[11px] text-emerald-200">
            <span className="mr-1.5 font-medium text-emerald-300">
              Live transcript
            </span>
            <span>{liveTranscript}</span>
          </div>
        )}

        {/* All conversation messages */}
        {visibleConversationHistory
          .filter((_, index) => {
            // Skip the latest assistant message if we're showing streaming response
            if (response && index === visibleConversationHistory.length - 1) {
              return visibleConversationHistory[index].role !== "assistant";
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
          <div
            ref={streamingRef}
            data-role="assistant-streaming"
            className="overlay-response prose prose-invert prose-sm max-w-none"
          >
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
