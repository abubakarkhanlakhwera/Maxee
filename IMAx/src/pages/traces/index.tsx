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
import { Card, Badge, Empty, Input } from "@/components";
import {
  ActivityIcon,
  Search,
  DollarSign,
  Clock,
  Zap,
  CheckCircle2,
  XCircle,
  ChevronRight,
  ThumbsUp,
  ThumbsDown,
  Loader2,
  BarChart3Icon,
  GaugeIcon,
  LayersIcon,
} from "lucide-react";
import moment from "moment";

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
          className="shadow-none p-4 gap-0 !bg-black/5 dark:!bg-white/5"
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
    <Card className="shadow-none p-4 gap-0 !bg-black/5 dark:!bg-white/5">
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

const SpanRow = ({ span }: { span: any; traceStart: number }) => {
  return (
    <div className="flex items-center gap-3 py-1.5 px-2 rounded hover:bg-white/5">
      <div className="w-48 flex items-center gap-2 shrink-0">
        {statusIcon(span.status)}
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
        {(span.input_tokens || span.output_tokens) && (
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
  );
};

// ── Trace Detail Panel ──────────────────────────────────────────────────

const TraceDetail = ({
  traceId,
  onClose,
}: {
  traceId: string;
  onClose: () => void;
}) => {
  const [trace, setTrace] = useState<any>(null);
  const [loading, setLoading] = useState(true);
  const [feedbackSent, setFeedbackSent] = useState<number | null>(null);

  useEffect(() => {
    (async () => {
      setLoading(true);
      try {
        const data = await fetchTraceDetail(traceId);
        setTrace(data);
        if (data.feedback_score) setFeedbackSent(data.feedback_score);
      } catch (err) {
        console.error("Failed to fetch trace detail:", err);
      } finally {
        setLoading(false);
      }
    })();
  }, [traceId]);

  const handleFeedback = async (score: number) => {
    try {
      await submitTraceFeedback(traceId, { score });
      setFeedbackSent(score);
    } catch (err) {
      console.error("Failed to submit feedback:", err);
    }
  };

  if (loading) {
    return (
      <Card className="shadow-none p-6 !bg-black/5 dark:!bg-white/5">
        <div className="flex items-center justify-center py-8">
          <Loader2 className="size-5 animate-spin text-muted-foreground" />
        </div>
      </Card>
    );
  }

  if (!trace) return null;

  const traceStart = new Date(trace.start_time).getTime();

  return (
    <Card className="shadow-none p-4 gap-0 !bg-black/5 dark:!bg-white/5">
      {/* Header */}
      <div className="flex items-center justify-between mb-4">
        <div className="flex items-center gap-3">
          {statusIcon(trace.status)}
          <div>
            <p className="text-sm font-medium">{trace.name}</p>
            <p className="text-xs text-muted-foreground font-mono">
              {trace.id.slice(0, 8)}…
            </p>
          </div>
        </div>
        <div className="flex items-center gap-2">
          {/* Feedback buttons */}
          <button
            onClick={() => handleFeedback(1)}
            className={`p-1.5 rounded transition-colors ${
              feedbackSent === 1
                ? "bg-emerald-500/20 text-emerald-400"
                : "text-muted-foreground hover:text-emerald-400 hover:bg-emerald-500/10"
            }`}
            title="Thumbs up"
          >
            <ThumbsUp className="size-3.5" />
          </button>
          <button
            onClick={() => handleFeedback(-1)}
            className={`p-1.5 rounded transition-colors ${
              feedbackSent === -1
                ? "bg-red-500/20 text-red-400"
                : "text-muted-foreground hover:text-red-400 hover:bg-red-500/10"
            }`}
            title="Thumbs down"
          >
            <ThumbsDown className="size-3.5" />
          </button>
          <button
            onClick={onClose}
            className="text-xs text-muted-foreground hover:text-foreground ml-2"
          >
            ✕
          </button>
        </div>
      </div>

      {/* Metadata grid */}
      <div className="grid grid-cols-2 gap-x-8 gap-y-1 text-xs mb-4 sm:grid-cols-4">
        <div>
          <span className="text-muted-foreground">Provider</span>
          <p className="font-medium">{trace.provider_key || "—"}</p>
        </div>
        <div>
          <span className="text-muted-foreground">Model</span>
          <p className="font-medium">{trace.model || "—"}</p>
        </div>
        <div>
          <span className="text-muted-foreground">Latency</span>
          <p className="font-medium">{formatLatency(trace.latency_ms)}</p>
        </div>
        <div>
          <span className="text-muted-foreground">Cost</span>
          <p className="font-medium">{formatCost(trace.total_cost_usd)}</p>
        </div>
        <div>
          <span className="text-muted-foreground">Tokens</span>
          <p className="font-medium">
            {(trace.total_tokens || 0).toLocaleString()}
          </p>
        </div>
        <div>
          <span className="text-muted-foreground">Status</span>
          <p className={`font-medium ${statusColor(trace.status)}`}>
            {trace.status}
          </p>
        </div>
        <div>
          <span className="text-muted-foreground">Run Type</span>
          <p className="font-medium">{trace.run_type || "—"}</p>
        </div>
        <div>
          <span className="text-muted-foreground">Started</span>
          <p className="font-medium">
            {moment(trace.start_time).format("HH:mm:ss.SSS")}
          </p>
        </div>
      </div>

      {/* Error message */}
      {trace.error && (
        <div className="bg-red-500/10 border border-red-500/20 rounded p-3 mb-4">
          <p className="text-xs text-red-400 font-mono">{trace.error}</p>
        </div>
      )}

      {/* Spans waterfall */}
      {trace.spans && trace.spans.length > 0 && (
        <div className="mt-2">
          <p className="text-xs text-muted-foreground mb-2 font-medium flex items-center gap-1.5">
            <LayersIcon className="size-3" />
            Spans ({trace.spans.length})
          </p>
          <div className="border border-border/50 rounded divide-y divide-border/30">
            {trace.spans.map((span: any) => (
              <SpanRow key={span.id} span={span} traceStart={traceStart} />
            ))}
          </div>
        </div>
      )}

      {/* Input / Output */}
      {(trace.input || trace.output) && (
        <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 mt-4">
          {trace.input && (
            <div>
              <p className="text-xs text-muted-foreground mb-1">Input</p>
              <pre className="text-xs bg-black/10 dark:bg-white/5 rounded p-2 max-h-32 overflow-auto font-mono whitespace-pre-wrap">
                {typeof trace.input === "string"
                  ? trace.input
                  : JSON.stringify(JSON.parse(trace.input || "{}"), null, 2)}
              </pre>
            </div>
          )}
          {trace.output && (
            <div>
              <p className="text-xs text-muted-foreground mb-1">Output</p>
              <pre className="text-xs bg-black/10 dark:bg-white/5 rounded p-2 max-h-32 overflow-auto font-mono whitespace-pre-wrap">
                {typeof trace.output === "string"
                  ? trace.output
                  : JSON.stringify(JSON.parse(trace.output || "{}"), null, 2)}
              </pre>
            </div>
          )}
        </div>
      )}
    </Card>
  );
};

// ── Trace List Row ──────────────────────────────────────────────────────

const TraceRow = ({
  trace,
  isSelected,
  onClick,
}: {
  trace: any;
  isSelected: boolean;
  onClick: () => void;
}) => {
  return (
    <div
      className={`flex items-center gap-3 px-4 py-3 cursor-pointer transition-colors rounded ${
        isSelected
          ? "bg-primary/10 border border-primary/30"
          : "hover:bg-white/5 border border-transparent"
      }`}
      onClick={onClick}
    >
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
          <span>{moment(trace.created_at).fromNow()}</span>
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
        {trace.feedback_score && (
          <span>
            {trace.feedback_score > 0 ? (
              <ThumbsUp className="size-3 text-emerald-400" />
            ) : (
              <ThumbsDown className="size-3 text-red-400" />
            )}
          </span>
        )}
      </div>
      <ChevronRight className="size-4 text-muted-foreground shrink-0" />
    </div>
  );
};

// ── Main Page ───────────────────────────────────────────────────────────

const Traces = () => {
  const [traces, setTraces] = useState<any[]>([]);
  const [isLoading, setIsLoading] = useState(true);
  const [search, setSearch] = useState("");
  const [statusFilter, setStatusFilter] = useState("");
  const [period, setPeriod] = useState("7d");
  const [selectedTraceId, setSelectedTraceId] = useState<string | null>(null);

  // Analytics
  const [summary, setSummary] = useState<any>(null);
  const [percentiles, setPercentiles] = useState<any>(null);
  const [models, setModels] = useState<any[]>([]);
  const [showAnalytics, setShowAnalytics] = useState(true);

  const loadTraces = useCallback(async () => {
    setIsLoading(true);
    try {
      const params: Record<string, string> = { limit: "200" };
      if (statusFilter) params.status = statusFilter;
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
      setTraces(data.traces || []);
    } catch (error) {
      console.error("Failed to fetch traces:", error);
    } finally {
      setIsLoading(false);
    }
  }, [statusFilter, period]);

  const loadAnalytics = useCallback(async () => {
    try {
      const [summaryData, percentilesData, modelsData] = await Promise.all([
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
  }, [period]);

  useEffect(() => {
    loadTraces();
    loadAnalytics();
  }, [loadTraces, loadAnalytics]);

  const filteredTraces = traces.filter(
    (t) =>
      t.name?.toLowerCase().includes(search.toLowerCase()) ||
      t.model?.toLowerCase().includes(search.toLowerCase()) ||
      t.provider_key?.toLowerCase().includes(search.toLowerCase()) ||
      t.id?.toLowerCase().includes(search.toLowerCase()),
  );

  return (
    <PageLayout
      title="Traces"
      description="LangSmith-style observability — track every AI request with latency, cost, and status"
      rightSlot={
        <div className="flex items-center gap-2">
          <select
            className="text-xs bg-transparent border border-border rounded px-2 py-1.5 text-foreground"
            value={period}
            onChange={(e) => setPeriod(e.target.value)}
          >
            <option value="1d">Last 24h</option>
            <option value="7d">Last 7 days</option>
            <option value="30d">Last 30 days</option>
            <option value="90d">Last 90 days</option>
            <option value="all">All time</option>
          </select>
          <button
            className={`text-xs px-2 py-1.5 rounded border transition-colors ${
              showAnalytics
                ? "border-primary/50 text-primary bg-primary/10"
                : "border-border text-muted-foreground hover:text-foreground"
            }`}
            onClick={() => setShowAnalytics(!showAnalytics)}
          >
            <BarChart3Icon className="size-3.5" />
          </button>
        </div>
      }
    >
      {traces.length === 0 && !isLoading ? (
        <Empty
          isLoading={isLoading}
          icon={ActivityIcon}
          title="No traces yet"
          description="Start making AI requests to see trace analytics here. Each chat completion creates a trace."
        />
      ) : (
        <div className="flex flex-col gap-4 pb-8">
          {/* Summary cards */}
          {showAnalytics && (
            <>
              <SummaryCards summary={summary} percentiles={percentiles} />
              <ModelBreakdown models={models} />
            </>
          )}

          {/* Filters */}
          <div className="flex flex-wrap items-center gap-3">
            <div className="relative w-56">
              <Search className="absolute left-3 top-1/2 size-4 -translate-y-1/2 text-muted-foreground" />
              <Input
                type="text"
                placeholder="Search traces..."
                className="pl-9 focus-visible:ring-0 focus-visible:ring-offset-0"
                value={search}
                onChange={(e) => setSearch(e.target.value)}
              />
            </div>
            <select
              className="text-xs bg-transparent border border-border rounded px-2 py-1.5 text-foreground"
              value={statusFilter}
              onChange={(e) => setStatusFilter(e.target.value)}
            >
              <option value="">All statuses</option>
              <option value="success">Success</option>
              <option value="error">Error</option>
              <option value="pending">Pending</option>
            </select>
            {(statusFilter || search) && (
              <button
                className="text-xs text-muted-foreground underline hover:text-foreground"
                onClick={() => {
                  setStatusFilter("");
                  setSearch("");
                }}
              >
                Clear filters
              </button>
            )}
            <span className="text-xs text-muted-foreground ml-auto">
              {filteredTraces.length} trace{filteredTraces.length !== 1 ? "s" : ""}
            </span>
          </div>

          {/* Trace detail panel */}
          {selectedTraceId && (
            <TraceDetail
              traceId={selectedTraceId}
              onClose={() => setSelectedTraceId(null)}
            />
          )}

          {/* Trace list */}
          {isLoading ? (
            <div className="flex items-center justify-center py-12">
              <Loader2 className="size-5 animate-spin text-muted-foreground" />
            </div>
          ) : (
            <div className="flex flex-col gap-1">
              {filteredTraces.map((trace) => (
                <TraceRow
                  key={trace.id}
                  trace={trace}
                  isSelected={selectedTraceId === trace.id}
                  onClick={() =>
                    setSelectedTraceId(
                      selectedTraceId === trace.id ? null : trace.id,
                    )
                  }
                />
              ))}
            </div>
          )}
        </div>
      )}
    </PageLayout>
  );
};

export default Traces;
