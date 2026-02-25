import { useCallback, useEffect, useState } from "react";
import { fetchUsageSummary, fetchDailyCosts, fetchModelUsage } from "@/lib/api";
import { SessionHistory, CostOverview } from "./components";
import { ScrollArea } from "@/components/ui";
import { Button, OverlayPanel } from "@/components";
import { cn } from "@/lib/utils";
import { ProfileAvatar } from "@/components/ProfileAvatar";
import { useSession } from "@/contexts/session.context";
import { PlayIcon, Loader2, SparklesIcon } from "lucide-react";

interface PeriodSummary {
  total_requests: number;
  total_input_tokens: number;
  total_output_tokens: number;
  total_cost_usd: number;
  avg_latency_ms: number;
}

export interface UsageSummary {
  today: PeriodSummary;
  this_week: PeriodSummary;
  this_month: PeriodSummary;
  all_time: PeriodSummary;
}

const formatElapsed = (ms: number): string => {
  const totalSeconds = Math.floor(ms / 1000);
  const hours = Math.floor(totalSeconds / 3600);
  const minutes = Math.floor((totalSeconds % 3600) / 60);
  const seconds = totalSeconds % 60;

  if (hours > 0) {
    return `${hours}h ${minutes}m ${seconds}s`;
  }
  if (minutes > 0) {
    return `${minutes}m ${seconds}s`;
  }
  return `${seconds}s`;
};

const Dashboard = () => {
  const [summary, setSummary] = useState<UsageSummary | null>(null);
  const [dailyCosts, setDailyCosts] = useState<any[]>([]);
  const [modelUsage, setModelUsage] = useState<any[]>([]);
  const [loading, setLoading] = useState(false);
  const [overlayStarting, setOverlayStarting] = useState(false);
  const [showOverlay, setShowOverlay] = useState(false);
  const [overlayError, setOverlayError] = useState<string | null>(null);

  const { status, startSession, endSession, elapsed, sessions } = useSession();

  const fetchData = useCallback(async () => {
    setLoading(true);
    try {
      const [summaryData, dailyData, modelData] = await Promise.all([
        fetchUsageSummary(),
        fetchDailyCosts(30),
        fetchModelUsage(),
      ]);
      setSummary(summaryData as UsageSummary);
      setDailyCosts((dailyData as any)?.daily || []);
      setModelUsage((modelData as any)?.models || []);
    } catch (error) {
      console.error("Failed to fetch dashboard data:", error);
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    fetchData();
  }, [fetchData]);

  const handleSessionToggle = async () => {
    if (status === "in-progress") {
      // Stop session + close overlay
      endSession();
      setShowOverlay(false);
      setOverlayError(null);
      try {
        const { invoke } = await import("@tauri-apps/api/core");
        await invoke("close_overlay");
      } catch {
        // Not in Tauri — overlay panel already hidden via setShowOverlay(false)
      }
      return;
    }
    // Start session + open overlay window (Rust hides dashboard automatically)
    setOverlayStarting(true);
    setOverlayError(null);
    startSession();

    // Check if we're running inside Tauri before trying invoke
    // eslint-disable-next-line @typescript-eslint/no-explicit-any
    const isInTauri = !!(window as any).__TAURI_INTERNALS__;

    if (isInTauri) {
      try {
        const { invoke } = await import("@tauri-apps/api/core");
        await invoke("open_overlay");
      } catch (error) {
        endSession();
        const message = error instanceof Error ? error.message : String(error);
        setOverlayError(message || "Failed to open session window.");
        console.error("open_overlay failed:", error);
      }
    } else {
      // Browser fallback — show inline overlay panel
      setShowOverlay(true);
    }
    setOverlayStarting(false);
  };

  return (
    <div className="flex flex-1 flex-col h-full relative">
      {/* Dashboard Header */}
      <header className="flex items-center justify-between px-6 pt-8 pb-4">
        <div className="flex items-center gap-3">
          <div className="flex size-8 items-center justify-center rounded-lg bg-primary">
            <SparklesIcon className="size-5 text-primary-foreground" />
          </div>
          <div>
            <h1 className="text-lg font-semibold text-foreground">My IMAx</h1>
            <p className="text-xs text-muted-foreground">AI Interview Assistant</p>
          </div>
        </div>

        <div className="flex items-center gap-3">
          {/* Session Button */}
          <Button
            onClick={handleSessionToggle}
            disabled={overlayStarting}
            variant={status === "in-progress" ? "destructive" : "outline"}
            className={cn(
              "cursor-pointer gap-2 min-w-[180px] justify-center",
              status !== "in-progress" &&
                "bg-foreground text-background hover:bg-foreground/90 hover:text-background border-foreground"
            )}
            size="lg"
          >
            {overlayStarting ? (
              <Loader2 className="size-4 animate-spin" />
            ) : status === "in-progress" ? (
              <>
                <span className="relative flex size-2">
                  <span className="absolute inline-flex h-full w-full animate-ping rounded-full bg-white opacity-75" />
                  <span className="relative inline-flex size-2 rounded-full bg-white" />
                </span>
                <span>Session in progress</span>
                <span className="text-xs opacity-80 ml-1">
                  {formatElapsed(elapsed)}
                </span>
              </>
            ) : (
              <>
                <PlayIcon className="size-4" />
                Start IMAx
              </>
            )}
          </Button>

          {/* Profile Avatar */}
          <ProfileAvatar size="md" />
        </div>
      </header>

      {overlayError && (
        <div className="px-6 pb-2 text-sm text-destructive">{overlayError}</div>
      )}

      {/* Divider */}
      <div className="border-b border-border mx-6" />

      {/* Content */}
      <ScrollArea className="flex-1">
        <div className="px-6 py-6 space-y-8">
          {/* Cost Analytics Overview */}
          <CostOverview
            loading={loading}
            onRefresh={fetchData}
            summary={summary}
            dailyCosts={dailyCosts}
            modelUsage={modelUsage}
          />

          {/* Session History */}
          <SessionHistory sessions={sessions} />
        </div>
      </ScrollArea>

      {/* Browser-mode overlay panel (fallback when Tauri is not available) */}
      {showOverlay && (
        <OverlayPanel
          onClose={() => {
            setShowOverlay(false);
            if (status === "in-progress") {
              endSession();
            }
          }}
        />
      )}
    </div>
  );
};

export default Dashboard;
