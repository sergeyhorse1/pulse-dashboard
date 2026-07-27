import { getTableColumns } from "drizzle-orm";
import { beforeEach, describe, expect, it, vi } from "vitest";

import { metricSnapshots, syncRuns } from "@/db/schema";

import type { SnapshotInput } from "@/types/snapshot";

// Fake-db с реальным моделированием UNIQUE-таргета, чтобы idempotency-disproof
// был настоящим: onConflictDoUpdate дедупит по target-ключу; уберёшь его —
// строки начнут плодиться, тест дублей покраснеет.
type Row = Record<string, unknown>;
const state: { snapshots: Row[]; runs: Row[] } = { snapshots: [], runs: [] };

const snapCols = new Map<unknown, string>(
  Object.entries(getTableColumns(metricSnapshots)).map(([k, c]) => [c, k]),
);

function keyOf(row: Row, target: unknown[]): string {
  return target.map((c) => row[snapCols.get(c)!]).join("|");
}

function createFakeDb() {
  return {
    insert(table: unknown) {
      let values: Row[] = [];
      const isSnapshots = table === metricSnapshots;
      const bucket = table === syncRuns ? state.runs : state.snapshots;
      const builder: {
        values: (v: Row | Row[]) => typeof builder;
        onConflictDoUpdate: (cfg: { target: unknown[]; set: Row }) => Promise<void>;
        then: (res: (v: unknown) => unknown, rej?: (e: unknown) => unknown) => Promise<unknown>;
      } = {
        values(v: Row | Row[]) {
          values = Array.isArray(v) ? v : [v];
          return builder;
        },
        onConflictDoUpdate(cfg: { target: unknown[]; set: Row }) {
          if (!isSnapshots) throw new Error("conflict only modeled for snapshots");
          for (const row of values) {
            const k = keyOf(row, cfg.target);
            const existing = state.snapshots.find(
              (r) => keyOf(r, cfg.target) === k,
            );
            if (existing) {
              // set использует excluded.* → эффект = заменить на входящую строку.
              existing.value = row.value;
              existing.currency = row.currency;
            } else {
              state.snapshots.push({ ...row });
            }
          }
          return Promise.resolve();
        },
        then(res, rej) {
          for (const row of values) bucket.push({ ...row });
          return Promise.resolve().then(res, rej);
        },
      };
      return builder;
    },
  };
}

let fakeDb: ReturnType<typeof createFakeDb>;
vi.mock("@/lib/db", () => ({
  db: new Proxy(
    {},
    { get: (_t, p) => (fakeDb as Record<string | symbol, unknown>)[p] },
  ),
}));

// Импорт модуля под тестом — ПОСЛЕ vi.mock (как в connections.test).
import { recordSyncRun, upsertSnapshots } from "./snapshots";

function snap(overrides: Partial<SnapshotInput> = {}): SnapshotInput {
  return {
    userId: "user-1",
    provider: "stripe",
    metric: "revenue",
    date: "2026-07-03",
    value: "100.00",
    currency: "usd",
    ...overrides,
  };
}

beforeEach(() => {
  state.snapshots = [];
  state.runs = [];
  fakeDb = createFakeDb();
});

describe("upsertSnapshots — идемпотентность по UNIQUE(userId,provider,metric,date)", () => {
  it("повторный синк за тот же UTC-день → 0 дублей (upsert обновляет)", async () => {
    await upsertSnapshots([snap({ value: "100.00" })]);
    await upsertSnapshots([snap({ value: "150.00" })]);
    expect(state.snapshots).toHaveLength(1);
    expect(state.snapshots[0].value).toBe("150.00");
  });

  it("разные метрики/дни/провайдеры/юзеры — разные строки", async () => {
    await upsertSnapshots([
      snap(),
      snap({ metric: "net_revenue" }),
      snap({ date: "2026-07-04" }),
      snap({ provider: "github", metric: "stars", currency: null, value: "10" }),
      snap({ userId: "user-2" }),
    ]);
    expect(state.snapshots).toHaveLength(5);
  });

  it("возвращает число записанных строк (для аудита rowsWritten)", async () => {
    const written = await upsertSnapshots([snap(), snap({ metric: "mrr" })]);
    expect(written).toBe(2);
  });

  it("пустой вход → 0, без обращения к БД", async () => {
    expect(await upsertSnapshots([])).toBe(0);
    expect(state.snapshots).toHaveLength(0);
  });
});

describe("recordSyncRun", () => {
  it("пишет строку аудита с исходом и rowsWritten", async () => {
    const started = new Date("2026-07-03T00:00:00Z");
    const finished = new Date("2026-07-03T00:00:05Z");
    await recordSyncRun({
      userId: "user-1",
      provider: "stripe",
      startedAt: started,
      finishedAt: finished,
      status: "success",
      rowsWritten: 42,
    });
    expect(state.runs).toHaveLength(1);
    expect(state.runs[0]).toMatchObject({ status: "success", rowsWritten: 42, error: null });
  });
});
