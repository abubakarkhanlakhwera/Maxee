import { CartesianGrid, Line, LineChart, XAxis } from "recharts";
import {
  Card,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
} from "@/components/ui/card";
import {
  ChartConfig,
  ChartContainer,
  ChartTooltip,
  ChartTooltipContent,
} from "@/components/ui/chart";
import {
  RefreshCcw,
  DollarSignIcon,
  ActivityIcon,
  ZapIcon,
  LayersIcon,
} from "lucide-react";
import { Button } from "@/components/ui/button";

const formatNumber = (num: number): string => {
  if (num >= 1_000_000_000) {
    return (num / 1_000_000_000).toFixed(1).replace(/\.0$/, "") + "B";
  }
  if (num >= 1_000_000) {
    return (num / 1_000_000).toFixed(1).replace(/\.0$/, "") + "M";
  }
  if (num >= 1_000) {
    return (num / 1_000).toFixed(1).replace(/\.0$/, "") + "K";
  }
  return num.toString();
};

const formatCost = (cost: number): string => {
  if (cost < 0.01) return `$${cost.toFixed(6)}`;
  if (cost < 1) return `$${cost.toFixed(4)}`;
  return `$${cost.toFixed(2)}`;
};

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

export function CostOverview({
  loading,
  onRefresh,
  summary,
  dailyCosts,
  modelUsage,
}: {
  summary: UsageSummary | null;
  dailyCosts: any[];
  modelUsage: any[];
  loading: boolean;
  onRefresh: () => void;
}) {
  const allTime = summary?.all_time || {
    total_cost_usd: 0,
    total_input_tokens: 0,
    total_output_tokens: 0,
    total_requests: 0,
    avg_latency_ms: 0,
  };
  const today = summary?.today || {
    total_cost_usd: 0,
    total_input_tokens: 0,
    total_output_tokens: 0,
    total_requests: 0,
    avg_latency_ms: 0,
  };
  const thisMonth = summary?.this_month || {
    total_cost_usd: 0,
    total_input_tokens: 0,
    total_output_tokens: 0,
    total_requests: 0,
    avg_latency_ms: 0,
  };

  const chartConfig = {
    cost: {
      label: "Cost ($)",
      color: "var(--chart-1)",
    },
    requests: {
      label: "Requests",
      color: "var(--chart-2)",
    },
  } satisfies ChartConfig;

  const stats = [
    {
      label: "Total Cost",
      value: formatCost(allTime.total_cost_usd),
      sub: `Today: ${formatCost(today.total_cost_usd)}`,
      icon: DollarSignIcon,
    },
    {
      label: "Requests",
      value: formatNumber(allTime.total_requests),
      sub: `Today: ${formatNumber(today.total_requests)}`,
      icon: ActivityIcon,
    },
    {
      label: "Input Tokens",
      value: formatNumber(allTime.total_input_tokens),
      sub: `Month: ${formatNumber(thisMonth.total_input_tokens)}`,
      icon: ZapIcon,
    },
    {
      label: "Output Tokens",
      value: formatNumber(allTime.total_output_tokens),
      sub: `Month: ${formatNumber(thisMonth.total_output_tokens)}`,
      icon: LayersIcon,
    },
  ];

  return (
    <div className="space-y-4">
      {/* Section Header */}
      <div className="flex items-center justify-between">
        <h2 className="text-md font-semibold text-foreground">
          Cost Analytics
        </h2>
        <Button
          disabled={loading}
          variant="ghost"
          size="sm"
          onClick={onRefresh}
          className="cursor-pointer"
        >
          <RefreshCcw
            className={`size-3.5 mr-1.5 ${loading ? "animate-spin" : ""}`}
          />
          Refresh
        </Button>
      </div>

      {/* Stats Grid */}
      <div className="grid grid-cols-2 lg:grid-cols-4 gap-3">
        {stats.map((stat) => (
          <Card
            key={stat.label}
            className="shadow-none border border-border/70 rounded-xl py-3"
          >
            <CardContent className="px-4 py-0">
              <div className="flex items-center justify-between mb-1">
                <span className="text-xs font-medium text-muted-foreground">
                  {stat.label}
                </span>
                <stat.icon className="size-3.5 text-muted-foreground" />
              </div>
              <div className="text-xl font-bold">{stat.value}</div>
              <p className="text-[11px] text-muted-foreground mt-0.5">
                {stat.sub}
              </p>
            </CardContent>
          </Card>
        ))}
      </div>

      {/* Daily Cost Chart */}
      <Card className="py-4 sm:py-0 shadow-none border border-border/70 rounded-xl">
        <CardHeader className="flex flex-row items-center justify-between">
          <div>
            <CardTitle className="text-md">Daily Usage</CardTitle>
            <CardDescription className="text-xs">
              Cost over the last 30 days
            </CardDescription>
          </div>
        </CardHeader>
        <CardContent className="px-2 sm:p-6">
          <ChartContainer
            config={chartConfig}
            className="aspect-auto h-[200px] w-full"
          >
            <LineChart
              accessibilityLayer
              data={dailyCosts}
              margin={{ left: 12, right: 12 }}
            >
              <CartesianGrid vertical={false} />
              <XAxis
                dataKey="date"
                tickLine={false}
                axisLine={false}
                tickMargin={8}
                minTickGap={32}
                tickFormatter={(value) => {
                  const date = new Date(value);
                  return date.toLocaleDateString("en-US", {
                    month: "short",
                    day: "numeric",
                  });
                }}
              />
              <ChartTooltip
                content={
                  <ChartTooltipContent
                    className="w-[180px]"
                    nameKey="cost"
                    labelFormatter={(value) => {
                      return new Date(value).toLocaleDateString("en-US", {
                        month: "short",
                        day: "numeric",
                        year: "numeric",
                      });
                    }}
                  />
                }
              />
              <Line
                dataKey="cost_usd"
                name="Cost ($)"
                type="monotone"
                stroke="var(--color-cost)"
                strokeWidth={2}
                dot={false}
              />
            </LineChart>
          </ChartContainer>
        </CardContent>
      </Card>

      {/* Model Usage Breakdown */}
      {modelUsage.length > 0 && (
        <Card className="shadow-none border border-border/70 rounded-xl">
          <CardHeader className="pb-3">
            <CardTitle className="text-md">Model Usage</CardTitle>
          </CardHeader>
          <CardContent>
            <div className="space-y-2">
              {modelUsage.map((model: any, index: number) => (
                <div
                  key={`${model.model}-${index}`}
                  className="flex items-center justify-between px-3 py-2 rounded-lg bg-muted/30 border border-border/50"
                >
                  <div className="flex flex-col">
                    <span className="text-sm font-medium">{model.model}</span>
                    <span className="text-xs text-muted-foreground">
                      {model.provider} &bull;{" "}
                      {formatNumber(model.requests)} requests
                    </span>
                  </div>
                  <div className="flex flex-col items-end">
                    <span className="text-sm font-bold">
                      {formatCost(model.total_cost_usd)}
                    </span>
                    <span className="text-xs text-muted-foreground">
                      {formatNumber(
                        model.total_input_tokens + model.total_output_tokens
                      )}{" "}
                      tokens
                    </span>
                  </div>
                </div>
              ))}
            </div>
          </CardContent>
        </Card>
      )}
    </div>
  );
}
