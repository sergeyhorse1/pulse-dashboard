import { InngestTestEngine } from "@inngest/test";
import { getTableColumns } from "drizzle-orm";
import { beforeEach, describe, expect, it, vi } from "vitest";

import { metricSnapshots, syncRuns } from "@/db/schema";

// Прогон целой функции через движок Inngest (реальные step.run/memoization),
// а не только ядра: воронка cron → sync-функция → upsert проверяется целиком.
// Замоканы только внешние границы — HTTP провайдера и БД.

type Row = Record<string, unknown>;
const state: { snapshots: Row[]; runs: Row[]; touched: number } = {
  snapshots: [],
  runs: [],
  touched: 0,
};

const snapCols = new Map<unknown, string>(
  Object.entries(getTableColumns(metricSnapshots)).map(([k, c]) => [c, k]),
);

function keyOf(row: Row, target: unknown[]): string {
  return target.map((c) => row[snapCols.get(c)!]).join("|");
}

// Fake-db моделирует UNIQUE-таргет: конфликт обновляет строку вместо вставки.
// Уберёшь upsert — строки начнут плодиться и тест повторного прогона покраснеет.
const fakeDb = {
  select: () => ({
    from: () => ({
      where: () => Promise.resolve([{ nangoConnectionId: "nango-conn-1" }]),
    }),
  }),
  update: () => ({
    set: () => ({
      where: () => {
        state.touched += 1;
        return Promise.resolve();
      },
    }),
  }),
  insert(table: unknown) {
    let values: Row[] = [];
    const bucket = table === syncRuns ? state.runs : state.snapshots;
    const builder = {
      values(v: Row | Row[]) {
        values = Array.isArray(v) ? v : [v];
        return builder;
      },
      onConflictDoUpdate(cfg: { target: unknown[] }) {
        for (const row of values) {
          const key = keyOf(row, cfg.target);
          const existing = state.snapshots.find(
            (r) => keyOf(r, cfg.target) === key,
          );
          if (existing) {
            existing.value = row.value;
            existing.currency = row.currency;
          } else {
            state.snapshots.push({ ...row });
          }
        }
        return Promise.resolve();
      },
      then(res: (v: unknown) => unknown, rej?: (e: unknown) => unknown) {
        for (const row of values) bucket.push({ ...row });
        return Promise.resolve().then(res, rej);
      },
    };
    return builder;
  },
};

// Proxy — потому что фабрика vi.mock поднимается выше объявления fakeDb.
vi.mock("@/lib/db", () => ({
  db: new Proxy(
    {},
    { get: (_t, prop) => (fakeDb as Record<string | symbol, unknown>)[prop] },
  ),
}));

vi.mock("@/lib/env", () => ({ env: { ALLOW_PUBLIC_DEMO: false } }));

const nangoProxy = vi.fn();
vi.mock("@/lib/nango", () => ({
  nangoProxy: (...args: unknown[]) => nangoProxy(...args),
  deleteNangoConnection: vi.fn(),
}));

import { syncStripe } from "./functions";

const CHARGE_CREATED = Math.floor(Date.UTC(2026, 6, 3, 12, 0, 0) / 1000);

function stripeResponses(amount: number) {
  nangoProxy.mockReset();
  nangoProxy
    .mockResolvedValueOnce({
      data: [{ id: "ch_1", amount, currency: "usd", created: CHARGE_CREATED }],
      has_more: false,
    })
    .mockResolvedValueOnce({ data: [], has_more: false });
}

const revenueRow = () =>
  state.snapshots.find((r) => r.metric === "revenue") as
    Record<string, string> | undefined;

// Движок копит state шагов между execute(), поэтому КАЖДЫЙ прогон — свой
// экземпляр: иначе второй синк отдал бы мемоизированный результат первого.
const newRun = () =>
  new InngestTestEngine({
    function: syncStripe,
    events: [
      {
        name: "pulse/sync.requested",
        data: { userId: "user-1", provider: "stripe" },
      },
    ],
  });

beforeEach(() => {
  state.snapshots = [];
  state.runs = [];
  state.touched = 0;
  stripeResponses(10_000);
});

describe("sync-функция: полный прогон", () => {
  it("событие → снапшоты записаны, аудит success, lastSyncedAt обновлён", async () => {
    const { result } = await newRun().execute();

    // Один charge даёт две метрики дня: выручку и её нетто.
    expect(result).toEqual({ rowsWritten: 2 });
    expect(state.snapshots).toHaveLength(2);
    expect(revenueRow()).toMatchObject({
      userId: "user-1",
      provider: "stripe",
      date: "2026-07-03",
      value: "100.00",
    });
    expect(state.runs).toHaveLength(1);
    expect(state.runs[0]).toMatchObject({ status: "success", rowsWritten: 2 });
    expect(state.touched).toBe(1);
  });

  it("повторный прогон того же дня не плодит дубль, а обновляет значение", async () => {
    await newRun().execute();
    stripeResponses(15_000);
    await newRun().execute();

    expect(state.snapshots).toHaveLength(2);
    expect(revenueRow()?.value).toBe("150.00");
    // Два прогона — две записи аудита; дублируются прогоны, не данные.
    expect(state.runs).toHaveLength(2);
  });

  // Движок не моделирует ретраи: упавший шаг падает окончательно, поэтому
  // catch-ветка (запись error в аудит) сюда не доезжает — она покрыта юнитом ядра.
  it("сбой провайдера валит прогон и не пишет ни снапшотов, ни успеха", async () => {
    nangoProxy.mockReset();
    nangoProxy.mockRejectedValue(new Error("stripe 429"));

    const { result, error } = await newRun().execute();

    expect(result).toBeUndefined();
    expect((error as { message?: string })?.message).toMatch(/429/);
    expect(state.snapshots).toHaveLength(0);
    expect(state.runs).toHaveLength(0);
    expect(state.touched).toBe(0);
  });

  it("каждый шаг воронки проходит через step.run (durable, ретрай не повторяет успешные)", async () => {
    const { ctx } = await newRun().execute();

    const stepIds = (
      ctx.step.run as unknown as { mock: { calls: [string, unknown][] } }
    ).mock.calls.map(([id]) => id);
    expect(stepIds).toEqual([
      "resolve-connection",
      "fetch-normalize",
      "upsert-snapshots",
      "record-run",
      "touch-connection",
    ]);
  });
});
