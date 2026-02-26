import { useState, useRef, useEffect } from "react";
import type { Session } from "@/contexts/session.context";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Badge } from "@/components";
import {
  ClockIcon,
  CalendarIcon,
  PlayIcon,
  MessageSquareIcon,
  ExternalLinkIcon,
  PauseCircleIcon,
  PencilIcon,
  CheckIcon,
} from "lucide-react";
import { ScrollArea } from "@/components/ui";

const formatDuration = (ms: number): string => {
  const totalSeconds = Math.floor(ms / 1000);
  const hours = Math.floor(totalSeconds / 3600);
  const minutes = Math.floor((totalSeconds % 3600) / 60);
  const seconds = totalSeconds % 60;

  if (hours > 0) return `${hours}h ${minutes}m`;
  if (minutes > 0) return `${minutes}m ${seconds}s`;
  return `${seconds}s`;
};

const formatDate = (dateStr: string): string => {
  const date = new Date(dateStr);
  const now = new Date();
  const diffDays = Math.floor(
    (now.getTime() - date.getTime()) / (1000 * 60 * 60 * 24)
  );

  if (diffDays === 0) return "Today";
  if (diffDays === 1) return "Yesterday";
  if (diffDays < 7) return `${diffDays} days ago`;

  return date.toLocaleDateString("en-US", {
    month: "short",
    day: "numeric",
    year: date.getFullYear() !== now.getFullYear() ? "numeric" : undefined,
  });
};

const formatTime = (dateStr: string): string => {
  return new Date(dateStr).toLocaleTimeString("en-US", {
    hour: "numeric",
    minute: "2-digit",
    hour12: true,
  });
};

// Group sessions by date
const groupByDate = (sessions: Session[]): Record<string, Session[]> => {
  const groups: Record<string, Session[]> = {};
  for (const session of sessions) {
    const dateKey = new Date(session.startedAt).toDateString();
    if (!groups[dateKey]) groups[dateKey] = [];
    groups[dateKey].push(session);
  }
  return groups;
};

interface SessionHistoryProps {
  sessions: Session[];
  onResume?: (sessionId: string) => void;
  onViewChat?: (conversationId: string) => void;
  onRename?: (sessionId: string, title: string) => void;
  /** Open a session's conversation in the overlay (guard: only if no session is in-progress) */
  onOpen?: (session: Session) => void;
  /** Whether a session is currently in-progress (disables row click) */
  hasActiveSession?: boolean;
}

export function SessionHistory({ sessions, onResume, onViewChat, onRename, onOpen, hasActiveSession }: SessionHistoryProps) {
  const [editingId, setEditingId] = useState<string | null>(null);
  const [editValue, setEditValue] = useState("");
  const editRef = useRef<HTMLInputElement>(null);

  useEffect(() => {
    if (editingId && editRef.current) {
      editRef.current.focus();
      editRef.current.select();
    }
  }, [editingId]);

  const startEdit = (session: Session) => {
    setEditingId(session.id);
    setEditValue(session.title);
  };

  const commitEdit = () => {
    if (editingId && editValue.trim() && onRename) {
      onRename(editingId, editValue.trim());
    }
    setEditingId(null);
  };
  // Show all sessions (idle or paused), sorted newest first; scroll area caps visible to ~6
  const displaySessions = sessions
    .filter((s) => s.status === "idle" || s.status === "paused")
    .sort((a, b) => new Date(b.startedAt).getTime() - new Date(a.startedAt).getTime());

  if (displaySessions.length === 0) {
    return (
      <Card className="shadow-none border border-border/70 rounded-xl">
        <CardHeader className="pb-2">
          <CardTitle className="text-md lg:text-lg">Session History</CardTitle>
        </CardHeader>
        <CardContent>
          <div className="flex flex-col items-center justify-center py-12 text-muted-foreground">
            <ClockIcon className="size-10 mb-3 opacity-40" />
            <p className="text-sm font-medium">No sessions yet</p>
            <p className="text-xs mt-1">
              Start your first session by clicking "Start IMAx" above
            </p>
          </div>
        </CardContent>
      </Card>
    );
  }

  const grouped = groupByDate(displaySessions);

  return (
    <Card className="shadow-none border border-border/70 rounded-xl flex flex-col">
      <CardHeader className="pb-2 shrink-0">
        <CardTitle className="text-md lg:text-lg">Session History</CardTitle>
      </CardHeader>
      <CardContent className="min-h-0 p-0">
        <ScrollArea className="h-100 overflow-hidden px-6 pb-4">
          <div className="space-y-4">
            {Object.entries(grouped).map(([dateKey, dateSessions]) => (
              <div key={dateKey}>
                {/* Date Header */}
                <div className="flex items-center gap-2 mb-2">
                  <CalendarIcon className="size-3.5 text-muted-foreground" />
                  <span className="text-xs font-medium text-muted-foreground uppercase tracking-wider">
                    {formatDate(dateSessions[0].startedAt)}
                  </span>
                </div>

                {/* Sessions */}
                <div className="space-y-1.5">
                  {dateSessions.map((session) => {
                    const isPaused = session.status === "paused";
                    const hasChat = !!session.conversationId;

                    return (
                      <div
                        key={session.id}
                        className={`group/row flex items-center justify-between px-3 py-2.5 rounded-lg border transition-colors ${
                          isPaused
                            ? "bg-amber-500/5 border-amber-500/30 hover:bg-amber-500/10"
                            : "bg-muted/30 border-border/50 hover:bg-muted/50"
                        } ${onOpen && !hasActiveSession ? "cursor-pointer" : ""}`}
                        onClick={() => {
                          if (editingId) return;
                          if (onOpen && !hasActiveSession) {
                            onOpen(session);
                          }
                        }}
                        title={onOpen && !hasActiveSession ? "Click to open in overlay" : hasActiveSession ? "End current session first" : undefined}
                      >
                        <div className="flex items-center gap-3 min-w-0 flex-1">
                          <div className={`flex size-8 items-center justify-center rounded-md shrink-0 ${
                            isPaused ? "bg-amber-500/15" : "bg-primary/10"
                          }`}>
                            {isPaused ? (
                              <PauseCircleIcon className="size-4 text-amber-500" />
                            ) : (
                              <ClockIcon className="size-4 text-primary" />
                            )}
                          </div>
                          <div className="flex flex-col min-w-0">
                            <div className="flex items-center gap-2">
                              {editingId === session.id ? (
                                <div className="flex items-center gap-1">
                                  <input
                                    ref={editRef}
                                    className="text-sm font-medium bg-transparent border-b border-primary/50 outline-none px-0 py-0 w-40"
                                    value={editValue}
                                    onChange={(e) => setEditValue(e.target.value)}
                                    onKeyDown={(e) => {
                                      if (e.key === "Enter") commitEdit();
                                      if (e.key === "Escape") setEditingId(null);
                                    }}
                                    onBlur={commitEdit}
                                  />
                                  <button onClick={commitEdit} className="text-primary hover:text-primary/80 cursor-pointer">
                                    <CheckIcon className="size-3" />
                                  </button>
                                </div>
                              ) : (
                                <span
                                  className="text-sm font-medium truncate cursor-pointer hover:underline"
                                  onClick={() => startEdit(session)}
                                  title="Click to rename"
                                >
                                  {session.title}
                                </span>
                              )}
                              {onRename && editingId !== session.id && (
                                <button
                                  onClick={(e) => { e.stopPropagation(); startEdit(session); }}
                                  className="text-muted-foreground hover:text-foreground transition-colors opacity-0 group-hover/row:opacity-100 cursor-pointer"
                                  title="Rename session"
                                >
                                  <PencilIcon className="size-3" />
                                </button>
                              )}
                              {isPaused && editingId !== session.id && (
                                <Badge variant="outline" className="text-[10px] bg-amber-500/10 text-amber-600 border-amber-500/30 shrink-0">
                                  Paused
                                </Badge>
                              )}
                            </div>
                            <div className="flex items-center gap-2 text-xs text-muted-foreground">
                              <span>
                                {formatTime(session.startedAt)}
                                {session.endedAt && (
                                  <> — {formatTime(session.endedAt)}</>
                                )}
                              </span>
                              {session.messageCount > 0 && (
                                <span className="flex items-center gap-0.5">
                                  <MessageSquareIcon className="size-3" />
                                  {session.messageCount}
                                </span>
                              )}
                            </div>
                          </div>
                        </div>

                        <div className="flex items-center gap-2 shrink-0 ml-2">
                          <span className="text-sm font-semibold tabular-nums">
                            {formatDuration(session.durationMs)}
                          </span>

                          {/* Resume button for paused sessions */}
                          {isPaused && onResume && (
                            <button
                              onClick={(e) => { e.stopPropagation(); onResume(session.id); }}
                              className="flex items-center gap-1 px-2 py-1 text-[11px] font-medium rounded-md bg-amber-500 text-white hover:bg-amber-600 transition-colors cursor-pointer"
                              title="Resume this session"
                            >
                              <PlayIcon className="size-3" />
                              Resume
                            </button>
                          )}

                          {/* View chat button for sessions with conversation */}
                          {hasChat && !isPaused && onViewChat && (
                            <button
                              onClick={(e) => { e.stopPropagation(); onViewChat(session.conversationId!); }}
                              className="flex items-center gap-1 px-2 py-1 text-[11px] font-medium rounded-md text-muted-foreground hover:text-foreground hover:bg-muted/60 border border-border/50 transition-colors cursor-pointer"
                              title="View conversation"
                            >
                              <ExternalLinkIcon className="size-3" />
                              Chat
                            </button>
                          )}
                        </div>
                      </div>
                    );
                  })}
                </div>
              </div>
            ))}
          </div>
        </ScrollArea>
      </CardContent>
    </Card>
  );
}
