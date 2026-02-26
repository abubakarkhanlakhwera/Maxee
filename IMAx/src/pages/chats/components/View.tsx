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
} from "lucide-react";
import { useState, useEffect, useRef, useMemo } from "react";
import moment from "moment";
import { useParams, useNavigate } from "react-router-dom";
import { PageLayout } from "@/layouts";
import { useChatCompletion } from "@/hooks";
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
  const { sessions, resumeSession } = useSession();

  const completion = useChatCompletion(conversationId as string);
  const [isDownloaded, setIsDownloaded] = useState(false);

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
                  <Markdown>{completion.response}</Markdown>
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
                  completion.submitMessage();
                }
              }}
              disabled={completion.isLoading}
            />
            <Button
              size="icon"
              className="size-7 lg:size-9 rounded-lg lg:rounded-xl absolute right-2 bottom-2"
              title="Send message"
              onClick={() => completion.submitMessage()}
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
    </PageLayout>
  );
};

export default View;
