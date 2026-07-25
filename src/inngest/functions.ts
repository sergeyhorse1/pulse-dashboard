import { and, eq } from "drizzle-orm";

import { connections, users } from "@/db/schema";
import { db } from "@/lib/db";
import { isDemoReadOnly } from "@/lib/demo";
import { env } from "@/lib/env";
import type { Provider } from "@/lib/sync/types";

import { connectionCreated, inngest, syncRequested } from "./client";
import { runProviderSync, type StepLike } from "./sync-core";

// Граница с генериками Inngest: настоящий step.run возвращает Promise<Jsonify<T>>
// (значения шага сериализуются durable). Наши шаги возвращают чистый JSON
// (строки/числа/null) — Jsonify их не меняет; приводим step к минимальному
// контракту StepLike, чтобы ядро оставалось юнит-тестируемым фейком.
function asStep(step: unknown): StepLike {
  return step as StepLike;
}

// Потолок одновременных синков НА ПРОВАЙДЕРА. У каждой sync-функции свой лимит
// (функция = провайдер), поэтому rate limits одного провайдера не топят другой.
const SYNC_CONCURRENCY = 5;
// 5 attempts с exponential backoff (дефолт Inngest) — на 429/сеть провайдера.
const SYNC_RETRIES = 4;

async function activeConnections(
  provider: Provider,
): Promise<{ userId: string }[]> {
  const rows = await db
    .select({ userId: connections.userId, email: users.email })
    .from(connections)
    .innerJoin(users, eq(connections.userId, users.id))
    .where(
      and(
        eq(connections.provider, provider),
        eq(connections.status, "active"),
      ),
    );

  // Тот же предикат, что и в мутирующих экшнах: правило «аккаунт заморожен» должно быть одно.
  return rows
    .filter(
      (row) =>
        !isDemoReadOnly({
          allowPublicDemo: env.ALLOW_PUBLIC_DEMO,
          email: row.email,
        }),
    )
    .map((row) => ({ userId: row.userId }));
}

// Cron эмитит sync.requested на КАЖДУЮ активную connection провайдера. Сама
// запись снапшотов — уже в sync-функции (единая воронка), не здесь.
function refreshCron(provider: Provider, id: string, cron: string) {
  return inngest.createFunction(
    { id, triggers: [{ cron }] },
    async ({ step, logger }) => {
      const rows = await step.run("load-active", () =>
        activeConnections(provider),
      );
      if (rows.length === 0) {
        logger.info(`no active ${provider} connections`);
        return { emitted: 0 };
      }
      await step.sendEvent(
        "emit-sync",
        rows.map((r) => ({
          name: syncRequested.event,
          data: { userId: r.userId, provider },
        })),
      );
      return { emitted: rows.length };
    },
  );
}

// Одна sync-функция на провайдера. Триггер — sync.requested, отфильтрованный по
// provider (CEL if). Concurrency-лимит функции = лимит на провайдера. Ретраи не
// плодят дубли: запись идёт upsert'ом (step.run каждый шаг durable).
function syncFn(provider: Provider, id: string) {
  return inngest.createFunction(
    {
      id,
      concurrency: { limit: SYNC_CONCURRENCY },
      retries: SYNC_RETRIES,
      triggers: [
        { event: syncRequested, if: `event.data.provider == '${provider}'` },
      ],
    },
    async ({ event, step }) =>
      runProviderSync({
        userId: event.data.userId,
        provider,
        mode: "incremental",
        now: new Date(),
        step: asStep(step),
      }),
  );
}

export const refreshStripe = refreshCron(
  "stripe",
  "refresh-stripe",
  "*/15 * * * *",
);
export const refreshGithub = refreshCron("github", "refresh-github", "0 * * * *");
export const refreshNpm = refreshCron("npm", "refresh-npm", "0 0 * * *");

export const syncStripe = syncFn("stripe", "sync-stripe");
export const syncGithub = syncFn("github", "sync-github");
export const syncNpm = syncFn("npm", "sync-npm");

// Начальный бэкфилл 90 дней при подключении — тот же upsert-путь, что и синк
// (не отдельная ветка идемпотентности). Concurrency скоуплен по провайдеру (CEL
// key), чтобы бэкфиллы разных провайдеров не делили один лимит.
export const backfillConnection = inngest.createFunction(
  {
    id: "backfill-connection",
    concurrency: { limit: SYNC_CONCURRENCY, key: "event.data.provider" },
    retries: SYNC_RETRIES,
    triggers: [{ event: connectionCreated }],
  },
  async ({ event, step }) =>
    runProviderSync({
      userId: event.data.userId,
      provider: event.data.provider,
      mode: "backfill",
      now: new Date(),
      step: asStep(step),
    }),
);

export const functions = [
  refreshStripe,
  refreshGithub,
  refreshNpm,
  syncStripe,
  syncGithub,
  syncNpm,
  backfillConnection,
];
