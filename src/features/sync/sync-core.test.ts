import { beforeEach, describe, expect, it, vi } from "vitest";

import type { SyncRunResult } from "./snapshots";

// Границы синка мокаем; тестируем оркестрацию (порядок шагов, аудит, ретрай).
const nangoProxy = vi.fn();
vi.mock("@/lib/nango", () => ({
  nangoProxy: (...a: unknown[]) => nangoProxy(...a),
}));

const NPM_PACKAGE = "@acme/widgets";
vi.mock("@/lib/env", () => ({ env: { NPM_PACKAGE: "@acme/widgets" } }));

const upsertSnapshots = vi.fn();
const recordedRuns: SyncRunResult[] = [];
vi.mock("./snapshots", () => ({
  upsertSnapshots: (...a: unknown[]) => upsertSnapshots(...a),
  recordSyncRun: (run: SyncRunResult) => {
    recordedRuns.push(run);
    return Promise.resolve();
  },
}));

const markWhere = vi.fn(() => Promise.resolve());
// select резолвит nangoConnectionId активной connection; update — touch lastSyncedAt.
const selectRows = vi.fn(() => Promise.resolve([{ nangoConnectionId: "nango-1" }]));
vi.mock("@/lib/db", () => ({
  db: {
    select: () => ({ from: () => ({ where: () => selectRows() }) }),
    update: () => ({ set: () => ({ where: markWhere }) }),
  },
}));

import { runProviderSync, type StepLike } from "./sync-core";

// Fake-step: durable-обёртки нет, просто исполняем fn (проверяем логику ядра).
const step: StepLike = { run: (_id, fn) => fn() };

beforeEach(() => {
  nangoProxy.mockReset();
  upsertSnapshots.mockReset();
  upsertSnapshots.mockResolvedValue(0);
  recordedRuns.length = 0;
  markWhere.mockClear();
  selectRows.mockReset();
  selectRows.mockResolvedValue([{ nangoConnectionId: "nango-1" }]);
});

describe("runProviderSync — success", () => {
  it("stripe: fetch charges+subscriptions → normalize → upsert → аудит success", async () => {
    const created = Math.floor(Date.UTC(2026, 6, 3, 12, 0, 0) / 1000);
    nangoProxy
      .mockResolvedValueOnce({ data: [{ amount: 10000, currency: "usd", created }] })
      .mockResolvedValueOnce({ data: [] });
    upsertSnapshots.mockResolvedValue(1);

    const res = await runProviderSync({
      userId: "user-1",
      provider: "stripe",
      mode: "incremental",
      now: new Date("2026-07-03T12:00:00Z"),
      step,
    });

    expect(res).toEqual({ rowsWritten: 1 });
    // Charges + subscriptions — два обращения к proxy.
    expect(nangoProxy).toHaveBeenCalledTimes(2);
    // Единственный путь записи — upsertSnapshots, с нормализованными строками.
    expect(upsertSnapshots).toHaveBeenCalledTimes(1);
    const rows = upsertSnapshots.mock.calls[0][0] as { metric: string; value: string }[];
    expect(rows.find((r) => r.metric === "revenue")).toMatchObject({ value: "100.00" });
    // Аудит: ровно один success с rowsWritten.
    expect(recordedRuns).toHaveLength(1);
    expect(recordedRuns[0]).toMatchObject({ status: "success", rowsWritten: 1, provider: "stripe" });
    // Успех обновляет lastSyncedAt (touch connection).
    expect(markWhere).toHaveBeenCalledTimes(1);
  });
});

describe("runProviderSync — npm", () => {
  it("запрашивает диапазон по пакету, а не по всему реестру", async () => {
    nangoProxy.mockResolvedValue({
      downloads: [{ day: "2026-07-03", downloads: 12 }],
    });
    upsertSnapshots.mockResolvedValue(1);

    const res = await runProviderSync({
      userId: "user-1",
      provider: "npm",
      mode: "incremental",
      now: new Date("2026-07-03T12:00:00Z"),
      step,
    });

    expect(res).toEqual({ rowsWritten: 1 });
    expect(nangoProxy).toHaveBeenCalledTimes(1);
    const request = nangoProxy.mock.calls[0][2] as { endpoint: string };
    expect(request.endpoint).toBe(
      `/downloads/range/2026-07-01:2026-07-03/${NPM_PACKAGE}`,
    );
    expect(upsertSnapshots.mock.calls[0][0]).toEqual([
      {
        userId: "user-1",
        provider: "npm",
        metric: "downloads",
        date: "2026-07-03",
        value: "12",
        currency: null,
      },
    ]);
  });
});

describe("runProviderSync — нет активной connection", () => {
  it("connection не резолвится → аудит error, 0 строк, Nango не трогаем, без throw", async () => {
    selectRows.mockResolvedValue([]);

    const res = await runProviderSync({
      userId: "user-1",
      provider: "stripe",
      mode: "incremental",
      now: new Date("2026-07-03T12:00:00Z"),
      step,
    });

    expect(res).toEqual({ rowsWritten: 0 });
    expect(nangoProxy).not.toHaveBeenCalled();
    expect(upsertSnapshots).not.toHaveBeenCalled();
    expect(recordedRuns).toHaveLength(1);
    expect(recordedRuns[0]).toMatchObject({ status: "error", rowsWritten: 0 });
    expect(markWhere).not.toHaveBeenCalled();
  });
});

describe("runProviderSync — error (ретраит)", () => {
  it("ошибка Nango → аудит error + проброс (для backoff-ретрая), без success", async () => {
    nangoProxy.mockRejectedValue(new Error("stripe 429"));

    await expect(
      runProviderSync({
        userId: "user-1",
        provider: "stripe",
        mode: "incremental",
        now: new Date("2026-07-03T12:00:00Z"),
        step,
      }),
    ).rejects.toThrow("stripe 429");

    // Запись снапшотов не состоялась.
    expect(upsertSnapshots).not.toHaveBeenCalled();
    // Аудит зафиксировал именно error c rowsWritten=0.
    expect(recordedRuns).toHaveLength(1);
    expect(recordedRuns[0]).toMatchObject({ status: "error", rowsWritten: 0 });
    expect(recordedRuns[0].error).toContain("429");
    // Транзиентная ошибка НЕ роняет connection в 'error' (cron скоупит по active) —
    // ни одной мутации статуса connection.
    expect(markWhere).not.toHaveBeenCalled();
  });
});
