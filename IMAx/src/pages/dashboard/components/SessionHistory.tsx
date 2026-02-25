import type { Session } from "@/contexts/session.context";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { ClockIcon, CalendarIcon } from "lucide-react";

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

export function SessionHistory({ sessions }: { sessions: Session[] }) {
  const completedSessions = sessions.filter((s) => s.status === "idle");

  if (completedSessions.length === 0) {
    return (
      <Card className="shadow-none border border-border/70 rounded-xl">
        <CardHeader>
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

  const grouped = groupByDate(completedSessions);

  return (
    <Card className="shadow-none border border-border/70 rounded-xl">
      <CardHeader>
        <CardTitle className="text-md lg:text-lg">Session History</CardTitle>
      </CardHeader>
      <CardContent className="space-y-4">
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
              {dateSessions.map((session) => (
                <div
                  key={session.id}
                  className="flex items-center justify-between px-3 py-2.5 rounded-lg bg-muted/30 border border-border/50 hover:bg-muted/50 transition-colors"
                >
                  <div className="flex items-center gap-3">
                    <div className="flex size-8 items-center justify-center rounded-md bg-primary/10">
                      <ClockIcon className="size-4 text-primary" />
                    </div>
                    <div className="flex flex-col">
                      <span className="text-sm font-medium">
                        Interview Session
                      </span>
                      <span className="text-xs text-muted-foreground">
                        {formatTime(session.startedAt)}
                        {session.endedAt && (
                          <> — {formatTime(session.endedAt)}</>
                        )}
                      </span>
                    </div>
                  </div>
                  <div className="flex flex-col items-end">
                    <span className="text-sm font-semibold tabular-nums">
                      {formatDuration(session.durationMs)}
                    </span>
                  </div>
                </div>
              ))}
            </div>
          </div>
        ))}
      </CardContent>
    </Card>
  );
}
