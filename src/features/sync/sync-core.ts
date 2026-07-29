import { and, eq } from "drizzle-orm";

import { connections } from "@/db/schema";
import { dateBucketsBack, toDateBucket } from "@/lib/date-bucket";
import { db } from "@/lib/db";
import { env } from "@/lib/env";
import { nangoProxy } from "@/lib/nango";
import {
  normalizeGithubStars,
  normalizeNpmDownloads,
  normalizeStripeCharges,
  normalizeStripeMrr,
  type GithubRepo,
  type NpmDownloadRange,
  type StripeCharge,
  type StripeSubscription,
} from "./normalize";
import { collectCursorPages, collectOffsetPages } from "./paginate";
import { recordSyncRun, upsertSnapshots } from "./snapshots";
import type { Provider } from "@/lib/providers";
import type { SnapshotInput } from "@/types/snapshot";

export type StepLike = {
  run<T>(id: string, fn: () => Promise<T>): Promise<T>;
};

export type SyncMode = "incremental" | "backfill";

const WINDOW_DAYS: Record<SyncMode, number> = {
  incremental: 3,
  backfill: 90,
};

export async function runProviderSync(args: {
  userId: string;
  provider: Provider;
  mode: SyncMode;
  now: Date;
  step: StepLike;
}): Promise<{ rowsWritten: number }> {
  const { userId, provider, mode, now, step } = args;
  const startedAt = now;

  const connectionId = await step.run("resolve-connection", () =>
    resolveConnectionId(userId, provider),
  );
  if (!connectionId) {
    await step.run("record-missing", () =>
      recordSyncRun({
        userId,
        provider,
        startedAt,
        finishedAt: new Date(),
        status: "error",
        rowsWritten: 0,
        error: "no active connection",
      }),
    );
    return { rowsWritten: 0 };
  }

  try {
    const rows = await step.run("fetch-normalize", () =>
      fetchProvider({ provider, userId, connectionId, mode, now }),
    );

    const rowsWritten = await step.run("upsert-snapshots", () =>
      upsertSnapshots(rows),
    );

    await step.run("record-run", () =>
      recordSyncRun({
        userId,
        provider,
        startedAt,
        finishedAt: new Date(),
        status: "success",
        rowsWritten,
      }),
    );

    await step.run("touch-connection", () =>
      touchConnectionSynced(userId, provider, new Date()),
    );

    return { rowsWritten };
  } catch (err) {
    // Статус connection НЕ роняем в 'error': крон скоупит по 'active', и разовый 429 навсегда выкинул бы connection из синка.
    await step.run("record-error", () =>
      recordSyncRun({
        userId,
        provider,
        startedAt,
        finishedAt: new Date(),
        status: "error",
        rowsWritten: 0,
        error: safeErrorMessage(err),
      }),
    );
    throw err;
  }
}

// Сообщение провайдера может тащить URL с хинтом на секрет, поэтому в БД уходит только огрызок.
function safeErrorMessage(err: unknown): string {
  const raw = err instanceof Error ? err.message : String(err);
  return raw.slice(0, 300);
}

async function resolveConnectionId(
  userId: string,
  provider: Provider,
): Promise<string | null> {
  const rows = await db
    .select({ nangoConnectionId: connections.nangoConnectionId })
    .from(connections)
    .where(
      and(
        eq(connections.userId, userId),
        eq(connections.provider, provider),
        eq(connections.status, "active"),
      ),
    );
  return rows[0]?.nangoConnectionId ?? null;
}

async function touchConnectionSynced(
  userId: string,
  provider: Provider,
  at: Date,
): Promise<void> {
  await db
    .update(connections)
    .set({ lastSyncedAt: at })
    .where(
      and(eq(connections.userId, userId), eq(connections.provider, provider)),
    );
}

function sinceUnix(now: Date, days: number): number {
  return Math.floor(now.getTime() / 1000) - days * 86400;
}

async function fetchProvider(args: {
  provider: Provider;
  userId: string;
  connectionId: string;
  mode: SyncMode;
  now: Date;
}): Promise<SnapshotInput[]> {
  const { provider, userId, connectionId, mode, now } = args;
  const days = WINDOW_DAYS[mode];

  const PAGE = 100;

  switch (provider) {
    case "stripe": {
      const charges = await collectCursorPages<StripeCharge & { id?: string }>(
        (startingAfter) =>
          nangoProxy<{ data?: (StripeCharge & { id?: string })[]; has_more?: boolean }>(
            provider,
            connectionId,
            {
              endpoint: "/v1/charges",
              params: {
                "created[gte]": sinceUnix(now, days),
                "expand[]": "data.balance_transaction",
                limit: PAGE,
                ...(startingAfter ? { starting_after: startingAfter } : {}),
              },
            },
          ).then((r) => ({ data: r.data ?? [], hasMore: r.has_more ?? false })),
      );
      const subs = await collectCursorPages<StripeSubscription & { id?: string }>(
        (startingAfter) =>
          nangoProxy<{ data?: (StripeSubscription & { id?: string })[]; has_more?: boolean }>(
            provider,
            connectionId,
            {
              endpoint: "/v1/subscriptions",
              params: {
                status: "active",
                limit: PAGE,
                ...(startingAfter ? { starting_after: startingAfter } : {}),
              },
            },
          ).then((r) => ({ data: r.data ?? [], hasMore: r.has_more ?? false })),
      );
      return [
        ...normalizeStripeCharges(charges, userId),
        ...normalizeStripeMrr(subs, userId, toDateBucket(now)),
      ];
    }
    case "github": {
      // Историю звёзд GitHub задним числом не отдаёт, поэтому бэкфилл тут даёт тот же снимок «на сегодня», что и инкремент.
      const repos = await collectOffsetPages<GithubRepo>(
        (page) =>
          nangoProxy<GithubRepo[]>(provider, connectionId, {
            endpoint: "/user/repos",
            params: { per_page: PAGE, affiliation: "owner", page },
          }).then((r) => (Array.isArray(r) ? r : [])),
        PAGE,
      );
      return normalizeGithubStars(repos, userId, toDateBucket(now));
    }
    case "npm": {
      const buckets = dateBucketsBack(days, now);
      // Без пакета в хвосте npm считает скачивания всего реестра, а не наши.
      const range = await nangoProxy<NpmDownloadRange>(provider, connectionId, {
        endpoint: `/downloads/range/${buckets[0]}:${buckets[buckets.length - 1]}/${env.NPM_PACKAGE}`,
      });
      return normalizeNpmDownloads(range ?? {}, userId);
    }
    default: {
      return [];
    }
  }
}
