import { describe, expect, it, vi } from "vitest";

// Границы (db/nango/env) глушим — тестируем только конфиг регистрации.
vi.mock("@/lib/db", () => ({ db: {} }));
vi.mock("@/lib/nango", () => ({ nangoProxy: vi.fn(), deleteNangoConnection: vi.fn() }));
vi.mock("@/lib/env", () => ({ env: { ALLOW_PUBLIC_DEMO: false } }));

import {
  backfillConnection,
  functions,
  refreshGithub,
  refreshNpm,
  refreshStripe,
  syncGithub,
  syncNpm,
  syncStripe,
} from "./functions";

type TriggerCron = { cron: string };
type TriggerEvent = { event: { event: string }; if?: string };

describe("регистрация функций Inngest", () => {
  it("ровно 7 функций с ожидаемыми id", () => {
    expect(functions).toHaveLength(7);
    expect(functions.map((f) => f.id()).sort()).toEqual(
      [
        "backfill-connection",
        "refresh-github",
        "refresh-npm",
        "refresh-stripe",
        "sync-github",
        "sync-npm",
        "sync-stripe",
      ].sort(),
    );
  });

  it("cron-выражения валидны и соответствуют плану", () => {
    const cronOf = (f: (typeof functions)[number]) =>
      (f.opts.triggers?.[0] as TriggerCron).cron;
    expect(cronOf(refreshStripe)).toBe("*/15 * * * *");
    expect(cronOf(refreshGithub)).toBe("0 * * * *");
    expect(cronOf(refreshNpm)).toBe("0 0 * * *");
    // 5 полей, все — валидные cron-токены (числа/*/шаги/диапазоны).
    for (const f of [refreshStripe, refreshGithub, refreshNpm]) {
      const fields = cronOf(f).split(" ");
      expect(fields).toHaveLength(5);
      for (const field of fields) {
        expect(field).toMatch(/^(\*|(\*\/\d+)|(\d+(-\d+)?)(,\d+(-\d+)?)*)$/);
      }
    }
  });

  it("sync-функции: один event type, фильтр по своему провайдеру, лимит concurrency", () => {
    const cases: [typeof syncStripe, string][] = [
      [syncStripe, "stripe"],
      [syncGithub, "github"],
      [syncNpm, "npm"],
    ];
    for (const [fn, provider] of cases) {
      const trigger = fn.opts.triggers?.[0] as TriggerEvent;
      expect(trigger.event.event).toBe("pulse/sync.requested");
      expect(trigger.if).toBe(`event.data.provider == '${provider}'`);
      expect(fn.opts.concurrency).toMatchObject({ limit: 5 });
      expect(fn.opts.retries).toBe(4);
    }
  });

  it("backfill: триггер connection.created, concurrency скоуплен по провайдеру", () => {
    const trigger = backfillConnection.opts.triggers?.[0] as TriggerEvent;
    expect(trigger.event.event).toBe("pulse/connection.created");
    expect(backfillConnection.opts.concurrency).toMatchObject({
      limit: 5,
      key: "event.data.provider",
    });
  });
});
