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
import { RefreshCcw, DollarSignIcon, ZapIcon, ActivityIcon, LayersIcon } from "lucide-react";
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

interface UsageSummary {
  today: { total_cost: number; total_input_tokens: number; total_output_tokens: number; request_count: number };
  this_week: { total_cost: number; total_input_tokens: number; total_output_tokens: number; request_count: number };
  this_month: { total_cost: number; total_input_tokens: number; total_output_tokens: number; request_count: number };
  all_time: { total_cost: number; total_input_tokens: number; total_output_tokens: number; request_count: number };
}

export function Usage({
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
  const allTime = summary?.all_time || { total_cost: 0, total_input_tokens: 0, total_output_tokens: 0, request_count: 0 };
  const today = summary?.today || { total_cost: 0, total_input_tokens: 0, total_output_tokens: 0, request_count: 0 };
  const thisMonth = summary?.this_month || { total_cost: 0, total_input_tokens: 0, total_output_tokens: 0, request_count: 0 };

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

  return (
    <div className="space-y-6">
      {/* Summary Cards */}
      <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-4 gap-4">
        <Card className="shadow-none border border-border/70 rounded-xl">
          <CardHeader className="flex flex-row items-center justify-between pb-2">
            <CardTitle className="text-sm font-medium text-muted-foreground">Total Cost</CardTitle>
            <DollarSignIcon className="size-4 text-muted-foreground" />
          </CardHeader>
          <CardContent>
            <div className="text-2xl font-bold">{formatCost(allTime.total_cost)}</div>
            <p className="text-xs text-muted-foreground">
              Today: {formatCost(today.total_cost)}
            </p>
          </CardContent>
        </Card>

        <Card className="shadow-none border border-border/70 rounded-xl">
          <CardHeader className="flex flex-row items-center justify-between pb-2">
            <CardTitle className="text-sm font-medium text-muted-foreground">Total Requests</CardTitle>
            <ActivityIcon className="size-4 text-muted-foreground" />
          </CardHeader>
          <CardContent>
            <div className="text-2xl font-bold">{formatNumber(allTime.request_count)}</div>
            <p className="text-xs text-muted-foreground">
              Today: {formatNumber(today.request_count)}
            </p>
          </CardContent>
        </Card>

        <Card className="shadow-none border border-border/70 rounded-xl">
          <CardHeader className="flex flex-row items-center justify-between pb-2">
            <CardTitle className="text-sm font-medium text-muted-foreground">Input Tokens</CardTitle>
            <ZapIcon className="size-4 text-muted-foreground" />
          </CardHeader>
          <CardContent>
            <div className="text-2xl font-bold">{formatNumber(allTime.total_input_tokens)}</div>
            <p className="text-xs text-muted-foreground">
              This month: {formatNumber(thisMonth.total_input_tokens)}
            </p>
          </CardContent>
        </Card>

        <Card className="shadow-none border border-border/70 rounded-xl">
          <CardHeader className="flex flex-row items-center justify-between pb-2">
            <CardTitle className="text-sm font-medium text-muted-foreground">Output Tokens</CardTitle>
            <LayersIcon className="size-4 text-muted-foreground" />
          </CardHeader>
          <CardContent>
            <div className="text-2xl font-bold">{formatNumber(allTime.total_output_tokens)}</div>
            <p className="text-xs text-muted-foreground">
              This month: {formatNumber(thisMonth.total_output_tokens)}
            </p>
          </CardContent>
        </Card>
      </div>

      {/* Daily Cost Chart */}
      <Card className="py-4 sm:py-0 shadow-none border border-border/70 rounded-xl">
        <CardHeader className="flex flex-row items-center justify-between">
          <div>
            <CardTitle className="text-md lg:text-lg">Daily Usage</CardTitle>
            <CardDescription className="text-xs lg:text-sm">
              Cost and request volume over the last 30 days
            </CardDescription>
          </div>
          <Button
            disabled={loading}
            variant="ghost"
            size="icon"
            onClick={onRefresh}
          >
            <RefreshCcw className={`size-4 ${loading ? "animate-spin" : ""}`} />
          </Button>
        </CardHeader>
        <CardContent className="px-2 sm:p-6">
          <ChartContainer
            config={chartConfig}
            className="aspect-auto h-[250px] w-full"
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
                dataKey="total_cost"
                name="Cost ($)"
                type="monotone"
                stroke={`var(--color-cost)`}
                strokeWidth={2}
                dot={false}
              />
            </LineChart>
          </ChartContainer>
        </CardContent>
      </Card>

      {/* Model Usage Breakdown */}
      {modelUsage.length > 0 && (
        <Card className="py-4 sm:py-0 shadow-none border border-border/70 rounded-xl">
          <CardHeader>
            <CardTitle className="text-md lg:text-lg">Model Usage Breakdown</CardTitle>
            <CardDescription className="text-xs lg:text-sm">
              Cost distribution across different AI models
            </CardDescription>
          </CardHeader>
          <CardContent>
            <div className="space-y-3">
              {modelUsage.map((model: any, index: number) => (
                <div
                  key={`${model.model}-${index}`}
                  className="flex items-center justify-between p-3 rounded-lg bg-muted/30 border border-border/50"
                >
                  <div className="flex flex-col">
                    <span className="text-sm font-medium">{model.model}</span>
                    <span className="text-xs text-muted-foreground">
                      {model.provider} &bull; {formatNumber(model.request_count)} requests
                    </span>
                  </div>
                  <div className="flex flex-col items-end">
                    <span className="text-sm font-bold">{formatCost(model.total_cost)}</span>
                    <span className="text-xs text-muted-foreground">
                      {formatNumber(model.total_input_tokens + model.total_output_tokens)} tokens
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
