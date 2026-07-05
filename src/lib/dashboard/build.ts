import type { Metric } from "@/lib/sync/types";
import { computeKpi, type Kpi, type SnapshotRow } from "@/lib/dashboard/kpi";
import {
  revenueByDay,
  revenueByProvider,
  type ProviderSlice,
  type RevenuePoint,
} from "@/lib/dashboard/charts";
import { enumerateDays, type Period } from "@/lib/dashboard/period";

// Чистая свёртка снапшотов в модель дашборда — БЕЗ БД и server-only, чтобы
// тестировать/мерить на фикстурах. IO (Drizzle) живёт в queries.ts.

// KPI-карточки дашборда (PLAN): MRR, Revenue, Stars, Downloads.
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

// Строки за [prevFrom; to] режем на текущий/предыдущий период по строке даты
// (YYYY-MM-DD сравнивается лексикографически = хронологически).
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
