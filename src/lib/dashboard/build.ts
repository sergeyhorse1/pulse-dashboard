import type { Metric } from "@/types/snapshot";
import { computeKpi, type Kpi, type SnapshotRow } from "@/lib/dashboard/kpi";
import {
  revenueByDay,
  revenueByProvider,
  type ProviderSlice,
  type RevenuePoint,
} from "@/lib/dashboard/charts";
import { enumerateDays, type Period } from "@/lib/dashboard/period";

export const KPI_METRICS = [
  "mrr",
  "revenue",
  "stars",
  "downloads",
] as const satisfies readonly Metric[];

export type DashboardData = {
  period: Period;
  kpis: Kpi[];
  revenueSeries: { currency: string | null; series: RevenuePoint[] };
  providerBreakdown: { currency: string | null; slices: ProviderSlice[] };
};

// Даты сравниваем строками: у YYYY-MM-DD лексикографический порядок совпадает с хронологическим.
export function buildDashboard(
  rows: readonly SnapshotRow[],
  period: Period,
): DashboardData {
  const current: SnapshotRow[] = [];
  const previous: SnapshotRow[] = [];
  for (const row of rows) {
    if (row.date >= period.from && row.date <= period.to) current.push(row);
    else if (row.date >= period.prevFrom && row.date <= period.prevTo)
      previous.push(row);
  }

  return {
    period,
    kpis: KPI_METRICS.map((metric) => computeKpi(metric, current, previous)),
    revenueSeries: revenueByDay(current, enumerateDays(period.from, period.to)),
    providerBreakdown: revenueByProvider(current),
  };
}
