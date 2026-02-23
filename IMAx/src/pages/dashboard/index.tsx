import { useCallback, useEffect, useState } from "react";
import { fetchUsageSummary, fetchDailyCosts, fetchModelUsage } from "@/lib/api";
import { Usage } from "./components";
import { PageLayout } from "@/layouts";
import { Button } from "@/components";
import { PlayIcon, Loader2 } from "lucide-react";

interface PeriodSummary {
  total_requests: number;
  total_input_tokens: number;
  total_output_tokens: number;
  total_cost_usd: number;
  avg_latency_ms: number;
}

interface UsageSummary {
  today: PeriodSummary;
  this_week: PeriodSummary;
  this_month: PeriodSummary;
  all_time: PeriodSummary;
}

const Dashboard = () => {
  const [summary, setSummary] = useState<UsageSummary | null>(null);
  const [dailyCosts, setDailyCosts] = useState<any[]>([]);
  const [modelUsage, setModelUsage] = useState<any[]>([]);
  const [loading, setLoading] = useState(false);
  const [sessionStarting, setSessionStarting] = useState(false);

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

  const startSession = async () => {
    setSessionStarting(true);
    try {
      const { invoke } = await import("@tauri-apps/api/core");
      await invoke("open_session");
    } catch (error) {
      // Fallback for browser dev mode: navigate to /session
      console.error("Failed to open session window:", error);
      window.open("/session", "_blank", "width=620,height=520,toolbar=no,menubar=no");
    } finally {
      setSessionStarting(false);
    }
  };

  return (
    <PageLayout
      title="Dashboard"
      description="Monitor your AI usage, costs, and performance metrics."
      rightSlot={
        <Button
          onClick={startSession}
          disabled={sessionStarting}
          className="cursor-pointer gap-2"
          size="lg"
        >
          {sessionStarting ? (
            <Loader2 className="h-4 w-4 animate-spin" />
          ) : (
            <PlayIcon className="h-4 w-4" />
          )}
          Start Session
        </Button>
      }
    >
      <Usage
        loading={loading}
        onRefresh={fetchData}
        summary={summary}
        dailyCosts={dailyCosts}
        modelUsage={modelUsage}
      />
    </PageLayout>
  );
};

export default Dashboard;
