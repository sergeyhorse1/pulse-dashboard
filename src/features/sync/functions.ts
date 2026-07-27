import { and, eq } from "drizzle-orm";

import { connections, users } from "@/db/schema";
import { db } from "@/lib/db";
import { isDemoReadOnly } from "@/lib/demo";
import { env } from "@/lib/env";
import type { Provider } from "@/types/snapshot";

import { connectionCreated, inngest, syncRequested } from "@/lib/inngest";
import { runProviderSync, type StepLike } from "./sync-core";

// Срезаем генерики step.run до StepLike: шаги и так возвращают чистый JSON, зато ядро можно подменить фейком в тестах.
function asStep(step: unknown): StepLike {
  return step as StepLike;
}

const SYNC_CONCURRENCY = 5;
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

  // Предикат тот же, что и в мутирующих экшнах: правило «аккаунт заморожен» должно жить в одном месте.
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
