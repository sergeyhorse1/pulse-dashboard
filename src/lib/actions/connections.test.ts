import { getTableColumns } from "drizzle-orm";
import { beforeEach, describe, expect, it, vi } from "vitest";

import { connections } from "@/db/schema";

// eq/and → простые предикаты, чтобы fake-db реально фильтровал строки.
// Это делает disproof ownership-скоупа настоящим: уберёшь eq(userId) из
// where в экшне — предикат начнёт матчить чужую строку, тест покраснеет.
vi.mock("drizzle-orm", async (orig) => {
  const actual = await orig<typeof import("drizzle-orm")>();
  return {
    ...actual,
    eq: (col: unknown, val: unknown) => ({ __eq: true, col, val }),
    and: (...preds: unknown[]) => ({ __and: true, preds }),
  };
});

vi.mock("next/cache", () => ({ revalidatePath: vi.fn() }));

const deleteNangoConnection = vi.fn();
vi.mock("@/lib/nango", () => ({
  deleteNangoConnection: (...args: unknown[]) => deleteNangoConnection(...args),
}));

const authMock = vi.fn();
vi.mock("@/lib/auth", () => ({ auth: () => authMock() }));

// Connect эмитит connection.created — шину событий в юнитах глушим.
const sendEvent = vi.fn();
vi.mock("@/inngest/client", () => ({
  inngest: { send: (...args: unknown[]) => sendEvent(...args) },
  connectionCreated: { event: "pulse/connection.created" },
}));

// In-memory таблица connections. Строки хранятся по JS-ключам; предикаты
// резолвят column-объект → JS-ключ через getTableColumns.
type Row = Record<string, unknown>;
const state: { rows: Row[] } = { rows: [] };
const colKey = new Map<unknown, string>(
  Object.entries(getTableColumns(connections)).map(([k, col]) => [col, k]),
);

function matches(cond: any, row: Row): boolean {
  if (cond?.__and) return cond.preds.every((p: any) => matches(p, row));
  if (cond?.__eq) return row[colKey.get(cond.col)!] === cond.val;
  return true;
}

function createFakeDb() {
  return {
    select() {
      let cond: unknown;
      const builder: any = {
        from() {
          return builder;
        },
        where(c: unknown) {
          cond = c;
          return Promise.resolve(state.rows.filter((r) => matches(cond, r)));
        },
      };
      return builder;
    },
    insert() {
      let values: Row = {};
      let done = false;
      const run = (conflict?: { target: unknown[]; set: Row }) => {
        if (done) return Promise.resolve();
        done = true;
        if (conflict) {
          const keyOf = (r: Row) =>
            conflict.target.map((c) => r[colKey.get(c)!]).join("|");
          const k = keyOf(values);
          const existing = state.rows.find((r) => keyOf(r) === k);
          if (existing) Object.assign(existing, conflict.set);
          else state.rows.push({ ...values });
        } else {
          state.rows.push({ ...values });
        }
        return Promise.resolve();
      };
      const builder: any = {
        values(v: Row) {
          values = v;
          return builder;
        },
        onConflictDoUpdate(cfg: { target: unknown[]; set: Row }) {
          return run(cfg);
        },
        then(res: any, rej: any) {
          return run().then(res, rej);
        },
      };
      return builder;
    },
    update() {
      let patch: Row = {};
      let cond: unknown;
      const builder: any = {
        set(p: Row) {
          patch = p;
          return builder;
        },
        where(c: unknown) {
          cond = c;
          return builder;
        },
        returning() {
          const hit = state.rows.filter((r) => matches(cond, r));
          hit.forEach((r) => Object.assign(r, patch));
          return Promise.resolve(hit.map((r) => ({ id: r.id })));
        },
      };
      return builder;
    },
  };
}

vi.mock("@/lib/db", () => ({
  db: new Proxy({}, { get: (_t, prop) => (fakeDb as any)[prop] }),
}));

let fakeDb: ReturnType<typeof createFakeDb>;

// Импорт экшнов ПОСЛЕ моков.
import { connectProvider, disconnectProvider } from "@/lib/actions/connections";

function signedIn(userId: string) {
  authMock.mockResolvedValue({ user: { id: userId } });
}

beforeEach(() => {
  state.rows = [];
  fakeDb = createFakeDb();
  authMock.mockReset();
  deleteNangoConnection.mockReset();
  deleteNangoConnection.mockResolvedValue(undefined);
  sendEvent.mockReset();
  sendEvent.mockResolvedValue(undefined);
});

describe("connectProvider — auth-гейт", () => {
  it("без сессии → отказ и НИ одной записи в БД", async () => {
    authMock.mockResolvedValue(null);
    const res = await connectProvider("github");
    expect(res).toEqual({ ok: false, error: expect.any(String) });
    expect(state.rows).toHaveLength(0);
  });

  it("невалидный provider → отказ, без записи", async () => {
    signedIn("user-a");
    const res = await connectProvider("__evil__");
    expect(res.ok).toBe(false);
    expect(state.rows).toHaveLength(0);
  });
});

describe("disconnectProvider — auth-гейт", () => {
  it("без сессии → отказ, Nango не трогаем", async () => {
    authMock.mockResolvedValue(null);
    const res = await disconnectProvider("github");
    expect(res.ok).toBe(false);
    expect(deleteNangoConnection).not.toHaveBeenCalled();
  });
});

describe("connectProvider — идемпотентность (upsert по userId+provider)", () => {
  it("повторный connect того же провайдера → одна строка, не дубль", async () => {
    signedIn("user-a");
    await connectProvider("github");
    await connectProvider("github");
    const rows = state.rows.filter(
      (r) => r.userId === "user-a" && r.provider === "github",
    );
    expect(rows).toHaveLength(1);
    expect(rows[0].status).toBe("active");
    expect(rows[0].nangoConnectionId).toBe("user-a:github");
  });

  it("reconnect после disconnect → та же строка снова active", async () => {
    signedIn("user-a");
    await connectProvider("github");
    await disconnectProvider("github");
    await connectProvider("github");
    const rows = state.rows.filter((r) => r.provider === "github");
    expect(rows).toHaveLength(1);
    expect(rows[0].status).toBe("active");
  });
});

describe("connectProvider — бэкфилл-событие только когда нужно", () => {
  it("первое подключение → эмитит connection.created", async () => {
    signedIn("user-a");
    await connectProvider("github");
    expect(sendEvent).toHaveBeenCalledTimes(1);
    expect(sendEvent).toHaveBeenCalledWith({
      name: "pulse/connection.created",
      data: { userId: "user-a", provider: "github" },
    });
  });

  it("повторный connect уже активной → НЕ эмитит (без лишнего 90-дн бэкфилла)", async () => {
    signedIn("user-a");
    await connectProvider("github");
    sendEvent.mockClear();
    await connectProvider("github");
    expect(sendEvent).not.toHaveBeenCalled();
  });

  it("реконнект из disconnected → снова эмитит бэкфилл", async () => {
    signedIn("user-a");
    await connectProvider("github");
    await disconnectProvider("github");
    sendEvent.mockClear();
    await connectProvider("github");
    expect(sendEvent).toHaveBeenCalledTimes(1);
  });

  it("сбой шины событий не валит connect (строка уже записана)", async () => {
    signedIn("user-a");
    sendEvent.mockRejectedValueOnce(new Error("inngest down"));
    const res = await connectProvider("stripe");
    expect(res).toEqual({ ok: true });
    expect(state.rows).toHaveLength(1);
  });
});

describe("disconnectProvider — ownership-скоуп по userId", () => {
  it("юзер A не может disconnect connection юзера B", async () => {
    // Строка принадлежит user-b; user-a своей github-connection не имеет.
    state.rows.push({
      id: "row-b",
      userId: "user-b",
      provider: "github",
      nangoConnectionId: "user-b:github",
      status: "active",
    });

    signedIn("user-a");
    const res = await disconnectProvider("github");

    // Ничего не тронуто у user-a → нечего отключать.
    expect(res.ok).toBe(false);
    const bRow = state.rows.find((r) => r.userId === "user-b");
    expect(bRow?.status).toBe("active");
  });

  it("свою connection disconnect ставит 'disconnected'", async () => {
    signedIn("user-a");
    await connectProvider("stripe");
    const res = await disconnectProvider("stripe");
    expect(res.ok).toBe(true);
    const row = state.rows.find((r) => r.userId === "user-a");
    expect(row?.status).toBe("disconnected");
  });
});
