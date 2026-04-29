import {
  Badge,
  Card,
  Empty,
  Button,
  Markdown,
  Textarea,
} from "@/components";
import {
  Download,
  MessageCircleIcon,
  Trash2,
  SparklesIcon,
  UserIcon,
  SendIcon,
  Loader2,
  PlayIcon,
  ClockIcon,
  BrainIcon,
  GlobeIcon,
  SearchIcon,
  ChevronDown,
  ChevronRight,
  ExternalLinkIcon,
  KeyRound,
} from "lucide-react";
import { useState, useEffect, useRef, useMemo } from "react";
import moment from "moment";
import { useParams, useNavigate } from "react-router-dom";
import { PageLayout } from "@/layouts";
import { useChatCompletion, usePromoAccess } from "@/hooks";
import { useApp } from "@/contexts/app.context";
import { exportConversation, deleteConversation } from "@/lib/api";
import { useSession } from "@/contexts/session.context";

const formatDuration = (ms: number): string => {
  const totalSeconds = Math.floor(ms / 1000);
  const hours = Math.floor(totalSeconds / 3600);
  const minutes = Math.floor((totalSeconds % 3600) / 60);
  const seconds = totalSeconds % 60;
  if (hours > 0) return `${hours}h ${minutes}m`;
  if (minutes > 0) return `${minutes}m ${seconds}s`;
  return `${seconds}s`;
};

const View = () => {
  const { conversationId } = useParams();
  const navigate = useNavigate();
  const messagesEndRef = useRef<HTMLDivElement>(null);
  const { sessions, resumeSession, startSession } = useSession();
  const { hasAccess, loading: promoLoading } = usePromoAccess();
  const completion = useChatCompletion(conversationId as string, { enabled: hasAccess });
  const { selectedAIProvider } = useApp();
  const [isDownloaded, setIsDownloaded] = useState(false);
  const [reasoningEnabled, setReasoningEnabled] = useState(true);
  const [webSearchEnabled, setWebSearchEnabled] = useState(false);
  const [selectedEffort, setSelectedEffort] = useState<"low" | "medium" | "high">("medium");
  const [showEffortDropdown, setShowEffortDropdown] = useState(false);
  const [reasoningExpanded, setReasoningExpanded] = useState(true);

  // Close effort dropdown on any click outside
  useEffect(() => {
    if (!showEffortDropdown) return;
    const close = () => setShowEffortDropdown(false);
    const timer = setTimeout(() => document.addEventListener("click", close), 0);
    return () => { clearTimeout(timer); document.removeEventListener("click", close); };
  }, [showEffortDropdown]);

  // ── Model capability detection ──────────────────────────────────────
  const currentModel = selectedAIProvider?.variables?.model || "";
  const modelCapabilities = useMemo(() => {
    const provider = (selectedAIProvider?.provider || "").toLowerCase();
    const m = currentModel.toLowerCase();
    if (provider !== "openai") return { reasoning: false, webSearch: false };
    const isO1 = m.startsWith("o1");
    const isReasoning = ["o1", "o3", "o4", "gpt-5"].some((p) => m.startsWith(p));
    return { reasoning: isReasoning, webSearch: !isO1 };
  }, [selectedAIProvider?.provider, currentModel]);

  const reasoningEffort = modelCapabilities.reasoning && !reasoningEnabled ? "none" : modelCapabilities.reasoning && reasoningEnabled ? selectedEffort : undefined;

  // Auto-reset toggles when switching to a model that doesn't support them
  useEffect(() => {
    if (!modelCapabilities.webSearch && webSearchEnabled) setWebSearchEnabled(false);
  }, [modelCapabilities.webSearch]);
  useEffect(() => {
    if (!modelCapabilities.reasoning && !reasoningEnabled) setReasoningEnabled(true);
  }, [modelCapabilities.reasoning]);

  // Find session linked to this conversation
  const linkedSession = useMemo(
    () => sessions.find((s) => s.conversationId === conversationId),
    [sessions, conversationId]
  );
  const isPaused = linkedSession?.status === "paused";
  const isActive = linkedSession?.status === "in-progress";

  const handleResume = () => {
    if (!linkedSession) return;
    resumeSession(linkedSession.id);
    (async () => {
      try {
        const { invoke } = await import("@tauri-apps/api/core");
        await invoke("open_overlay");
      } catch {
        navigate("/overlay");
      }
    })();
  };

  const handleOpenSession = () => {
    // If there's already a linked session that's paused, resume it
    if (linkedSession && isPaused) {
      handleResume();
      return;
    }
    // If already active, just open the overlay
    if (linkedSession && isActive) {
      (async () => {
        try {
          const { invoke } = await import("@tauri-apps/api/core");
          await invoke("open_overlay");
        } catch {
          navigate("/overlay");
        }
      })();
      return;
    }
    // Start a new session linked to this conversation
    startSession(conversationId);
    (async () => {
      try {
        const { invoke } = await import("@tauri-apps/api/core");
        await invoke("open_overlay");
      } catch {
        navigate("/overlay");
      }
    })();
  };

  useEffect(() => {
    if (completion.messages.length) {
      setTimeout(() => {
        messagesEndRef.current?.scrollIntoView({ behavior: "smooth" });
      }, 100);
    }
  }, [completion.messages.length]);

  const handleDownload = async () => {
    try {
      const result = await exportConversation(conversationId as string);
      const blob = new Blob([result.markdown], { type: "text/markdown" });
      const url = URL.createObjectURL(blob);
      const a = document.createElement("a");
      a.href = url;
      a.download = `${completion.conversationTitle || "conversation"}.md`;
      a.click();
      URL.revokeObjectURL(url);
      setIsDownloaded(true);
      setTimeout(() => setIsDownloaded(false), 2000);
    } catch (error) {
      console.error("Failed to export:", error);
    }
  };

  const handleDelete = async () => {
    if (!conversationId) return;
    if (confirm("Are you sure you want to delete this conversation?")) {
      try {
        await deleteConversation(conversationId);
        navigate("/chats");
      } catch (error) {
        console.error("Failed to delete:", error);
      }
    }
  };

  if (promoLoading) {
    return (
      <PageLayout
        title="Conversation"
        description="Chat history"
      >
        <div className="flex items-center justify-center gap-2 py-16 text-sm text-muted-foreground">
          <Loader2 className="size-4 animate-spin" />
          Checking promo access...
        </div>
      </PageLayout>
    );
  }

  if (!hasAccess) {
    return (
      <PageLayout
        title="Conversation"
        description="Chat history"
      >
        <div className="flex flex-col items-center gap-4 py-12">
          <Empty
            icon={KeyRound}
            title="Promo access required"
            description="Redeem a promo code in Settings to view chat history."
          />
          <Button variant="outline" onClick={() => navigate("/settings")}>
            Open Settings
          </Button>
        </div>
      </PageLayout>
    );
  }

  return (
    <PageLayout
      isMainTitle={false}
      allowBackButton={true}
      title={completion.conversationTitle || "Conversation"}
      description={
        linkedSession
          ? `${completion.messages.length} messages · Session ${linkedSession.status === "paused" ? "paused" : linkedSession.status === "in-progress" ? "active" : "ended"} · ${formatDuration(linkedSession.durationMs)}`
          : `${completion.messages.length} messages in this conversation`
      }
      rightSlot={
        <div className="flex flex-row items-center gap-2">
          {/* Session status badge + resume */}
          {isPaused && (
            <Button
              variant="outline"
              className="text-[10px] lg:text-sm h-6 lg:h-8 bg-amber-500/10 border-amber-500/30 text-amber-600 hover:bg-amber-500/20 hover:text-amber-700"
              onClick={handleResume}
            >
              <PlayIcon className="size-3 lg:size-4 mr-1" />
              Resume Session
            </Button>
          )}
          {isActive && (
            <Badge className="text-[10px] bg-green-500/15 text-green-600 border-green-500/30">
              <div className="size-1.5 rounded-full bg-green-500 mr-1 animate-pulse" />
              Live Session
            </Badge>
          )}
          {linkedSession && !isPaused && !isActive && (
            <Badge variant="outline" className="text-[10px] text-muted-foreground">
              <ClockIcon className="size-3 mr-1" />
              {formatDuration(linkedSession.durationMs)}
            </Badge>
          )}
          <Button
            variant="outline"
            title={isActive ? "Open overlay window" : isPaused ? "Resume session & open overlay" : "Start session & open overlay"}
            className="text-[10px] lg:text-sm h-6 lg:h-8 bg-primary/10 border-primary/30 text-primary hover:bg-primary/20"
            onClick={handleOpenSession}
          >
            <ExternalLinkIcon className="size-3 lg:size-4 mr-1" />
            {isActive ? "Open Session" : isPaused ? "Resume Session" : "Open Session"}
          </Button>
          <Button
            variant="outline"
            title="Download conversation as markdown"
            className="text-[10px] lg:text-sm h-6 lg:h-8"
            onClick={handleDownload}
            disabled={isDownloaded}
          >
            {isDownloaded ? "Downloaded!" : "Download"}
            <Download className="size-3 lg:size-4 ml-1" />
          </Button>
          <Button
            variant="destructive"
            title="Delete conversation"
            onClick={handleDelete}
            className="text-[10px] lg:text-sm h-6 lg:h-8"
          >
            Delete <Trash2 className="size-3 lg:size-4 ml-1" />
          </Button>
        </div>
      }
    >
      {completion.messages.length === 0 ? (
        <Empty
          isLoading={false}
          icon={MessageCircleIcon}
          title="No messages found"
          description="Start chatting below"
        />
      ) : (
        <div className="flex flex-col gap-4 pb-24 px-2">
          {completion.messages.map((message, index, array) => {
            const isUser = message.role === "user";
            const showDate =
              index === 0 ||
              moment(message.timestamp).format("YYYY-MM-DD") !==
                moment(array[index - 1]?.timestamp).format("YYYY-MM-DD");

            return (
              <div key={message.id}>
                {showDate && (
                  <Badge
                    variant="outline"
                    className="flex items-center justify-center my-4 w-fit mx-auto"
                  >
                    {moment(message.timestamp).format("ddd, MMM D")}
                  </Badge>
                )}

                <div
                  className={`flex gap-3 ${
                    isUser ? "justify-end" : "justify-start"
                  }`}
                >
                  {!isUser && (
                    <div className="flex-shrink-0">
                      <div className="size-7 lg:size-8 rounded-full bg-primary/10 flex items-center justify-center">
                        <SparklesIcon className="size-3 lg:size-4 text-primary" />
                      </div>
                    </div>
                  )}

                  <div
                    className={`flex flex-col gap-1 max-w-[70%] ${
                      isUser ? "items-end" : "items-start"
                    }`}
                  >
                    <Card
                      className={`p-3 text-xs lg:text-sm transition-all shadow-none ${
                        isUser
                          ? "!bg-primary text-primary-foreground !border-primary rounded-tr-sm"
                          : "!bg-muted/50 dark:!bg-muted/30 rounded-tl-sm"
                      }`}
                    >
                      <Markdown>{message.content}</Markdown>
                    </Card>
                    <div className="flex items-center gap-2">
                      <Badge
                        variant="outline"
                        className={`text-[10px] lg:text-xs bg-transparent border-none ${
                          isUser ? "-mr-1" : "-ml-1"
                        }`}
                      >
                        {moment(message.timestamp).format("hh:mm A")}
                      </Badge>
                      {!isUser && message.cost_usd !== undefined && message.cost_usd > 0 && (
                        <Badge variant="outline" className="text-[10px] text-muted-foreground">
                          ${message.cost_usd.toFixed(6)} &bull; {message.input_tokens}+{message.output_tokens} tokens
                        </Badge>
                      )}
                    </div>
                  </div>

                  {isUser && (
                    <div className="flex-shrink-0">
                      <div className="size-7 lg:size-8 rounded-full bg-primary flex items-center justify-center">
                        <UserIcon className="size-3 lg:size-4 text-primary-foreground" />
                      </div>
                    </div>
                  )}
                </div>
              </div>
            );
          })}

          {/* Reasoning summary (collapsible, streams in real-time) */}
          {completion.reasoningContent && (
            <div className="flex gap-3 justify-start">
              <div className="flex-shrink-0">
                <div className="size-7 lg:size-8 rounded-full bg-cyan-500/10 flex items-center justify-center">
                  <BrainIcon className="size-3 lg:size-4 text-cyan-500" />
                </div>
              </div>
              <div className="flex flex-col gap-1 max-w-[70%] items-start">
                <Card className="p-0 text-xs lg:text-sm transition-all shadow-none !bg-cyan-500/5 dark:!bg-cyan-500/10 !border-cyan-500/20 rounded-tl-sm overflow-hidden">
                  <button
                    className="flex items-center gap-1.5 w-full px-3 py-2 text-xs text-cyan-600 dark:text-cyan-400 hover:bg-cyan-500/10 transition-colors"
                    onClick={() => setReasoningExpanded(!reasoningExpanded)}
                  >
                    <span className="font-medium">Reasoning</span>
                    {completion.isLoading && !completion.response && (
                      <Loader2 className="size-3 animate-spin ml-1" />
                    )}
                    {reasoningExpanded ? (
                      <ChevronDown className="size-3 ml-auto" />
                    ) : (
                      <ChevronRight className="size-3 ml-auto" />
                    )}
                  </button>
                  {reasoningExpanded && (
                    <div className="px-3 pb-2 text-xs text-cyan-700/70 dark:text-cyan-300/60 leading-relaxed whitespace-pre-wrap">
                      {completion.reasoningContent}
                    </div>
                  )}
                </Card>
              </div>
            </div>
          )}

          {/* Streaming response */}
          {completion.response && (
            <div className="flex gap-3 justify-start">
              <div className="flex-shrink-0">
                <div className="size-7 lg:size-8 rounded-full bg-primary/10 flex items-center justify-center">
                  <SparklesIcon className="size-3 lg:size-4 text-primary" />
                </div>
              </div>
              <div className="flex flex-col gap-1 max-w-[70%] items-start">
                <Card className="p-3 text-xs lg:text-sm transition-all shadow-none !bg-muted/50 dark:!bg-muted/30 rounded-tl-sm">
                  <Markdown isStreaming={completion.isLoading}>{completion.response}</Markdown>
                </Card>
              </div>
            </div>
          )}

          {/* Loading indicator */}
          {completion.isLoading && !completion.response && !completion.reasoningContent && !completion.searchQuery && (
            <div className="flex gap-3 justify-start">
              <div className="flex-shrink-0">
                <div className="size-7 lg:size-8 rounded-full bg-primary/10 flex items-center justify-center">
                  <Loader2 className="size-3 lg:size-4 text-primary animate-spin" />
                </div>
              </div>
              <div className="flex flex-col gap-1 items-start">
                <span className="text-xs text-muted-foreground animate-pulse">Thinking...</span>
              </div>
            </div>
          )}

          {/* Live web search indicator */}
          {completion.searchQuery && (
            <div className="flex gap-3 justify-start">
              <div className="flex-shrink-0">
                <div className="size-7 lg:size-8 rounded-full bg-blue-500/10 flex items-center justify-center animate-pulse">
                  <SearchIcon className="size-3 lg:size-4 text-blue-500" />
                </div>
              </div>
              <div className="flex flex-col gap-1 items-start">
                <Card className="p-2 px-3 text-xs lg:text-sm transition-all shadow-none !bg-blue-500/5 dark:!bg-blue-500/10 !border-blue-500/20 rounded-tl-sm animate-pulse">
                  <span className="text-blue-600 dark:text-blue-300 text-xs">
                    Searching for: <span className="italic text-blue-700 dark:text-blue-200">"{completion.searchQuery}"</span>
                  </span>
                </Card>
              </div>
            </div>
          )}

          {/* Web sources / citations */}
          {completion.sources && completion.sources.length > 0 && (
            <div className="flex gap-3 justify-start">
              <div className="flex-shrink-0">
                <div className="size-7 lg:size-8 rounded-full bg-blue-500/10 flex items-center justify-center">
                  <GlobeIcon className="size-3 lg:size-4 text-blue-500" />
                </div>
              </div>
              <div className="flex flex-col gap-1 max-w-[70%] items-start">
                <Card className="p-3 text-xs lg:text-sm transition-all shadow-none !bg-blue-500/5 dark:!bg-blue-500/10 !border-blue-500/20 rounded-tl-sm">
                  <div className="flex items-center gap-1.5 mb-2">
                    <span className="text-xs font-medium text-blue-600 dark:text-blue-400">Sources</span>
                  </div>
                  <div className="flex flex-wrap gap-1.5">
                    {completion.sources.map((url: string, i: number) => {
                      let hostname = url;
                      try { hostname = new URL(url).hostname.replace("www.", ""); } catch {}
                      return (
                        <a
                          key={i}
                          href={url}
                          target="_blank"
                          rel="noopener noreferrer"
                          className="inline-flex items-center gap-1 px-2 py-1 text-[11px] text-blue-600 dark:text-blue-300 bg-blue-500/10 hover:bg-blue-500/20 rounded-md transition-colors"
                          title={url}
                        >
                          <GlobeIcon className="size-2.5" />
                          <span className="truncate max-w-[150px]">{hostname}</span>
                        </a>
                      );
                    })}
                  </div>
                </Card>
              </div>
            </div>
          )}

          <div ref={messagesEndRef} />
        </div>
      )}

      {/* Sticky Footer Input */}
      <div className="absolute bottom-0 left-0 right-0 bg-background/10 backdrop-blur">
        {completion.error && (
          <div className="px-4 pt-3 pb-0">
            <div className="p-2 bg-destructive/10 border border-destructive/20 rounded text-sm text-destructive">
              <strong>Error:</strong> {completion.error}
            </div>
          </div>
        )}

        <div className="relative flex items-start gap-2 p-4">
          <div className="flex-1 relative">
            <Textarea
              placeholder="Type a message..."
              className="pr-12 pl-2 resize-none pb-4 pt-3"
              rows={2}
              value={completion.input}
              onChange={(e) => completion.setInput(e.target.value)}
              onKeyDown={(e) => {
                if (e.key === "Enter" && !e.shiftKey) {
                  e.preventDefault();
                  completion.submitMessage(undefined, { reasoning_effort: reasoningEffort, web_search: webSearchEnabled || undefined });
                }
              }}
              disabled={completion.isLoading}
            />
            <div className="absolute right-2 bottom-2 flex items-center gap-1.5">
              {/* Reasoning toggle with effort dropdown — shown for OpenAI, disabled if model lacks reasoning */}
              {selectedAIProvider?.provider?.toLowerCase() === "openai" && (
                <div className="relative">
                  <Button
                    size="icon"
                    variant={modelCapabilities.reasoning && reasoningEnabled ? "default" : "outline"}
                    disabled={!modelCapabilities.reasoning}
                    className={`size-7 lg:size-9 rounded-lg lg:rounded-xl ${
                      !modelCapabilities.reasoning
                        ? "opacity-30 cursor-not-allowed"
                        : reasoningEnabled
                          ? "bg-cyan-600 hover:bg-cyan-700 text-white"
                          : "text-muted-foreground hover:text-foreground"
                    }`}
                    title={
                      !modelCapabilities.reasoning
                        ? "Reasoning not available for this model"
                        : reasoningEnabled
                          ? `Reasoning: ${selectedEffort} — click to change, right-click to turn off`
                          : "Click to enable reasoning"
                    }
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
                  >
                    <BrainIcon className="size-3 lg:size-4" />
                  </Button>
                  {showEffortDropdown && reasoningEnabled && (
                    <div className="absolute bottom-full right-0 mb-1 bg-popover border border-border rounded-md shadow-xl z-50 min-w-[130px] py-0.5">
                      {(["low", "medium", "high"] as const).map((level) => (
                        <button
                          key={level}
                          onClick={() => { setSelectedEffort(level); setShowEffortDropdown(false); }}
                          className={`w-full text-left px-2.5 py-1.5 text-xs transition-colors cursor-pointer ${
                            selectedEffort === level
                              ? "text-cyan-600 dark:text-cyan-400 bg-cyan-500/10"
                              : "text-foreground hover:bg-muted"
                          }`}
                        >
                          {level === "low" && "Low — Fast"}
                          {level === "medium" && "Medium — Balanced"}
                          {level === "high" && "High — Thorough"}
                        </button>
                      ))}
                      <div className="border-t border-border mt-0.5 pt-0.5">
                        <button
                          onClick={() => { setReasoningEnabled(false); setShowEffortDropdown(false); }}
                          className="w-full text-left px-2.5 py-1.5 text-xs text-destructive hover:bg-muted transition-colors cursor-pointer"
                        >
                          Turn Off
                        </button>
                      </div>
                    </div>
                  )}
                </div>
              )}
              {/* Web Search toggle — shown for OpenAI, disabled if model lacks web search */}
              {selectedAIProvider?.provider?.toLowerCase() === "openai" && (
                <Button
                  size="icon"
                  variant={modelCapabilities.webSearch && webSearchEnabled ? "default" : "outline"}
                  disabled={!modelCapabilities.webSearch}
                  className={`size-7 lg:size-9 rounded-lg lg:rounded-xl ${
                    !modelCapabilities.webSearch
                      ? "opacity-30 cursor-not-allowed"
                      : webSearchEnabled
                        ? "bg-blue-600 hover:bg-blue-700 text-white"
                        : "text-muted-foreground hover:text-foreground"
                  }`}
                  title={
                    !modelCapabilities.webSearch
                      ? "Web search not available for this model"
                      : webSearchEnabled ? "Web Search ON — model can search the web" : "Web Search OFF"
                  }
                  onClick={() => modelCapabilities.webSearch && setWebSearchEnabled(!webSearchEnabled)}
                >
                  <GlobeIcon className="size-3 lg:size-4" />
                </Button>
              )}
              <Button
                size="icon"
                className="size-7 lg:size-9 rounded-lg lg:rounded-xl"
                title="Send message"
                onClick={() => completion.submitMessage(undefined, { reasoning_effort: reasoningEffort, web_search: webSearchEnabled || undefined })}
                disabled={completion.isLoading || !completion.input.trim()}
              >
                {completion.isLoading ? (
                  <Loader2 className="size-3 lg:size-4 animate-spin" />
                ) : (
                  <SendIcon className="size-3 lg:size-4" />
                )}
              </Button>
            </div>
          </div>
        </div>
      </div>
    </PageLayout>
  );
};

export default View;
