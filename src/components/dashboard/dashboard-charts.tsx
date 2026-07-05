"use client";

import dynamic from "next/dynamic";

import {
  Card,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
} from "@/components/ui/card";
import { Skeleton } from "@/components/ui/skeleton";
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

function EmptyChart({ message }: { message: string }) {
  return (
    <div className="text-muted-foreground flex h-64 items-center justify-center text-sm">
      {message}
    </div>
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
          {hasRevenue ? (
            <RevenueAreaChart
              series={revenueSeries.series}
              currency={revenueSeries.currency}
            />
          ) : (
            <EmptyChart message="No revenue in this period" />
          )}
        </CardContent>
      </Card>

      <Card>
        <CardHeader>
          <CardTitle>Revenue by provider</CardTitle>
          <CardDescription>Share of revenue per source</CardDescription>
        </CardHeader>
        <CardContent>
          {hasBreakdown ? (
            <ProviderDonutChart slices={providerBreakdown.slices} />
          ) : (
            <EmptyChart message="No revenue to break down" />
          )}
        </CardContent>
      </Card>
    </div>
  );
}
