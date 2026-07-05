import "server-only";

import { and, eq, gte, inArray, lte } from "drizzle-orm";

import { db } from "@/lib/db";
import { metricSnapshots } from "@/db/schema";
import type { Provider } from "@/lib/sync/types";
import { buildDashboard, type DashboardData } from "@/lib/dashboard/build";
import { resolvePeriod } from "@/lib/dashboard/period";

export type { DashboardData } from "@/lib/dashboard/build";

// Server-only: тянем снапшоты пользователя за оба окна одним индексным
// range-scan (idx_snapshot_lookup покрывает userId+provider+metric+date),
// затем сворачиваем чистой buildDashboard.
export async function getDashboardData(input: {
  userId: string;
  params: { from?: string; to?: string; providers: readonly Provider[] };
  now: Date;
}): Promise<DashboardData> {
  const period = resolvePeriod(input.params, input.now);

  const conditions = [
    eq(metricSnapshots.userId, input.userId),
    gte(metricSnapshots.date, period.prevFrom),
    lte(metricSnapshots.date, period.to),
  ];
  if (input.params.providers.length > 0) {
    conditions.push(
      inArray(metricSnapshots.provider, [...input.params.providers]),
    );
  }

  const rows = await db
    .select({
      provider: metricSnapshots.provider,
      metric: metricSnapshots.metric,
      date: metricSnapshots.date,
      value: metricSnapshots.value,
      currency: metricSnapshots.currency,
    })
    .from(metricSnapshots)
    .where(and(...conditions));

  return buildDashboard(rows, period);
}
