"use client";

import {
  Card,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle
} from "@/components/ui/card";
import {
  type ChartConfig,
  ChartContainer,
  ChartLegend,
  ChartLegendContent,
  ChartTooltip,
  ChartTooltipContent
} from "@/components/ui/chart";
import { motion } from "framer-motion";
import { LabelList, Pie, PieChart } from "recharts";

interface UsageByType {
  type: "summary" | "ask" | "agent" | "scrape";
  taskCount: number;
  totalTokens: number;
  avgTokens: number;
}

interface UsageTypeChartProps {
  data: UsageByType[];
}

const typeLabels: Record<"summary" | "ask" | "agent" | "scrape", string> = {
  summary: "Summary",
  ask: "Ask",
  agent: "Agent",
  scrape: "Scrape"
};

export function UsageTypeChart({ data }: UsageTypeChartProps) {
  // Calculate totals
  const totalTasks = data.reduce((sum, item) => sum + item.taskCount, 0);
  const totalTokens = data.reduce((sum, item) => sum + item.totalTokens, 0);

  // Prepare chart data for pie chart (using task count)
  // Add fill property for each data item
  const chartData = data.map((item) => ({
    name: typeLabels[item.type],
    type: item.type,
    value: item.taskCount,
    tasks: item.taskCount,
    tokens: item.totalTokens,
    avgTokens: item.avgTokens,
    fill: `var(--color-${item.type})`
  }));

  // Chart configuration for shadcn chart
  // Each type maps to a chart color variable
  const chartConfig = {
    summary: {
      label: typeLabels.summary,
      color: "var(--chart-1)"
    },
    ask: {
      label: typeLabels.ask,
      color: "var(--chart-2)"
    },
    agent: {
      label: typeLabels.agent,
      color: "var(--chart-3)"
    },
    scrape: {
      label: typeLabels.scrape,
      color: "var(--chart-4)"
    }
  } satisfies ChartConfig;

  return (
    <motion.div
      initial={{ opacity: 0, y: 20 }}
      animate={{ opacity: 1, y: 0 }}
      transition={{ duration: 0.4, delay: 0.4 }}
    >
      <Card>
        <CardHeader>
          <CardTitle>Usage by Type</CardTitle>
          <CardDescription>
            {totalTasks > 0
              ? `${totalTasks} total tasks • ${totalTokens.toLocaleString()} total tokens`
              : "No usage data yet. Start using Onpiste to see your statistics here!"}
          </CardDescription>
        </CardHeader>
        <CardContent>
          {totalTasks > 0 ? (
            <ChartContainer
              config={chartConfig}
              className="mx-auto aspect-square max-h-[280px] [&_.recharts-text]:fill-foreground"
            >
              <PieChart>
                <ChartTooltip
                  content={
                    <ChartTooltipContent
                      hideLabel
                      formatter={(value: any, name: any, item: any) => {
                        const data = item.payload;
                        return [
                          <div key="tooltip" className="space-y-2">
                            <div className="font-medium">{data.name}</div>
                            <div className="text-sm text-muted-foreground">
                              Tasks:{" "}
                              <span className="font-medium text-foreground">
                                {data.tasks}
                              </span>
                            </div>
                            <div className="text-sm text-muted-foreground">
                              Tokens:{" "}
                              <span className="font-medium text-foreground">
                                {data.tokens.toLocaleString()}
                              </span>
                            </div>
                          </div>,
                          null
                        ];
                      }}
                    />
                  }
                />
                <Pie
                  data={chartData}
                  dataKey="value"
                  nameKey="name"
                  cx="50%"
                  cy="50%"
                  outerRadius={85}
                >
                  <LabelList
                    dataKey="name"
                    className="fill-foreground"
                    stroke="none"
                    fontSize={12}
                    formatter={(value: string) => {
                      const item = chartData.find((d) => d.name === value);
                      const percent = item
                        ? ((item.value / totalTasks) * 100).toFixed(0)
                        : "0";
                      return `${value}: ${percent}%`;
                    }}
                  />
                </Pie>
                <ChartLegend content={<ChartLegendContent />} />
              </PieChart>
            </ChartContainer>
          ) : (
            <div className="flex h-[280px] items-center justify-center text-muted-foreground">
              <div className="space-y-2 text-center">
                <p className="text-lg">📊</p>
                <p>Your usage statistics will appear here</p>
              </div>
            </div>
          )}
        </CardContent>
      </Card>
    </motion.div>
  );
}
