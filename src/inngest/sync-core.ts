import { and, eq } from "drizzle-orm";

import { connections } from "@/db/schema";
import { dateBucketsBack, toDateBucket } from "@/lib/date-bucket";
import { db } from "@/lib/db";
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
} from "@/lib/sync/normalize";
import { collectCursorPages, collectOffsetPages } from "@/lib/sync/paginate";
import { recordSyncRun, upsertSnapshots } from "@/lib/sync/snapshots";
import type { Provider, SnapshotInput } from "@/lib/sync/types";

// Минимальная форма step-тулзы Inngest, чтобы ядро было юнит-тестируемым:
// в тесте передаём fake-step (просто вызывает fn), в проде — настоящий step.run,
// который делает каждый шаг durable (ретраи не повторяют уже успешные шаги).
export type StepLike = {
  run<T>(id: string, fn: () => Promise<T>): Promise<T>;
};

export type SyncMode = "incremental" | "backfill";

// Инкрементальный синк перекрывает несколько последних суток (late-arriving
// данные), бэкфилл — 90 дней. Перекрытие безопасно: upsert идемпотентен.
const WINDOW_DAYS: Record<SyncMode, number> = {
  incremental: 3,
  backfill: 90,
};

// Единая воронка синка для ВСЕХ источников (cron, ручной триггер, бэкфилл):
// fetch(Nango proxy) → нормализация → upsert → аудит. Никаких обходных путей
// мимо неё. Каждый шаг durable через step.run.
export async function runProviderSync(args: {
  userId: string;
  provider: Provider;
  mode: SyncMode;
  now: Date;
  step: StepLike;
}): Promise<{ rowsWritten: number }> {
  const { userId, provider, mode, now, step } = args;
  const startedAt = now;

  // Реальный connectionId присвоен Nango и хранится в connections (детерминированной
  // схемы больше нет). Событие несёт только userId+provider, поэтому резолвим id из
  // БД. Нет активной строки (отключили между эмиссией и обработкой) → синкать нечего;
  // фиксируем в аудите и выходим без проброса (ретрай не транзиентный, не поможет).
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
    // Ошибку кладём в аудит и пробрасываем — Inngest ретраит с exponential
    // backoff. Статус connection НЕ роняем в 'error': cron скоупит по 'active', и
    // разовый 429 иначе навсегда бы вывел connection из синка. Провал виден в
    // sync_runs; 'error' оставлен явному auth-revoke, не транзиентному сбою.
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

// Обрезаем сообщение ошибки провайдера/Nango: даже если оно случайно несёт
// URL с хинтом на секрет/PII, в БД уходит короткая безопасная выжимка.
function safeErrorMessage(err: unknown): string {
  const raw = err instanceof Error ? err.message : String(err);
  return raw.slice(0, 300);
}

// Реальный Nango connectionId активной connection пары (userId, provider).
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

// ─── Fetch-дispatch (тонкая склейка Nango proxy → чистый нормализатор) ──
// Специфика endpoint'ов/скоупа (repo/package) финализируется против живого
// Nango-интеграшена; чистая нормализация (тестируемая часть) от этого не зависит.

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
      // Все страницы окна, иначе >100 charge/день → занижённая выручка, которую
      // upsert затем закрепляет перезаписью. Курсор — starting_after=id последнего.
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
      // Точечная метрика: история звёзд недоступна ретроспективно, бэкфилл даёт
      // тот же снимок «на сегодня», что и инкремент. Репозиториев может быть >100.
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
      // npm range API ждёт явный диапазон YYYY-MM-DD:YYYY-MM-DD (не «last-Ndays»).
      // Пакет резолвит Nango-интеграшен. Историю за окно npm отдаёт per-day.
      const buckets = dateBucketsBack(days, now);
      const range = await nangoProxy<NpmDownloadRange>(provider, connectionId, {
        endpoint: `/downloads/range/${buckets[0]}:${buckets[buckets.length - 1]}`,
      });
      return normalizeNpmDownloads(range ?? {}, userId);
    }
    default: {
      // gumroad/twitter — синк добавляется по мере интеграции; не молча пропускаем
      // тип, а честно возвращаем пусто (ноль строк в аудите).
      return [];
    }
  }
}
