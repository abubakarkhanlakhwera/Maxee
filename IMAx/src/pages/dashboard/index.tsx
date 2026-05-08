import { useCallback, useEffect, useRef, useState } from "react";
import { fetchUsageSummary, fetchDailyCosts, fetchModelUsage } from "@/lib/api";
import { SessionHistory, CostOverview } from "./components";
import { BrandLogo, Button, OverlayPanel } from "@/components";
import { cn } from "@/lib/utils";
import { ProfileAvatar } from "@/components/ProfileAvatar";
import { useSession } from "@/contexts/session.context";
import { SYNC_HEARTBEAT_EVENT, SYNC_HEARTBEAT_KEY } from "@/lib/storage/sync-heartbeat";
import {
  PlayIcon,
  Loader2,
  PauseIcon,
  KeyRound,
  BrainCircuit,
  CheckCircle2,
  Cloud,
  Mic2,
  SparklesIcon,
} from "lucide-react";
import { useApiKeys, useModes, usePromoAccess } from "@/hooks";
import { useApp } from "@/contexts/app.context";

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
  const lastRefreshAtRef = useRef(0);

  const { status, startSession, endSession, pauseSession, resumeSession, renameSession, elapsed, sessions, currentSession } = useSession();
  const { selectedAIProvider, selectedSttProvider, backendConnected } = useApp();
  const { activeMode } = useModes();
  const { hasApiKey } = useApiKeys();
  const {
    hasAccess: hasAnalyticsAccess,
    loading: analyticsAccessLoading,
  } = usePromoAccess();

  const fetchData = useCallback(async () => {
    if (!hasAnalyticsAccess) {
      setSummary(null);
      setDailyCosts([]);
      setModelUsage([]);
      setLoading(false);
      return;
    }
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
  }, [hasAnalyticsAccess]);

  useEffect(() => {
    if (!analyticsAccessLoading) {
      fetchData();
    }
  }, [analyticsAccessLoading, fetchData]);

  const refreshDashboardData = useCallback(() => {
    const now = Date.now();
    if (now - lastRefreshAtRef.current < 1500) return;
    lastRefreshAtRef.current = now;
    void fetchData();
  }, [fetchData]);

  useEffect(() => {
    const onStorage = (event: StorageEvent) => {
      if (event.key === SYNC_HEARTBEAT_KEY && event.newValue !== event.oldValue) {
        refreshDashboardData();
      }
    };

    const onHeartbeat = () => {
      refreshDashboardData();
    };

    window.addEventListener("storage", onStorage);
    window.addEventListener(SYNC_HEARTBEAT_EVENT, onHeartbeat as EventListener);

    return () => {
      window.removeEventListener("storage", onStorage);
      window.removeEventListener(SYNC_HEARTBEAT_EVENT, onHeartbeat as EventListener);
    };
  }, [refreshDashboardData]);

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

    if (status === "paused" && currentSession) {
      // Resume the paused session — reopen overlay with same conversation
      setOverlayStarting(true);
      setOverlayError(null);
      resumeSession(currentSession.id);
      const isInTauri = !!(window as any).__TAURI_INTERNALS__;
      if (isInTauri) {
        try {
          const { invoke } = await import("@tauri-apps/api/core");
          await invoke("open_overlay");
        } catch (error) {
          pauseSession();
          const message = error instanceof Error ? error.message : String(error);
          setOverlayError(message || "Failed to open session window.");
        }
      } else {
        setShowOverlay(true);
      }
      setOverlayStarting(false);
      return;
    }

    // Start new session + open overlay window (Rust hides dashboard automatically)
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

  /** Resume a specific session from history */
  const handleResumeSession = async (sessionId: string) => {
    setOverlayStarting(true);
    setOverlayError(null);
    const session = resumeSession(sessionId);
    if (!session) {
      setOverlayStarting(false);
      return;
    }

    const isInTauri = !!(window as any).__TAURI_INTERNALS__;
    if (isInTauri) {
      try {
        const { invoke } = await import("@tauri-apps/api/core");
        await invoke("open_overlay");
      } catch (error) {
        pauseSession();
        const message = error instanceof Error ? error.message : String(error);
        setOverlayError(message || "Failed to open session window.");
      }
    } else {
      setShowOverlay(true);
    }
    setOverlayStarting(false);
  };

  /** Open any session (paused or idle) in overlay with its conversation */
  const handleOpenSession = async (session: import("@/contexts/session.context").Session) => {
    // Don't open if another session is running
    if (status === "in-progress") return;

    setOverlayStarting(true);
    setOverlayError(null);

    // Resume the session (works for both paused and idle — keeps conversationId intact)
    const resumed = resumeSession(session.id);
    if (!resumed) {
      setOverlayStarting(false);
      return;
    }

    const isInTauri = !!(window as any).__TAURI_INTERNALS__;
    if (isInTauri) {
      try {
        const { invoke } = await import("@tauri-apps/api/core");
        await invoke("open_overlay");
      } catch (error) {
        pauseSession();
        const message = error instanceof Error ? error.message : String(error);
        setOverlayError(message || "Failed to open session window.");
      }
    } else {
      setShowOverlay(true);
    }
    setOverlayStarting(false);
  };

  return (
    <div className="flex flex-1 flex-col h-full relative">
      {/* Dashboard Header */}
      <header className="flex flex-wrap items-center justify-between gap-3 px-4 sm:px-6 pt-8 pb-4">
        <div className="flex items-center gap-3">
          <div className="flex size-8 items-center justify-center rounded-lg bg-[#8fc6f2]/10 border border-[#8fc6f2]/20 shadow-sm p-0.5">
            <BrandLogo className="size-full" />
          </div>
          <div>
            <h1 className="text-lg font-semibold text-foreground">
              {(() => {
                const hour = new Date().getHours();
                const greeting = hour < 12 ? "Good morning" : hour < 17 ? "Good afternoon" : "Good evening";
                return greeting;
              })()}
            </h1>
            <p className="text-xs text-muted-foreground">Meeting Intelligence — maxee</p>
          </div>
        </div>

        <div className="flex items-center gap-3">
          {/* Session Button */}
          <Button
            onClick={handleSessionToggle}
            disabled={overlayStarting}
            variant={status === "in-progress" ? "destructive" : "outline"}
            className={cn(
              "cursor-pointer gap-2 min-w-45 justify-center",
              status === "paused" &&
                "bg-amber-600 text-white hover:bg-amber-700 border-amber-600",
              status === "idle" &&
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
            ) : status === "paused" ? (
              <>
                <PauseIcon className="size-4" />
                <span>Resume Session</span>
              </>
            ) : (
              <>
                <PlayIcon className="size-4" />
                Start maxee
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
      <div className="border-b border-border mx-4 sm:mx-6" />

      {/* Content — scrollable */}
      <div className="flex-1 overflow-y-auto">
        <div className="px-4 sm:px-6 py-6 flex flex-col gap-6">
          <div className="grid gap-3 md:grid-cols-4">
            {[
              {
                icon: BrainCircuit,
                label: "AI provider",
                value: selectedAIProvider.provider || "Not selected",
                ok:
                  selectedAIProvider.provider === "ollama" ||
                  (selectedAIProvider.provider
                    ? hasApiKey(selectedAIProvider.provider)
                    : false),
              },
              {
                icon: Mic2,
                label: "Speech",
                value: selectedSttProvider.provider || "Not selected",
                ok: Boolean(selectedSttProvider.provider),
              },
              {
                icon: SparklesIcon,
                label: "Mode",
                value: activeMode?.name || "General",
                ok: true,
              },
              {
                icon: Cloud,
                label: "Cloud backend",
                value: backendConnected ? "Connected" : "Connecting",
                ok: backendConnected,
              },
            ].map((item) => (
              <div
                key={item.label}
                className="rounded-xl border border-border bg-muted/20 p-3"
              >
                <div className="mb-3 flex items-center justify-between">
                  <item.icon className="size-4 text-primary" />
                  <CheckCircle2
                    className={cn(
                      "size-4",
                      item.ok ? "text-emerald-500" : "text-muted-foreground/40"
                    )}
                  />
                </div>
                <div className="text-xs text-muted-foreground">{item.label}</div>
                <div className="mt-1 truncate text-sm font-semibold">
                  {item.value}
                </div>
              </div>
            ))}
          </div>

          {/* Cost Analytics Overview */}
          {analyticsAccessLoading ? (
            <div className="flex items-center gap-2 rounded-xl border border-border/70 px-4 py-6 text-sm text-muted-foreground">
              <Loader2 className="size-4 animate-spin" />
              Checking analytics access...
            </div>
          ) : hasAnalyticsAccess ? (
            <CostOverview
              loading={loading}
              onRefresh={fetchData}
              summary={summary}
              dailyCosts={dailyCosts}
              modelUsage={modelUsage}
            />
          ) : (
            <div className="rounded-xl border border-amber-500/25 bg-amber-500/10 px-4 py-5">
              <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
                <div className="flex items-start gap-3">
                  <KeyRound className="mt-0.5 size-4 text-amber-500" />
                  <div>
                    <h2 className="text-sm font-semibold text-foreground">
                      Analytics access required
                    </h2>
                    <p className="mt-1 text-xs text-muted-foreground">
                      Redeem a user-bound code to unlock cost dashboards and traces.
                    </p>
                  </div>
                </div>
                <Button variant="outline" onClick={() => { window.location.href = "/settings"; }}>
                  Open Settings
                </Button>
              </div>
            </div>
          )}

          {/* Session History */}
          <div className="min-h-90">
            <SessionHistory
              sessions={sessions}
              onResume={handleResumeSession}
              onRename={renameSession}
              onOpen={handleOpenSession}
              hasActiveSession={status === "in-progress"}
              onViewChat={(conversationId) => {
                window.location.href = `/chats/view/${conversationId}`;
              }}
            />
          </div>
        </div>
      </div>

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
