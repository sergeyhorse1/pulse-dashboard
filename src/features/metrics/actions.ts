"use server";

import { and, asc, count, desc, eq, gte, ilike, inArray, lte, or, sql } from "drizzle-orm";

import { metricSnapshots, syncRuns } from "@/db/schema";
import { auth } from "@/lib/auth";
import { db } from "@/lib/db";
import type { Metric } from "@/lib/metrics";
import type { Provider } from "@/lib/providers";
import { parseMetricsParams, type MetricsParams } from "@/lib/search-params";

export type MetricsQueryInput = Record<string, string | undefined>;

export type MetricRow = {
  id: string;
  date: string;
  provider: Provider;
  metric: Metric;
  value: string;
  currency: string | null;
};

export type MetricsResult = {
  rows: MetricRow[];
  totalCount: number;
  page: number;
  pageSize: number;
};

export type SyncRunView = {
  status: "success" | "error" | "partial";
  startedAt: string;
  finishedAt: string | null;
  rowsWritten: number;
  error: string | null;
};

export type SnapshotDetail = {
  snapshot: MetricRow | null;
  lastSyncRun: SyncRunView | null;
};

function escapeLike(term: string): string {
  return term.replace(/[\\%_]/g, (c) => `\\${c}`);
}

function buildWhere(userId: string, params: MetricsParams) {
  const conditions = [eq(metricSnapshots.userId, userId)];

  if (params.providers.length > 0) {
    conditions.push(inArray(metricSnapshots.provider, [...params.providers]));
  }
  if (params.metrics.length > 0) {
    conditions.push(inArray(metricSnapshots.metric, [...params.metrics]));
  }
  if (params.from) conditions.push(gte(metricSnapshots.date, params.from));
  if (params.to) conditions.push(lte(metricSnapshots.date, params.to));

  if (params.search) {
    const pattern = `%${escapeLike(params.search)}%`;
    const term = or(
      ilike(sql`${metricSnapshots.provider}::text`, pattern),
      ilike(sql`${metricSnapshots.metric}::text`, pattern),
      ilike(metricSnapshots.currency, pattern),
    );
    if (term) conditions.push(term);
  }

  return and(...conditions);
}

export async function getMetrics(
  input: MetricsQueryInput,
): Promise<MetricsResult> {
  const session = await auth();
  const userId = session?.user?.id;
  if (!userId) {
    throw new Error("Unauthorized");
  }

  const params = parseMetricsParams(input);
  const where = buildWhere(userId, params);

  const sortColumn =
    params.sort === "value" ? metricSnapshots.value : metricSnapshots.date;
  const direction = params.order === "asc" ? asc : desc;
  // Тай-брейкер по id обязателен: при равных date/value OFFSET-пагинация иначе теряет и дублирует строки.
  const orderBy = [direction(sortColumn), asc(metricSnapshots.id)];
  const offset = (params.page - 1) * params.pageSize;

  // count(*) over() едет в каждой строке страницы: на Neon HTTP это дешевле второго round-trip за count.
  const result = await db
    .select({
      id: metricSnapshots.id,
      date: metricSnapshots.date,
      provider: metricSnapshots.provider,
      metric: metricSnapshots.metric,
      value: metricSnapshots.value,
      currency: metricSnapshots.currency,
      total: sql<number>`count(*) over()`,
    })
    .from(metricSnapshots)
    .where(where)
    .orderBy(...orderBy)
    .limit(params.pageSize)
    .offset(offset);

  const rows: MetricRow[] = result.map(({ total: _total, ...row }) => row);

  let totalCount = result.length > 0 ? Number(result[0].total) : 0;
  if (result.length === 0 && params.page > 1) {
    const totals = await db
      .select({ total: count() })
      .from(metricSnapshots)
      .where(where);
    totalCount = Number(totals[0]?.total ?? 0);
  }

  return {
    rows,
    totalCount,
    page: params.page,
    pageSize: params.pageSize,
  };
}

export async function getSnapshotDetail(
  rawId: unknown,
): Promise<SnapshotDetail> {
  const session = await auth();
  const userId = session?.user?.id;
  if (!userId) {
    throw new Error("Unauthorized");
  }
  if (typeof rawId !== "string" || rawId.length === 0) {
    return { snapshot: null, lastSyncRun: null };
  }

  const snapRows = await db
    .select({
      id: metricSnapshots.id,
      date: metricSnapshots.date,
      provider: metricSnapshots.provider,
      metric: metricSnapshots.metric,
      value: metricSnapshots.value,
      currency: metricSnapshots.currency,
    })
    .from(metricSnapshots)
    .where(and(eq(metricSnapshots.id, rawId), eq(metricSnapshots.userId, userId)))
    .limit(1);

  const snapshot = snapRows[0] ?? null;
  if (!snapshot) {
    return { snapshot: null, lastSyncRun: null };
  }

  const runRows = await db
    .select({
      status: syncRuns.status,
      startedAt: syncRuns.startedAt,
      finishedAt: syncRuns.finishedAt,
      rowsWritten: syncRuns.rowsWritten,
      error: syncRuns.error,
    })
    .from(syncRuns)
    .where(
      and(eq(syncRuns.userId, userId), eq(syncRuns.provider, snapshot.provider)),
    )
    .orderBy(desc(syncRuns.startedAt))
    .limit(1);

  const run = runRows[0];
  const lastSyncRun: SyncRunView | null = run
    ? {
        status: run.status,
        startedAt: run.startedAt.toISOString(),
        finishedAt: run.finishedAt ? run.finishedAt.toISOString() : null,
        rowsWritten: run.rowsWritten,
        error: run.error,
      }
    : null;

  return { snapshot, lastSyncRun };
}
