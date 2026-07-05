import { getTableColumns } from "drizzle-orm";
import { beforeEach, describe, expect, it, vi } from "vitest";

import { metricSnapshots, syncRuns } from "@/db/schema";

// Мокаем предикаты/операторы drizzle простыми объектами, чтобы fake-db реально
// фильтровал/сортировал/резал строки. Это делает disproof настоящим: уберёшь
// LIMIT из запроса — fake отдаст все строки, «≤pageSize» покраснеет; уберёшь
// eq(userId) — выборка захватит чужие строки, скоуп-тест покраснеет.
vi.mock("drizzle-orm", async (orig) => {
  const actual = await orig<typeof import("drizzle-orm")>();
  return {
    ...actual,
    eq: (col: unknown, val: unknown) => ({ __op: "eq", col, val }),
    inArray: (col: unknown, arr: unknown[]) => ({ __op: "inArray", col, arr }),
    gte: (col: unknown, val: unknown) => ({ __op: "gte", col, val }),
    lte: (col: unknown, val: unknown) => ({ __op: "lte", col, val }),
    ilike: (col: unknown, val: unknown) => ({ __op: "ilike", col, val }),
    and: (...preds: unknown[]) => ({ __op: "and", preds: preds.filter(Boolean) }),
    or: (...preds: unknown[]) => ({ __op: "or", preds: preds.filter(Boolean) }),
    asc: (col: unknown) => ({ __order: "asc", col }),
    desc: (col: unknown) => ({ __order: "desc", col }),
    count: () => ({ __count: true }),
    sql: (_strings: TemplateStringsArray, ...vals: unknown[]) => ({
      __sqlCol: vals[0],
    }),
  };
});

const authMock = vi.fn();
vi.mock("@/lib/auth", () => ({ auth: () => authMock() }));

type Row = Record<string, unknown>;
const state: { rows: Row[] } = { rows: [] };

const colKey = new Map<unknown, string>([
  ...Object.entries(getTableColumns(metricSnapshots)).map(
    ([k, col]) => [col, k] as const,
  ),
  ...Object.entries(getTableColumns(syncRuns)).map(
    ([k, col]) => [col, k] as const,
  ),
]);

function keyOf(col: any): string {
  const resolved = col?.__sqlCol ?? col;
  return colKey.get(resolved)!;
}

function likeInner(pattern: string): string {
  return pattern.replace(/^%/, "").replace(/%$/, "").replace(/\\(.)/g, "$1");
}

function matches(cond: any, row: Row): boolean {
  if (!cond) return true;
  if (cond.__op === "and") return cond.preds.every((p: any) => matches(p, row));
  if (cond.__op === "or") return cond.preds.some((p: any) => matches(p, row));
  if (cond.__op === "eq") return row[keyOf(cond.col)] === cond.val;
  if (cond.__op === "inArray") return cond.arr.includes(row[keyOf(cond.col)]);
  if (cond.__op === "gte") return String(row[keyOf(cond.col)]) >= String(cond.val);
  if (cond.__op === "lte") return String(row[keyOf(cond.col)]) <= String(cond.val);
  if (cond.__op === "ilike") {
    const v = row[keyOf(cond.col)];
    return (
      typeof v === "string" &&
      v.toLowerCase().includes(likeInner(String(cond.val)).toLowerCase())
    );
  }
  return true;
}

function compare(a: Row, b: Row, order: any[]): number {
  for (const o of order) {
    const k = keyOf(o.col);
    const av = a[k];
    const bv = b[k];
    let c: number;
    if (k === "value") c = Number(av) - Number(bv);
    else c = av === bv ? 0 : (av as any) < (bv as any) ? -1 : 1;
    if (c !== 0) return o.__order === "asc" ? c : -c;
  }
  return 0;
}

function createFakeDb() {
  return {
    select(shape: Record<string, any>) {
      // отдельный count-запрос: { total: count() }; строчный запрос с window-
      // count: { id, ..., total: sql`count(*) over()` } — total есть, но не __count.
      const isCount = !!shape?.total?.__count;
      const hasWindowTotal = "total" in (shape ?? {}) && !isCount;
      let cond: any;
      let order: any[] = [];
      let lim = Infinity;
      let off = 0;
      const exec = () => {
        let out = state.rows.filter((r) => matches(cond, r));
        if (order.length) out = [...out].sort((a, b) => compare(a, b, order));
        if (isCount) return Promise.resolve([{ total: out.length }]);
        const total = out.length;
        out = out.slice(off, lim === Infinity ? undefined : off + lim);
        // window-count: полный размер выборки едет в каждой строке-странице
        if (hasWindowTotal) out = out.map((r) => ({ ...r, total }));
        return Promise.resolve(out);
      };
      const builder: any = {
        from: () => builder,
        where: (c: any) => {
          cond = c;
          return builder;
        },
        orderBy: (...o: any[]) => {
          order = o;
          return builder;
        },
        limit: (n: number) => {
          lim = n;
          return builder;
        },
        offset: (n: number) => {
          off = n;
          return builder;
        },
        then: (res: any, rej: any) => exec().then(res, rej),
      };
      return builder;
    },
  };
}

let fakeDb: ReturnType<typeof createFakeDb>;
vi.mock("@/lib/db", () => ({
  db: new Proxy({}, { get: (_t, prop) => (fakeDb as any)[prop] }),
}));

import { getMetrics } from "@/lib/actions/metrics";

function seed(
  userId: string,
  count: number,
  overrides: (i: number) => Partial<Row> = () => ({}),
) {
  for (let i = 0; i < count; i++) {
    state.rows.push({
      id: `${userId}-${i}`,
      userId,
      provider: "stripe",
      metric: "revenue",
      date: `2026-01-${String((i % 28) + 1).padStart(2, "0")}`,
      value: String(1000 + i),
      currency: "usd",
      ...overrides(i),
    });
  }
}

beforeEach(() => {
  state.rows = [];
  fakeDb = createFakeDb();
  authMock.mockReset();
  authMock.mockResolvedValue({ user: { id: "user-a" } });
});

describe("getMetrics — manual-mode серверная пагинация (≤pageSize)", () => {
  it("отдаёт МАКСИМУМ pageSize строк, totalCount = вся выборка", async () => {
    seed("user-a", 60);
    const res = await getMetrics({ pageSize: "25" });
    expect(res.rows.length).toBe(25);
    expect(res.rows.length).toBeLessThanOrEqual(25);
    expect(res.totalCount).toBe(60);
    expect(res.pageSize).toBe(25);
  });

  it("дефолтный pageSize (25) режет большую выборку", async () => {
    seed("user-a", 120);
    const res = await getMetrics({});
    expect(res.rows.length).toBe(25);
    expect(res.totalCount).toBe(120);
  });

  it("pageSize сверх потолка КЛАМПИТСЯ к 100, не безлимит", async () => {
    seed("user-a", 150);
    const res = await getMetrics({ pageSize: "99999" });
    expect(res.rows.length).toBe(100);
    expect(res.pageSize).toBe(100);
  });

  it("вторая страница отдаёт следующий срез, не пересекается с первой", async () => {
    seed("user-a", 30, (i) => ({ value: String(i), date: "2026-02-01" }));
    const p1 = await getMetrics({ pageSize: "10", sort: "value", order: "asc" });
    const p2 = await getMetrics({
      pageSize: "10",
      sort: "value",
      order: "asc",
      page: "2",
    });
    const ids1 = new Set(p1.rows.map((r) => r.id));
    const overlap = p2.rows.filter((r) => ids1.has(r.id));
    expect(p1.rows.length).toBe(10);
    expect(p2.rows.length).toBe(10);
    expect(overlap).toHaveLength(0);
  });
});

describe("getMetrics — auth-гейт и userId-скоуп", () => {
  it("без сессии → бросает, ни строки не читает", async () => {
    authMock.mockResolvedValue(null);
    seed("user-a", 5);
    await expect(getMetrics({})).rejects.toThrow();
  });

  it("видит ТОЛЬКО свои снапшоты (чужие не в выборке)", async () => {
    seed("user-a", 8);
    seed("user-b", 8);
    const res = await getMetrics({ pageSize: "100" });
    expect(res.totalCount).toBe(8);
    expect(res.rows.every((r) => (r as Row).userId === "user-a")).toBe(true);
  });
});

describe("getMetrics — фильтры и сортировка через server action", () => {
  it("provider-фильтр сужает выборку", async () => {
    seed("user-a", 5, (i) => ({ provider: "stripe", id: `s-${i}` }));
    seed("user-a", 3, (i) => ({ provider: "github", metric: "stars", id: `g-${i}` }));
    const res = await getMetrics({ providers: "github", pageSize: "100" });
    expect(res.totalCount).toBe(3);
    expect(res.rows.every((r) => r.provider === "github")).toBe(true);
  });

  it("metric-фильтр сужает выборку", async () => {
    seed("user-a", 4, (i) => ({ metric: "revenue", id: `r-${i}` }));
    seed("user-a", 6, (i) => ({ metric: "mrr", id: `m-${i}` }));
    const res = await getMetrics({ metrics: "mrr", pageSize: "100" });
    expect(res.totalCount).toBe(6);
    expect(res.rows.every((r) => r.metric === "mrr")).toBe(true);
  });

  it("сортировка по value asc/desc отражается в порядке строк", async () => {
    seed("user-a", 5, (i) => ({ value: String([30, 10, 50, 20, 40][i]) }));
    const asc = await getMetrics({ sort: "value", order: "asc", pageSize: "100" });
    const desc = await getMetrics({ sort: "value", order: "desc", pageSize: "100" });
    expect(asc.rows.map((r) => Number(r.value))).toEqual([10, 20, 30, 40, 50]);
    expect(desc.rows.map((r) => Number(r.value))).toEqual([50, 40, 30, 20, 10]);
  });

  it("search матчит по провайдеру (человекочитаемые поля, не value)", async () => {
    seed("user-a", 4, (i) => ({ provider: "stripe", id: `s-${i}` }));
    seed("user-a", 2, (i) => ({ provider: "github", metric: "stars", id: `g-${i}` }));
    const res = await getMetrics({ search: "git", pageSize: "100" });
    expect(res.totalCount).toBe(2);
    expect(res.rows.every((r) => r.provider === "github")).toBe(true);
  });

  it("date-range фильтр (from/to) ограничивает окно", async () => {
    seed("user-a", 10, (i) => ({
      date: `2026-03-${String(i + 1).padStart(2, "0")}`,
      id: `d-${i}`,
    }));
    const res = await getMetrics({
      from: "2026-03-04",
      to: "2026-03-06",
      pageSize: "100",
    });
    expect(res.totalCount).toBe(3);
  });
});
