import { useCallback, useEffect, useState } from "react";
import { fetchUsageSummary, fetchDailyCosts, fetchModelUsage } from "@/lib/api";
import { Usage } from "./components";
import { PageLayout } from "@/layouts";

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

  return (
    <PageLayout
      title="Dashboard"
      description="Monitor your AI usage, costs, and performance metrics."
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
