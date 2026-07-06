"use client";

import { useMemo } from "react";
import { Area, AreaChart, CartesianGrid, XAxis, YAxis } from "recharts";

import {
  ChartContainer,
  ChartTooltip,
  ChartTooltipContent,
  type ChartConfig,
} from "@/components/ui/chart";
import { usePrefersReducedMotion } from "@/hooks/use-reduced-motion";
import type { RevenuePoint } from "@/lib/dashboard/charts";

const chartConfig = {
  revenue: { label: "Revenue", color: "var(--chart-1)" },
} satisfies ChartConfig;

// YYYY-MM-DD → "Jul 3" в UTC (без TZ-сдвига дня).
function formatDay(day: string): string {
  const [y, m, d] = day.split("-").map(Number);
  return new Date(Date.UTC(y, m - 1, d)).toLocaleDateString("en-US", {
    month: "short",
    day: "numeric",
    timeZone: "UTC",
  });
}

function currencyTick(currency: string | null) {
  const symbol =
    currency === "usd"
      ? "$"
      : currency === "eur"
        ? "€"
        : currency === "gbp"
          ? "£"
          : "";
  return (value: number) =>
    `${symbol}${value >= 1000 ? `${(value / 1000).toFixed(1)}k` : value.toFixed(0)}`;
}

export default function RevenueAreaChart({
  series,
  currency,
}: {
  series: RevenuePoint[];
  currency: string | null;
}) {
  const reduced = usePrefersReducedMotion();
  const tickFormatter = useMemo(() => currencyTick(currency), [currency]);

  return (
    <ChartContainer config={chartConfig} className="aspect-auto h-64 w-full">
      <AreaChart data={series} margin={{ left: 4, right: 8, top: 8 }}>
        <defs>
          <linearGradient id="fill-revenue" x1="0" y1="0" x2="0" y2="1">
            <stop
              offset="5%"
              stopColor="var(--color-revenue)"
              stopOpacity={0.8}
            />
            <stop
              offset="95%"
              stopColor="var(--color-revenue)"
              stopOpacity={0.05}
            />
          </linearGradient>
        </defs>
        <CartesianGrid vertical={false} />
        <XAxis
          dataKey="date"
          tickLine={false}
          axisLine={false}
          tickMargin={8}
          minTickGap={32}
          tickFormatter={formatDay}
        />
        <YAxis
          tickLine={false}
          axisLine={false}
          width={44}
          tickMargin={4}
          tickFormatter={tickFormatter}
        />
        <ChartTooltip
          cursor={false}
          content={
            <ChartTooltipContent
              labelFormatter={(v) => formatDay(String(v))}
              indicator="dot"
            />
          }
        />
        <Area
          dataKey="revenue"
          type="natural"
          fill="url(#fill-revenue)"
          stroke="var(--color-revenue)"
          strokeWidth={2}
          isAnimationActive={!reduced}
          animationDuration={reduced ? 0 : 450}
          animationEasing="ease-out"
        />
      </AreaChart>
    </ChartContainer>
  );
}
