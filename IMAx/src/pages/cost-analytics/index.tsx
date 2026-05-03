import { useCallback, useEffect, useState } from "react";
import { fetchCostLogs } from "@/lib/api";
import { PageLayout } from "@/layouts";
import {
  Card,
  Badge,
  Empty,
  Input,
} from "@/components";
import { BarChart3Icon, Search, DollarSign, Clock, Zap, KeyRound, Loader2 } from "lucide-react";
import moment from "moment";
import { usePromoAccess } from "@/hooks";
import { useNavigate } from "react-router-dom";

const formatCost = (cost: number): string => {
  if (cost < 0.01) return `$${cost.toFixed(6)}`;
  if (cost < 1) return `$${cost.toFixed(4)}`;
  return `$${cost.toFixed(2)}`;
};

const CostAnalytics = () => {
  const navigate = useNavigate();
  const { hasAccess, loading: promoLoading } = usePromoAccess();
  const [logs, setLogs] = useState<any[]>([]);
  const [isLoading, setIsLoading] = useState(true);
  const [search, setSearch] = useState("");
  const [providerFilter, setProviderFilter] = useState("");
  const [fromDate, setFromDate] = useState("");
  const [toDate, setToDate] = useState("");

  const loadLogs = useCallback(async () => {
    if (!hasAccess) {
      setLogs([]);
      setIsLoading(false);
      return;
    }
    setIsLoading(true);
    try {
      const params: Record<string, string> = { limit: "500" };
      if (providerFilter) params.provider = providerFilter;
      if (fromDate) params.from_date = new Date(fromDate).toISOString();
      if (toDate) params.to_date = new Date(toDate + "T23:59:59").toISOString();
      const data = await fetchCostLogs(params);
      setLogs(data.logs || []);
    } catch (error) {
      console.error("Failed to fetch cost logs:", error);
    } finally {
      setIsLoading(false);
    }
  }, [hasAccess, providerFilter, fromDate, toDate]);

  useEffect(() => {
    if (!promoLoading) {
      loadLogs();
    }
  }, [loadLogs, promoLoading]);

  const filteredLogs = logs.filter(
    (log) =>
      log.model?.toLowerCase().includes(search.toLowerCase()) ||
      log.provider_key?.toLowerCase().includes(search.toLowerCase()) ||
      log.provider?.toLowerCase().includes(search.toLowerCase())
  );

  // Group by date
  const groupedLogs = filteredLogs.reduce((acc, log) => {
    const dateKey = moment(log.created_at).format("YYYY-MM-DD");
    if (!acc[dateKey]) acc[dateKey] = [];
    acc[dateKey].push(log);
    return acc;
  }, {} as Record<string, any[]>);

  const sortedDates = Object.keys(groupedLogs).sort((a, b) =>
    moment(b).diff(moment(a))
  );

  return (
    <PageLayout
      title="Cost Analytics"
      description="Detailed breakdown of every AI request, tokens, and costs"
    >
      {promoLoading ? (
        <div className="flex items-center justify-center gap-2 py-16 text-sm text-muted-foreground">
          <Loader2 className="size-4 animate-spin" />
          Checking analytics access...
        </div>
      ) : !hasAccess ? (
        <div className="flex flex-col items-center gap-4 py-12">
          <Empty
            icon={KeyRound}
            title="Analytics access required"
            description="Redeem a user-bound code in Settings to view cost analytics."
          />
          <button
            className="rounded-md border border-border px-3 py-2 text-sm hover:bg-muted"
            onClick={() => navigate("/settings")}
          >
            Open Settings
          </button>
        </div>
      ) : logs.length === 0 ? (
        <Empty
          isLoading={isLoading}
          icon={BarChart3Icon}
          title="No cost data yet"
          description="Start making AI requests to see cost analytics here"
        />
      ) : (
        <div className="flex flex-col gap-4 pb-8">
          <div className="flex flex-wrap items-end gap-3">
            <div className="relative w-56">
              <Search className="absolute left-3 top-1/2 size-4 -translate-y-1/2 text-muted-foreground" />
              <Input
                type="text"
                placeholder="Search model or provider..."
                className="pl-9 focus-visible:ring-0 focus-visible:ring-offset-0"
                value={search}
                onChange={(e) => setSearch(e.target.value)}
              />
            </div>
            <div className="flex flex-col gap-1">
              <label className="text-xs text-muted-foreground">From</label>
              <Input
                type="date"
                className="w-40 focus-visible:ring-0 focus-visible:ring-offset-0"
                value={fromDate}
                onChange={(e) => setFromDate(e.target.value)}
              />
            </div>
            <div className="flex flex-col gap-1">
              <label className="text-xs text-muted-foreground">To</label>
              <Input
                type="date"
                className="w-40 focus-visible:ring-0 focus-visible:ring-offset-0"
                value={toDate}
                onChange={(e) => setToDate(e.target.value)}
              />
            </div>
            {(fromDate || toDate || providerFilter) && (
              <button
                className="text-xs text-muted-foreground underline hover:text-foreground"
                onClick={() => {
                  setFromDate("");
                  setToDate("");
                  setProviderFilter("");
                }}
              >
                Clear filters
              </button>
            )}
          </div>

          {sortedDates.map((dateKey) => (
            <div key={dateKey} className="flex flex-col gap-3">
              <p className="text-xs text-muted-foreground select-none font-medium">
                {moment(dateKey).format("ddd, MMM D, YYYY")}
                <span className="ml-2 text-primary">
                  ({groupedLogs[dateKey].length} requests &bull;{" "}
                  {formatCost(
                    groupedLogs[dateKey].reduce(
                      (sum: number, l: any) => sum + (l.cost_usd || 0),
                      0
                    )
                  )}
                  )
                </span>
              </p>
              <div className="grid grid-cols-1 gap-2">
                {groupedLogs[dateKey].map((log: any) => (
                  <Card
                    key={log.id}
                    className="shadow-none select-none p-4 gap-0 !bg-black/5 dark:!bg-white/5"
                  >
                    <div className="flex items-center justify-between">
                      <div className="flex flex-col gap-1">
                        <div className="flex items-center gap-2">
                          <span className="text-sm font-medium">
                            {log.model}
                          </span>
                          <Badge variant="outline" className="text-xs">
                            {log.provider_key || log.provider}
                          </Badge>
                        </div>
                        <div className="flex items-center gap-4 text-xs text-muted-foreground">
                          <span className="flex items-center gap-1">
                            <Zap className="size-3" />
                            {log.input_tokens?.toLocaleString()} in / {log.output_tokens?.toLocaleString()} out
                          </span>
                          <span className="flex items-center gap-1">
                            <Clock className="size-3" />
                            {log.latency_ms ? `${log.latency_ms}ms` : "N/A"}
                          </span>
                          <span className="flex items-center gap-1">
                            <DollarSign className="size-3" />
                            {formatCost(log.cost_usd || 0)}
                          </span>
                        </div>
                      </div>
                      <div className="text-right">
                        <span className="text-sm font-bold text-primary">
                          {formatCost(log.cost_usd || 0)}
                        </span>
                        <p className="text-xs text-muted-foreground">
                          {moment(log.created_at).format("hh:mm A")}
                        </p>
                      </div>
                    </div>
                  </Card>
                ))}
              </div>
            </div>
          ))}
        </div>
      )}
    </PageLayout>
  );
};

export default CostAnalytics;
