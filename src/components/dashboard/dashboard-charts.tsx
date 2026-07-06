"use client";

import dynamic from "next/dynamic";
import { ChartAreaIcon, ChartPieIcon } from "lucide-react";

import {
  Card,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
} from "@/components/ui/card";
import { EmptyState } from "@/components/ui/empty-state";
import { Skeleton } from "@/components/ui/skeleton";
import { useDeferredMount } from "@/hooks/use-deferred-mount";
import type { ProviderSlice, RevenuePoint } from "@/lib/dashboard/charts";

// Recharts тяжёл (Lighthouse-бюджет): грузим чарты ленивым чанком, БЕЗ SSR,
// чтобы не гидрировать весь дашборд. До монтирования — skeleton (нет layout
// shift). ssr:false допустим только в client-компоненте (Next 16).
const chartFallback = <Skeleton className="h-64 w-full" />;

const RevenueAreaChart = dynamic(() => import("./revenue-area-chart"), {
  ssr: false,
  loading: () => chartFallback,
});

const ProviderDonutChart = dynamic(() => import("./provider-donut-chart"), {
  ssr: false,
  loading: () => chartFallback,
});

function EmptyChart({
  icon,
  title,
  description,
}: {
  icon: React.ComponentType<{ className?: string }>;
  title: string;
  description: string;
}) {
  return (
    <EmptyState
      icon={icon}
      title={title}
      description={description}
      className="h-64 py-0"
    />
  );
}

export function DashboardCharts({
  revenueSeries,
  providerBreakdown,
}: {
  revenueSeries: { currency: string | null; series: RevenuePoint[] };
  providerBreakdown: { currency: string | null; slices: ProviderSlice[] };
}) {
  const hasRevenue = revenueSeries.series.some((p) => p.revenue > 0);
  const hasBreakdown = providerBreakdown.slices.length > 0;
  // recharts монтируется после первого paint (idle) — вне критпути LCP.
  const chartsReady = useDeferredMount();

  return (
    <div className="grid grid-cols-1 gap-4 lg:grid-cols-3">
      <Card className="lg:col-span-2">
        <CardHeader>
          <CardTitle>Revenue over time</CardTitle>
          <CardDescription>
            Daily revenue for the selected period
          </CardDescription>
        </CardHeader>
        <CardContent>
          {!chartsReady ? (
            <Skeleton className="h-64 w-full" />
          ) : hasRevenue ? (
            <RevenueAreaChart
              series={revenueSeries.series}
              currency={revenueSeries.currency}
            />
          ) : (
            <EmptyChart
              icon={ChartAreaIcon}
              title="No revenue in this period"
              description="Once a sync lands revenue for these days, the trend shows up here."
            />
          )}
        </CardContent>
      </Card>

      <Card>
        <CardHeader>
          <CardTitle>Revenue by provider</CardTitle>
          <CardDescription>Share of revenue per source</CardDescription>
        </CardHeader>
        <CardContent>
          {!chartsReady ? (
            <Skeleton className="h-64 w-full" />
          ) : hasBreakdown ? (
            <ProviderDonutChart slices={providerBreakdown.slices} />
          ) : (
            <EmptyChart
              icon={ChartPieIcon}
              title="No revenue to break down"
              description="Provider split appears when revenue lands for the period."
            />
          )}
        </CardContent>
      </Card>
    </div>
  );
}
