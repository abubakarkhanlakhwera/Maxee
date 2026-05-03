import { useCallback, useEffect, useState } from "react";
import {
  fetchTraces,
  fetchTraceDetail,
  fetchTraceSummary,
  fetchLatencyPercentiles,
  fetchModelBreakdown,
  submitTraceFeedback,
} from "@/lib/api";
import { PageLayout } from "@/layouts";
import { Button, Card, Badge, Empty, Input } from "@/components";
import { usePromoAccess } from "@/hooks";
import {
  ActivityIcon,
  Search,
  DollarSign,
  Clock,
  Zap,
  CheckCircle2,
  XCircle,
  ChevronDown,
  ChevronRight,
  ThumbsUp,
  ThumbsDown,
  Loader2,
  KeyRound,
  BarChart3Icon,
  GaugeIcon,
  LayersIcon,
  FolderOpenIcon,
  ListIcon,
} from "lucide-react";
import moment from "moment";
import { useSession, type Session } from "@/contexts/session.context";
import { useNavigate } from "react-router-dom";

const TRACE_PAGE_SIZE = 60;

// ── Helpers ─────────────────────────────────────────────────────────────

const formatCost = (cost: number): string => {
  if (!cost || cost === 0) return "$0.00";
  if (cost < 0.01) return `$${cost.toFixed(6)}`;
  if (cost < 1) return `$${cost.toFixed(4)}`;
  return `$${cost.toFixed(2)}`;
};

const formatLatency = (ms: number): string => {
  if (!ms || ms === 0) return "—";
  if (ms < 1000) return `${ms}ms`;
  return `${(ms / 1000).toFixed(1)}s`;
};

const formatDuration = (ms: number): string => {
  const totalSeconds = Math.floor(ms / 1000);
  const hours = Math.floor(totalSeconds / 3600);
  const minutes = Math.floor((totalSeconds % 3600) / 60);
  const seconds = totalSeconds % 60;
  if (hours > 0) return `${hours}h ${minutes}m`;
  if (minutes > 0) return `${minutes}m ${seconds}s`;
  return `${seconds}s`;
};

const statusColor = (status: string) => {
  switch (status) {
    case "success":
      return "text-emerald-400";
    case "error":
      return "text-red-400";
    case "pending":
      return "text-amber-400";
    default:
      return "text-muted-foreground";
  }
};

const statusIcon = (status: string) => {
  switch (status) {
    case "success":
      return <CheckCircle2 className="size-3.5 text-emerald-400" />;
    case "error":
      return <XCircle className="size-3.5 text-red-400" />;
    case "pending":
      return <Loader2 className="size-3.5 text-amber-400 animate-spin" />;
    default:
      return null;
  }
};

const formatJsonLike = (value: unknown): string => {
  if (value === null || value === undefined) return "{}";
  if (typeof value === "string") {
    try {
      return JSON.stringify(JSON.parse(value), null, 2);
    } catch {
      return value;
    }
  }
  try {
    return JSON.stringify(value, null, 2);
  } catch {
    return String(value);
  }
};

// ── Summary Cards ───────────────────────────────────────────────────────

const SummaryCards = ({
  summary,
  percentiles,
}: {
  summary: any;
  percentiles: any;
}) => {
  if (!summary) return null;

  const successRate =
    summary.total_traces > 0
      ? ((summary.success_count / summary.total_traces) * 100).toFixed(1)
      : "0.0";

  const cards = [
    {
      label: "Total Traces",
      value: summary.total_traces?.toLocaleString() || "0",
      icon: ActivityIcon,
      sub: `${summary.success_count} success / ${summary.error_count} errors`,
    },
    {
      label: "Success Rate",
      value: `${successRate}%`,
      icon: CheckCircle2,
      sub: `${summary.error_count} failures`,
      valueClass:
        parseFloat(successRate) >= 95
          ? "text-emerald-400"
          : parseFloat(successRate) >= 80
            ? "text-amber-400"
            : "text-red-400",
    },
    {
      label: "Avg Latency",
      value: formatLatency(summary.avg_latency_ms),
      icon: GaugeIcon,
      sub: percentiles
        ? `p50: ${formatLatency(percentiles.p50)} · p95: ${formatLatency(percentiles.p95)}`
        : "—",
    },
    {
      label: "Total Cost",
      value: formatCost(summary.total_cost_usd),
      icon: DollarSign,
      sub: `${(summary.total_tokens || 0).toLocaleString()} tokens`,
    },
  ];

  return (
    <div className="grid grid-cols-2 gap-3 sm:grid-cols-4">
      {cards.map((card) => (
        <Card
          key={card.label}
          className="shadow-none p-4 gap-0 bg-black/5! dark:bg-white/5!"
        >
          <div className="flex items-center justify-between">
            <span className="text-xs text-muted-foreground">{card.label}</span>
            <card.icon className="size-3.5 text-muted-foreground" />
          </div>
          <p
            className={`text-xl font-bold mt-1 ${card.valueClass || "text-foreground"}`}
          >
            {card.value}
          </p>
          <p className="text-xs text-muted-foreground mt-0.5">{card.sub}</p>
        </Card>
      ))}
    </div>
  );
};

// ── Model Breakdown ─────────────────────────────────────────────────────

const ModelBreakdown = ({ models }: { models: any[] }) => {
  if (!models || models.length === 0) return null;

  return (
    <Card className="shadow-none p-4 gap-0 bg-black/5! dark:bg-white/5!">
      <div className="flex items-center gap-2 mb-3">
        <LayersIcon className="size-4 text-muted-foreground" />
        <span className="text-sm font-medium">Model Breakdown</span>
      </div>
      <div className="space-y-2">
        {models.map((m: any, i: number) => {
          const total = m.total_traces || 1;
          const successPct = ((m.success_count / total) * 100).toFixed(0);
          return (
            <div
              key={i}
              className="flex items-center justify-between text-xs"
            >
              <div className="flex items-center gap-2">
                <Badge variant="outline" className="text-xs">
                  {m.provider}
                </Badge>
                <span className="font-medium">{m.model}</span>
              </div>
              <div className="flex items-center gap-4 text-muted-foreground">
                <span>{m.total_traces} runs</span>
                <span className="text-emerald-400">{successPct}%</span>
                <span>{formatLatency(m.avg_latency_ms)}</span>
                <span>{formatCost(m.total_cost_usd)}</span>
              </div>
            </div>
          );
        })}
      </div>
    </Card>
  );
};

// ── Span Waterfall ──────────────────────────────────────────────────────

const SpanRow = ({ span }: { span: any }) => {
  const [expanded, setExpanded] = useState(false);
  const hasDetail = !!(span.input || span.output || span.error);

  return (
    <div className="border-l-2 border-border/40 ml-4">
      <div
        className="flex items-center gap-3 py-2 px-3 hover:bg-white/5 cursor-pointer rounded-r"
        onClick={() => hasDetail && setExpanded(!expanded)}
      >
        <div className="shrink-0">
          {hasDetail ? (
            expanded ? (
              <ChevronDown className="size-3 text-muted-foreground" />
            ) : (
              <ChevronRight className="size-3 text-muted-foreground" />
            )
          ) : (
            <div className="size-3" />
          )}
        </div>
        <div className="shrink-0">{statusIcon(span.status)}</div>
        <div className="w-48 flex items-center gap-2 shrink-0">
          <span className="text-xs font-mono truncate">{span.name}</span>
        </div>
        <Badge variant="outline" className="text-[10px] shrink-0">
          {span.span_type}
        </Badge>
        <div className="flex-1 text-xs text-muted-foreground flex items-center gap-3">
          <span className="flex items-center gap-1">
            <Clock className="size-2.5" />
            {formatLatency(span.latency_ms)}
          </span>
          {(span.input_tokens > 0 || span.output_tokens > 0) && (
            <span className="flex items-center gap-1">
              <Zap className="size-2.5" />
              {span.input_tokens || 0}in / {span.output_tokens || 0}out
            </span>
          )}
          {span.cost_usd > 0 && (
            <span className="flex items-center gap-1">
              <DollarSign className="size-2.5" />
              {formatCost(span.cost_usd)}
            </span>
          )}
        </div>
      </div>

      {/* Expanded span detail */}
      {expanded && (
        <div className="ml-6 mr-3 mb-2 space-y-2">
          {span.error && (
            <div className="bg-red-500/10 border border-red-500/20 rounded p-2">
              <p className="text-xs text-red-400 font-mono">{span.error}</p>
            </div>
          )}
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
            {span.input && (
              <div>
                <p className="text-[10px] text-muted-foreground mb-1 uppercase tracking-wider">
                  Input
                </p>
                <pre className="text-xs bg-black/10 dark:bg-white/5 rounded p-2 max-h-24 overflow-auto font-mono whitespace-pre-wrap">
                  {typeof span.input === "string"
                    ? span.input
                    : JSON.stringify(span.input, null, 2)}
                </pre>
              </div>
            )}
            {span.output && (
              <div>
                <p className="text-[10px] text-muted-foreground mb-1 uppercase tracking-wider">
                  Output
                </p>
                <pre className="text-xs bg-black/10 dark:bg-white/5 rounded p-2 max-h-24 overflow-auto font-mono whitespace-pre-wrap">
                  {typeof span.output === "string"
                    ? span.output
                    : JSON.stringify(span.output, null, 2)}
                </pre>
              </div>
            )}
          </div>
        </div>
      )}
    </div>
  );
};

// ── Expandable Trace Row ────────────────────────────────────────────────

const TraceRow = ({ trace }: { trace: any }) => {
  const [expanded, setExpanded] = useState(false);
  const [detail, setDetail] = useState<any>(null);
  const [loading, setLoading] = useState(false);
  const [feedbackSent, setFeedbackSent] = useState<number | null>(
    trace.feedback_score || null,
  );

  const handleExpand = async () => {
    const next = !expanded;
    setExpanded(next);
    if (next && !detail) {
      setLoading(true);
      try {
        const data = await fetchTraceDetail(trace.id);
        setDetail(data);
        if (data.feedback_score) setFeedbackSent(data.feedback_score);
      } catch (err) {
        console.error("Failed to load trace detail:", err);
      } finally {
        setLoading(false);
      }
    }
  };

  const handleFeedback = async (score: number) => {
    try {
      await submitTraceFeedback(trace.id, { score });
      setFeedbackSent(score);
    } catch (err) {
      console.error("Failed to submit feedback:", err);
    }
  };

  const spans = detail?.spans || [];

  return (
    <div
      className={`border rounded-lg transition-colors ${
        expanded
          ? "border-primary/30 bg-primary/5"
          : "border-border/50 hover:border-border"
      }`}
    >
      {/* Trace header */}
      <div
        className="flex items-center gap-3 px-4 py-3 cursor-pointer"
        onClick={handleExpand}
      >
        <div className="shrink-0">
          {expanded ? (
            <ChevronDown className="size-4 text-muted-foreground" />
          ) : (
            <ChevronRight className="size-4 text-muted-foreground" />
          )}
        </div>
        <div className="shrink-0">{statusIcon(trace.status)}</div>
        <div className="flex-1 min-w-0">
          <div className="flex items-center gap-2">
            <span className="text-sm font-medium truncate">{trace.name}</span>
            <Badge variant="outline" className="text-[10px] shrink-0">
              {trace.provider_key || "—"}
            </Badge>
            {trace.model && (
              <span className="text-xs text-muted-foreground truncate">
                {trace.model}
              </span>
            )}
          </div>
          <div className="flex items-center gap-3 mt-0.5 text-xs text-muted-foreground">
            <span className="font-mono">{trace.id.slice(0, 8)}…</span>
            <span>{moment(trace.created_at).format("HH:mm:ss")}</span>
          </div>
        </div>
        <div className="flex items-center gap-4 shrink-0 text-xs text-muted-foreground">
          <span className="flex items-center gap-1">
            <Clock className="size-3" />
            {formatLatency(trace.latency_ms)}
          </span>
          <span className="flex items-center gap-1">
            <Zap className="size-3" />
            {(trace.total_tokens || 0).toLocaleString()}
          </span>
          <span className="flex items-center gap-1 font-medium text-foreground">
            <DollarSign className="size-3" />
            {formatCost(trace.total_cost_usd)}
          </span>
          {feedbackSent && (
            <span>
              {feedbackSent > 0 ? (
                <ThumbsUp className="size-3 text-emerald-400" />
              ) : (
                <ThumbsDown className="size-3 text-red-400" />
              )}
            </span>
          )}
        </div>
      </div>

      {/* Expanded trace detail */}
      {expanded && (
        <div className="border-t border-border/30 px-4 py-3">
          {loading ? (
            <div className="flex items-center justify-center py-4">
              <Loader2 className="size-4 animate-spin text-muted-foreground" />
            </div>
          ) : detail ? (
            <div className="space-y-3">
              {/* Metadata grid */}
              <div className="grid grid-cols-2 gap-x-8 gap-y-1 text-xs sm:grid-cols-4">
                <div>
                  <span className="text-muted-foreground">Provider</span>
                  <p className="font-medium">
                    {detail.provider_key || "—"}
                  </p>
                </div>
                <div>
                  <span className="text-muted-foreground">Model</span>
                  <p className="font-medium">{detail.model || "—"}</p>
                </div>
                <div>
                  <span className="text-muted-foreground">Latency</span>
                  <p className="font-medium">
                    {formatLatency(detail.latency_ms)}
                  </p>
                </div>
                <div>
                  <span className="text-muted-foreground">Cost</span>
                  <p className="font-medium">
                    {formatCost(detail.total_cost_usd)}
                  </p>
                </div>
                <div>
                  <span className="text-muted-foreground">Tokens</span>
                  <p className="font-medium">
                    {(detail.total_tokens || 0).toLocaleString()}
                  </p>
                </div>
                <div>
                  <span className="text-muted-foreground">Status</span>
                  <p
                    className={`font-medium ${statusColor(detail.status)}`}
                  >
                    {detail.status}
                  </p>
                </div>
                <div>
                  <span className="text-muted-foreground">Run Type</span>
                  <p className="font-medium">{detail.run_type || "—"}</p>
                </div>
                <div>
                  <span className="text-muted-foreground">Started</span>
                  <p className="font-medium">
                    {moment(detail.start_time).format("HH:mm:ss.SSS")}
                  </p>
                </div>
              </div>

              {/* Error */}
              {detail.error && (
                <div className="bg-red-500/10 border border-red-500/20 rounded p-3">
                  <p className="text-xs text-red-400 font-mono">
                    {detail.error}
                  </p>
                </div>
              )}

              {/* Feedback */}
              <div className="flex items-center gap-2">
                <span className="text-xs text-muted-foreground">
                  Feedback:
                </span>
                <button
                  onClick={(e) => {
                    e.stopPropagation();
                    handleFeedback(1);
                  }}
                  title="Thumbs up"
                  className={`p-1 rounded transition-colors cursor-pointer ${
                    feedbackSent === 1
                      ? "bg-emerald-500/20 text-emerald-400"
                      : "text-muted-foreground hover:text-emerald-400 hover:bg-emerald-500/10"
                  }`}
                >
                  <ThumbsUp className="size-3.5" />
                </button>
                <button
                  onClick={(e) => {
                    e.stopPropagation();
                    handleFeedback(-1);
                  }}
                  title="Thumbs down"
                  className={`p-1 rounded transition-colors cursor-pointer ${
                    feedbackSent === -1
                      ? "bg-red-500/20 text-red-400"
                      : "text-muted-foreground hover:text-red-400 hover:bg-red-500/10"
                  }`}
                >
                  <ThumbsDown className="size-3.5" />
                </button>
              </div>

              {/* Spans */}
              {spans.length > 0 && (
                <div>
                  <p className="text-xs text-muted-foreground mb-2 font-medium flex items-center gap-1.5">
                    <LayersIcon className="size-3" />
                    Spans ({spans.length})
                  </p>
                  <div className="space-y-0.5">
                    {spans.map((span: any) => (
                      <SpanRow key={span.id} span={span} />
                    ))}
                  </div>
                </div>
              )}

              {/* Input / Output */}
              {(detail.input || detail.output) && (
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                  {detail.input && (
                    <div>
                      <p className="text-[10px] text-muted-foreground mb-1 uppercase tracking-wider">
                        Input
                      </p>
                      <pre className="text-xs bg-black/10 dark:bg-white/5 rounded p-2 max-h-32 overflow-auto font-mono whitespace-pre-wrap">
                        {formatJsonLike(detail.input)}
                      </pre>
                    </div>
                  )}
                  {detail.output && (
                    <div>
                      <p className="text-[10px] text-muted-foreground mb-1 uppercase tracking-wider">
                        Output
                      </p>
                      <pre className="text-xs bg-black/10 dark:bg-white/5 rounded p-2 max-h-32 overflow-auto font-mono whitespace-pre-wrap">
                        {formatJsonLike(detail.output)}
                      </pre>
                    </div>
                  )}
                </div>
              )}
            </div>
          ) : null}
        </div>
      )}
    </div>
  );
};

// ── Session Card (collapsible, shows traces) ────────────────────────────

const SessionTraceGroup = ({
  session,
  isSelected,
  onSelect,
  traces,
  tracesLoaded,
  isLoadingTraces,
}: {
  session: Session;
  isSelected: boolean;
  onSelect: () => void;
  traces: any[];
  tracesLoaded: boolean;
  isLoadingTraces: boolean;
}) => {
  const totalCost = traces.reduce(
    (sum: number, t: any) => sum + (t.total_cost_usd || 0),
    0,
  );
  const totalTokens = traces.reduce(
    (sum: number, t: any) => sum + (t.total_tokens || 0),
    0,
  );
  const successCount = traces.filter(
    (t: any) => t.status === "success",
  ).length;
  const errorCount = traces.filter((t: any) => t.status === "error").length;

  return (
    <div
      className={`rounded-xl border transition-colors ${
        isSelected ? "border-primary/40 bg-primary/5" : "border-border/50"
      }`}
    >
      {/* Session header */}
      <div
        className="flex items-center gap-3 px-4 py-3 cursor-pointer"
        onClick={onSelect}
      >
        <div className="shrink-0">
          {isSelected ? (
            <ChevronDown className="size-4 text-primary" />
          ) : (
            <ChevronRight className="size-4 text-muted-foreground" />
          )}
        </div>
        <FolderOpenIcon
          className={`size-4 shrink-0 ${isSelected ? "text-primary" : "text-muted-foreground"}`}
        />
        <div className="flex-1 min-w-0">
          <div className="flex items-center gap-2">
            <span className="text-sm font-semibold truncate">
              {session.title}
            </span>
            {session.status === "paused" && (
              <Badge
                variant="outline"
                className="text-[10px] bg-amber-500/10 text-amber-600 border-amber-500/30"
              >
                Paused
              </Badge>
            )}
            {session.status === "in-progress" && (
              <Badge
                variant="outline"
                className="text-[10px] bg-green-500/10 text-green-600 border-green-500/30"
              >
                Active
              </Badge>
            )}
          </div>
          <div className="flex items-center gap-3 mt-0.5 text-xs text-muted-foreground">
            <span>
              {moment(session.startedAt).format("MMM D, HH:mm")}
            </span>
            <span>{formatDuration(session.durationMs)}</span>
            {session.messageCount > 0 && (
              <span>{session.messageCount} messages</span>
            )}
          </div>
        </div>
        <div className="flex items-center gap-4 shrink-0 text-xs text-muted-foreground">
          {tracesLoaded && (
            <>
              <span>
                {traces.length} request{traces.length !== 1 ? "s" : ""}
              </span>
              {successCount > 0 && (
                <span className="flex items-center gap-1 text-emerald-400">
                  <CheckCircle2 className="size-3" />
                  {successCount}
                </span>
              )}
              {errorCount > 0 && (
                <span className="flex items-center gap-1 text-red-400">
                  <XCircle className="size-3" />
                  {errorCount}
                </span>
              )}
              <span className="flex items-center gap-1">
                <Zap className="size-3" />
                {totalTokens.toLocaleString()}
              </span>
              <span className="flex items-center gap-1 font-medium text-foreground">
                <DollarSign className="size-3" />
                {formatCost(totalCost)}
              </span>
            </>
          )}
        </div>
      </div>

      {/* Expanded: show traces */}
      {isSelected && (
        <div className="border-t border-border/30 px-4 py-3">
          {isLoadingTraces ? (
            <div className="flex items-center justify-center py-6">
              <Loader2 className="size-5 animate-spin text-muted-foreground" />
            </div>
          ) : traces.length === 0 ? (
            <div className="text-center py-6 text-sm text-muted-foreground">
              No traces recorded for this session yet.
            </div>
          ) : (
            <div className="space-y-2">
              {traces.map((trace) => (
                <TraceRow key={trace.id} trace={trace} />
              ))}
            </div>
          )}
        </div>
      )}
    </div>
  );
};

// ── Main Page ───────────────────────────────────────────────────────────

const Traces = () => {
  const navigate = useNavigate();
  const { sessions } = useSession();
  const { hasAccess, loading: promoLoading } = usePromoAccess();
  const [isLoading, setIsLoading] = useState(false);
  const [search, setSearch] = useState("");
  const [period, setPeriod] = useState("all");
  const [viewMode, setViewMode] = useState<"sessions" | "all">("all");
  const [selectedSessionId, setSelectedSessionId] = useState<string | null>(
    null,
  );

  // Session-grouped traces cache: sessionId -> traces[]
  const [sessionTraces, setSessionTraces] = useState<
    Record<string, any[]>
  >({});
  const [loadingSessionId, setLoadingSessionId] = useState<string | null>(
    null,
  );

  // Flat trace list (for "All" view)
  const [allTraces, setAllTraces] = useState<any[]>([]);
  const [allTracesLoaded, setAllTracesLoaded] = useState(false);
  const [allTracesOffset, setAllTracesOffset] = useState(0);
  const [allTracesHasMore, setAllTracesHasMore] = useState(true);
  const [isLoadingMoreTraces, setIsLoadingMoreTraces] = useState(false);

  // Analytics
  const [summary, setSummary] = useState<any>(null);
  const [percentiles, setPercentiles] = useState<any>(null);
  const [models, setModels] = useState<any[]>([]);
  const [showAnalytics, setShowAnalytics] = useState(true);

  // Sessions sorted newest first
  const sortedSessions = [...sessions].sort(
    (a, b) =>
      new Date(b.startedAt).getTime() - new Date(a.startedAt).getTime(),
  );

  const filteredSessions = sortedSessions.filter((s) =>
    s.title.toLowerCase().includes(search.toLowerCase()),
  );

  const loadSessionTraces = useCallback(
    async (sessionId: string) => {
      if (!hasAccess) return;
      if (sessionTraces[sessionId]) return; // already loaded
      setLoadingSessionId(sessionId);
      try {
        // Find the session's conversationId to query cost_logs by conversation
        const session = sessions.find((s) => s.id === sessionId);
        const convId = session?.conversationId;
        let data = await fetchTraces({
          ...(convId ? { conversation_id: convId } : { session_id: sessionId }),
          limit: 200,
        });

        // Fallback: if conversation linkage is missing/stale, try direct session_id.
        if ((data.traces || []).length === 0 && convId) {
          data = await fetchTraces({ session_id: sessionId, limit: 200 });
        }

        setSessionTraces((prev) => ({
          ...prev,
          [sessionId]: data.traces || [],
        }));
      } catch (err) {
        console.error("Failed to load session traces:", err);
        setSessionTraces((prev) => ({ ...prev, [sessionId]: [] }));
      } finally {
        setLoadingSessionId(null);
      }
    },
    [hasAccess, sessionTraces, sessions],
  );

  const loadAllTraces = useCallback(async (append = false) => {
    if (!hasAccess) return;
    const nextOffset = append ? allTracesOffset : 0;
    if (append) {
      setIsLoadingMoreTraces(true);
    } else {
      setIsLoading(true);
    }
    try {
      const params: Record<string, any> = {
        limit: TRACE_PAGE_SIZE,
        offset: nextOffset,
      };
      const now = new Date();
      const periodDays: Record<string, number> = {
        "1d": 1,
        "7d": 7,
        "30d": 30,
        "90d": 90,
      };
      if (period !== "all" && periodDays[period]) {
        const from = new Date(
          now.getTime() - periodDays[period] * 86400000,
        );
        params.from_date = from.toISOString();
      }
      const data = await fetchTraces(params);
      const page = data.traces || [];
      setAllTraces((prev) => (append ? [...prev, ...page] : page));
      setAllTracesOffset(nextOffset + page.length);
      setAllTracesHasMore(page.length === TRACE_PAGE_SIZE);
      setAllTracesLoaded(true);
    } catch (err) {
      console.error("Failed to load traces:", err);
    } finally {
      if (append) {
        setIsLoadingMoreTraces(false);
      } else {
        setIsLoading(false);
      }
    }
  }, [allTracesOffset, hasAccess, period]);

  const loadMoreAllTraces = useCallback(async () => {
    if (isLoading || isLoadingMoreTraces || !allTracesHasMore) return;
    await loadAllTraces(true);
  }, [allTracesHasMore, isLoading, isLoadingMoreTraces, loadAllTraces]);

  const loadAnalytics = useCallback(async () => {
    if (!hasAccess) return;
    try {
      const [summaryData, percentilesData, modelsData] =
        await Promise.all([
          fetchTraceSummary(period),
          fetchLatencyPercentiles(period),
          fetchModelBreakdown(period),
        ]);
      setSummary(summaryData);
      setPercentiles(percentilesData);
      setModels(modelsData.models || []);
    } catch (error) {
      console.error("Failed to fetch analytics:", error);
    }
  }, [hasAccess, period]);

  useEffect(() => {
    if (!hasAccess) return;
    loadAnalytics();
  }, [hasAccess, loadAnalytics]);

  useEffect(() => {
    if (!hasAccess) return;
    if (viewMode === "all" && !allTracesLoaded) {
      loadAllTraces();
    }
  }, [hasAccess, viewMode, allTracesLoaded, loadAllTraces]);

  // When selecting a session, load its traces
  const handleSelectSession = (sessionId: string) => {
    if (!hasAccess) return;
    if (selectedSessionId === sessionId) {
      setSelectedSessionId(null);
    } else {
      setSelectedSessionId(sessionId);
      loadSessionTraces(sessionId);
    }
  };

  const filteredAllTraces = allTraces.filter(
    (t) =>
      t.name?.toLowerCase().includes(search.toLowerCase()) ||
      t.model?.toLowerCase().includes(search.toLowerCase()) ||
      t.provider_key?.toLowerCase().includes(search.toLowerCase()) ||
      t.id?.toLowerCase().includes(search.toLowerCase()),
  );

  if (promoLoading) {
    return (
      <PageLayout
        title="Traces"
        description="LangSmith-style observability — track every AI request with latency, cost, and status"
      >
        <div className="flex items-center justify-center gap-2 py-16 text-sm text-muted-foreground">
          <Loader2 className="size-4 animate-spin" />
          Checking analytics access...
        </div>
      </PageLayout>
    );
  }

  if (!hasAccess) {
    return (
      <PageLayout
        title="Traces"
        description="LangSmith-style observability — track every AI request with latency, cost, and status"
      >
        <div className="flex flex-col items-center gap-4 py-12">
          <Empty
            icon={KeyRound}
            title="Analytics access required"
            description="Redeem a user-bound code in Settings to view trace history and analytics."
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
      title="Traces"
      description="LangSmith-style observability — track every AI request with latency, cost, and status"
      rightSlot={
        <div className="flex items-center gap-2">
          {/* View mode toggle */}
          <div className="flex items-center border border-border rounded overflow-hidden">
            <button
              className={`text-xs px-2.5 py-1.5 transition-colors cursor-pointer ${
                viewMode === "sessions"
                  ? "bg-primary/15 text-primary"
                  : "text-muted-foreground hover:text-foreground"
              }`}
              onClick={() => setViewMode("sessions")}
              title="Group by session"
            >
              <FolderOpenIcon className="size-3.5" />
            </button>
            <button
              className={`text-xs px-2.5 py-1.5 transition-colors cursor-pointer ${
                viewMode === "all"
                  ? "bg-primary/15 text-primary"
                  : "text-muted-foreground hover:text-foreground"
              }`}
              onClick={() => setViewMode("all")}
              title="Flat list"
            >
              <ListIcon className="size-3.5" />
            </button>
          </div>
          <select
            className="text-xs bg-transparent border border-border rounded px-2 py-1.5 text-foreground"
            value={period}
            title="Time period"
            onChange={(e) => {
              setPeriod(e.target.value);
              setAllTraces([]);
              setAllTracesOffset(0);
              setAllTracesHasMore(true);
              setAllTracesLoaded(false);
            }}
          >
            <option value="1d">Last 24h</option>
            <option value="7d">Last 7 days</option>
            <option value="30d">Last 30 days</option>
            <option value="90d">Last 90 days</option>
            <option value="all">All time</option>
          </select>
          <button
            className={`text-xs px-2 py-1.5 rounded border transition-colors cursor-pointer ${
              showAnalytics
                ? "border-primary/50 text-primary bg-primary/10"
                : "border-border text-muted-foreground hover:text-foreground"
            }`}
            onClick={() => setShowAnalytics(!showAnalytics)}
            title="Toggle analytics"
          >
            <BarChart3Icon className="size-3.5" />
          </button>
        </div>
      }
    >
      <div className="flex flex-col gap-4 pb-8">
        {/* Summary cards */}
        {showAnalytics && (
          <>
            <SummaryCards summary={summary} percentiles={percentiles} />
            <ModelBreakdown models={models} />
          </>
        )}

        {/* Search / Filters */}
        <div className="flex flex-wrap items-center gap-3">
          <div className="relative w-56">
            <Search className="absolute left-3 top-1/2 size-4 -translate-y-1/2 text-muted-foreground" />
            <Input
              type="text"
              placeholder={
                viewMode === "sessions"
                  ? "Search sessions..."
                  : "Search traces..."
              }
              className="pl-9 focus-visible:ring-0 focus-visible:ring-offset-0"
              value={search}
              onChange={(e) => setSearch(e.target.value)}
            />
          </div>
          {search && (
            <button
              className="text-xs text-muted-foreground underline hover:text-foreground cursor-pointer"
              onClick={() => setSearch("")}
            >
              Clear
            </button>
          )}
          <span className="text-xs text-muted-foreground ml-auto">
            {viewMode === "sessions"
              ? `${filteredSessions.length} session${filteredSessions.length !== 1 ? "s" : ""}`
              : `${filteredAllTraces.length} trace${filteredAllTraces.length !== 1 ? "s" : ""}`}
          </span>
        </div>

        {/* ── Session View ─────────────────────────────────────── */}
        {viewMode === "sessions" &&
          (filteredSessions.length === 0 ? (
            <Empty
              isLoading={false}
              icon={ActivityIcon}
              title="No sessions yet"
              description="Start a session from the dashboard to see traces grouped by session."
            />
          ) : (
            <div className="space-y-2">
              {filteredSessions.map((session) => (
                <SessionTraceGroup
                  key={session.id}
                  session={session}
                  isSelected={selectedSessionId === session.id}
                  onSelect={() => handleSelectSession(session.id)}
                  traces={sessionTraces[session.id] || []}
                  tracesLoaded={!!sessionTraces[session.id]}
                  isLoadingTraces={loadingSessionId === session.id}
                />
              ))}
            </div>
          ))}

        {/* ── Flat Trace View ──────────────────────────────────── */}
        {viewMode === "all" &&
          (isLoading ? (
            <div className="flex items-center justify-center py-12">
              <Loader2 className="size-5 animate-spin text-muted-foreground" />
            </div>
          ) : filteredAllTraces.length === 0 ? (
            <Empty
              isLoading={false}
              icon={ActivityIcon}
              title="No traces yet"
              description="Start making AI requests to see trace analytics here."
            />
          ) : (
            <div className="space-y-2">
              {filteredAllTraces.map((trace) => (
                <TraceRow key={trace.id} trace={trace} />
              ))}
              {allTracesHasMore && (
                <div className="flex justify-center pt-2">
                  <button
                    className="text-xs px-3 py-1.5 rounded border border-border text-muted-foreground hover:text-foreground hover:border-primary/50 transition-colors cursor-pointer disabled:opacity-60"
                    onClick={() => loadMoreAllTraces()}
                    disabled={isLoadingMoreTraces}
                  >
                    {isLoadingMoreTraces ? "Loading..." : "Load more traces"}
                  </button>
                </div>
              )}
            </div>
          ))}
      </div>
    </PageLayout>
  );
};

export default Traces;
