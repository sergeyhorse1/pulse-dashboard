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

// Nango-границы моканы. getNangoConnectionOwner — источник ownership-verify:
// server спрашивает Nango, кому принадлежит клиентский connectionId.
const deleteNangoConnection = vi.fn();
const getNangoConnectionOwner = vi.fn();
const createNangoSession = vi.fn();
vi.mock("@/lib/nango", () => ({
  deleteNangoConnection: (...args: unknown[]) => deleteNangoConnection(...args),
  getNangoConnectionOwner: (...args: unknown[]) =>
    getNangoConnectionOwner(...args),
  createNangoSession: (...args: unknown[]) => createNangoSession(...args),
}));

const authMock = vi.fn();
vi.mock("@/lib/auth", () => ({ auth: () => authMock() }));

// Флаг публичного демо переключаем по кейсам, поэтому геттер, а не константа.
const envState = { allowPublicDemo: false };
vi.mock("@/lib/env", () => ({
  env: {
    get ALLOW_PUBLIC_DEMO() {
      return envState.allowPublicDemo;
    },
  },
}));

// Connect эмитит connection.created — шину событий в юнитах глушим.
const sendEvent = vi.fn();
vi.mock("@/inngest/client", () => ({
  inngest: { send: (...args: unknown[]) => sendEvent(...args) },
  connectionCreated: { event: "pulse/connection.created" },
  syncRequested: { event: "pulse/sync.requested" },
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
          return Promise.resolve(
            hit.map((r) => ({ nangoConnectionId: r.nangoConnectionId })),
          );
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
import {
  connectProvider,
  disconnectProvider,
  requestSync,
  startConnectSession,
} from "@/lib/actions/connections";
import { DEMO_EMAIL } from "@/lib/demo";

// Реальный connectionId, который Nango присвоил бы и вернул клиенту.
const CONN = "nango-conn-abc123";

function signedIn(userId: string, email = `${userId}@indie.dev`) {
  authMock.mockResolvedValue({ user: { id: userId, email } });
  // По умолчанию Nango подтверждает: connection принадлежит этому же юзеру
  // (легитимный connect проходит ownership-verify).
  getNangoConnectionOwner.mockResolvedValue(userId);
}

beforeEach(() => {
  state.rows = [];
  fakeDb = createFakeDb();
  envState.allowPublicDemo = false;
  authMock.mockReset();
  deleteNangoConnection.mockReset();
  deleteNangoConnection.mockResolvedValue(undefined);
  getNangoConnectionOwner.mockReset();
  createNangoSession.mockReset();
  sendEvent.mockReset();
  sendEvent.mockResolvedValue(undefined);
});

describe("startConnectSession — auth-гейт", () => {
  it("без сессии → отказ, session token не минтим", async () => {
    authMock.mockResolvedValue(null);
    const res = await startConnectSession("github");
    expect(res.ok).toBe(false);
    expect(createNangoSession).not.toHaveBeenCalled();
  });

  it("невалидный provider → отказ, session token не минтим", async () => {
    signedIn("user-a");
    const res = await startConnectSession("../evil");
    expect(res.ok).toBe(false);
    expect(createNangoSession).not.toHaveBeenCalled();
  });

  it("в сессии → возвращает token, скоуп по session user.id и провайдеру", async () => {
    signedIn("user-a");
    createNangoSession.mockResolvedValue("sess-token-xyz");
    const res = await startConnectSession("github");
    expect(res).toEqual({ ok: true, token: "sess-token-xyz" });
    expect(createNangoSession).toHaveBeenCalledWith("user-a", "github");
  });
});

describe("connectProvider — auth-гейт", () => {
  it("без сессии → отказ и НИ одной записи в БД", async () => {
    authMock.mockResolvedValue(null);
    const res = await connectProvider("github", CONN);
    expect(res).toEqual({ ok: false, error: expect.any(String) });
    expect(state.rows).toHaveLength(0);
    expect(getNangoConnectionOwner).not.toHaveBeenCalled();
  });

  it("невалидный provider → отказ, без записи", async () => {
    signedIn("user-a");
    const res = await connectProvider("__evil__", CONN);
    expect(res.ok).toBe(false);
    expect(state.rows).toHaveLength(0);
  });

  it("пустой connectionId → отказ до обращения к Nango", async () => {
    signedIn("user-a");
    const res = await connectProvider("github", "");
    expect(res.ok).toBe(false);
    expect(getNangoConnectionOwner).not.toHaveBeenCalled();
    expect(state.rows).toHaveLength(0);
  });
});

describe("connectProvider — ownership-verify (id приходит от клиента)", () => {
  it("connectionId принадлежит ДРУГОМУ end_user → REJECT, 0 записей", async () => {
    signedIn("user-a");
    // Nango отвечает: этот connection принадлежит user-b (владелец НЕ подстроен
    // под текущего юзера). Без сверки end_user.id===userId клиент подсунул бы
    // чужой id и читал чужие данные.
    getNangoConnectionOwner.mockResolvedValue("user-b");

    const res = await connectProvider("github", "conn-of-user-b");

    expect(res.ok).toBe(false);
    expect(state.rows).toHaveLength(0);
  });

  it("свой end_user → accept, пишет строку с РЕАЛЬНЫМ connectionId", async () => {
    signedIn("user-a"); // default owner = user-a
    const res = await connectProvider("github", CONN);
    expect(res).toEqual({ ok: true });
    const rows = state.rows.filter((r) => r.userId === "user-a");
    expect(rows).toHaveLength(1);
    expect(rows[0].nangoConnectionId).toBe(CONN);
    expect(rows[0].status).toBe("active");
    // Владельца спросили именно по провайдеру и клиентскому id.
    expect(getNangoConnectionOwner).toHaveBeenCalledWith("github", CONN);
  });

  it("ошибка verify (Nango недоступен) → REJECT, 0 записей", async () => {
    signedIn("user-a");
    getNangoConnectionOwner.mockRejectedValue(new Error("nango down"));
    const res = await connectProvider("github", CONN);
    expect(res.ok).toBe(false);
    expect(state.rows).toHaveLength(0);
  });
});

describe("connectProvider — идемпотентность (upsert по userId+provider)", () => {
  it("повторный connect того же провайдера → одна строка, не дубль", async () => {
    signedIn("user-a");
    await connectProvider("github", CONN);
    await connectProvider("github", CONN);
    const rows = state.rows.filter(
      (r) => r.userId === "user-a" && r.provider === "github",
    );
    expect(rows).toHaveLength(1);
    expect(rows[0].status).toBe("active");
    expect(rows[0].nangoConnectionId).toBe(CONN);
  });

  it("reconnect после disconnect → та же строка снова active", async () => {
    signedIn("user-a");
    await connectProvider("github", CONN);
    await disconnectProvider("github");
    await connectProvider("github", CONN);
    const rows = state.rows.filter((r) => r.provider === "github");
    expect(rows).toHaveLength(1);
    expect(rows[0].status).toBe("active");
  });
});

describe("connectProvider — бэкфилл-событие только когда нужно", () => {
  it("первое подключение → эмитит connection.created", async () => {
    signedIn("user-a");
    await connectProvider("github", CONN);
    expect(sendEvent).toHaveBeenCalledTimes(1);
    expect(sendEvent).toHaveBeenCalledWith({
      name: "pulse/connection.created",
      data: { userId: "user-a", provider: "github" },
    });
  });

  it("повторный connect уже активной → НЕ эмитит (без лишнего 90-дн бэкфилла)", async () => {
    signedIn("user-a");
    await connectProvider("github", CONN);
    sendEvent.mockClear();
    await connectProvider("github", CONN);
    expect(sendEvent).not.toHaveBeenCalled();
  });

  it("реконнект из disconnected → снова эмитит бэкфилл", async () => {
    signedIn("user-a");
    await connectProvider("github", CONN);
    await disconnectProvider("github");
    sendEvent.mockClear();
    await connectProvider("github", CONN);
    expect(sendEvent).toHaveBeenCalledTimes(1);
  });

  it("сбой шины событий не валит connect (строка уже записана)", async () => {
    signedIn("user-a");
    sendEvent.mockRejectedValueOnce(new Error("inngest down"));
    const res = await connectProvider("stripe", CONN);
    expect(res).toEqual({ ok: true });
    expect(state.rows).toHaveLength(1);
  });
});

describe("requestSync — единая воронка sync.requested", () => {
  it("без сессии → отказ, событие не шлём", async () => {
    authMock.mockResolvedValue(null);
    const res = await requestSync("github");
    expect(res.ok).toBe(false);
    expect(sendEvent).not.toHaveBeenCalled();
  });

  it("невалидный provider → отказ, событие не шлём", async () => {
    signedIn("user-a");
    const res = await requestSync("../evil");
    expect(res.ok).toBe(false);
    expect(sendEvent).not.toHaveBeenCalled();
  });

  it("нет connection у юзера → отказ (нельзя синкать неподключённое)", async () => {
    signedIn("user-a");
    const res = await requestSync("github");
    expect(res.ok).toBe(false);
    expect(sendEvent).not.toHaveBeenCalled();
  });

  it("connection disconnected → отказ (синк только активной)", async () => {
    signedIn("user-a");
    await connectProvider("github", CONN);
    await disconnectProvider("github");
    sendEvent.mockClear();
    const res = await requestSync("github");
    expect(res.ok).toBe(false);
    expect(sendEvent).not.toHaveBeenCalled();
  });

  it("активная connection → эмитит sync.requested, скоуп userId+provider", async () => {
    signedIn("user-a");
    await connectProvider("github", CONN);
    sendEvent.mockClear();
    const res = await requestSync("github");
    expect(res).toEqual({ ok: true });
    expect(sendEvent).toHaveBeenCalledTimes(1);
    expect(sendEvent).toHaveBeenCalledWith({
      name: "pulse/sync.requested",
      data: { userId: "user-a", provider: "github" },
    });
  });

  it("нельзя синкнуть ЧУЖУЮ connection (скоуп по userId)", async () => {
    // Строка активна у user-b; user-a своей github-connection не имеет.
    state.rows.push({
      id: "row-b",
      userId: "user-b",
      provider: "github",
      nangoConnectionId: "conn-of-user-b",
      status: "active",
    });
    signedIn("user-a");
    const res = await requestSync("github");
    expect(res.ok).toBe(false);
    expect(sendEvent).not.toHaveBeenCalled();
  });

  it("сбой шины → ошибка, но экшн не бросает", async () => {
    signedIn("user-a");
    await connectProvider("github", CONN);
    sendEvent.mockClear();
    sendEvent.mockRejectedValueOnce(new Error("inngest down"));
    const res = await requestSync("github");
    expect(res.ok).toBe(false);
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

describe("disconnectProvider — ownership-скоуп по userId", () => {
  it("юзер A не может disconnect connection юзера B", async () => {
    // Строка принадлежит user-b; user-a своей github-connection не имеет.
    state.rows.push({
      id: "row-b",
      userId: "user-b",
      provider: "github",
      nangoConnectionId: "conn-of-user-b",
      status: "active",
    });

    signedIn("user-a");
    const res = await disconnectProvider("github");

    // Ничего не тронуто у user-a → нечего отключать.
    expect(res.ok).toBe(false);
    const bRow = state.rows.find((r) => r.userId === "user-b");
    expect(bRow?.status).toBe("active");
    expect(deleteNangoConnection).not.toHaveBeenCalled();
  });

  it("свою connection disconnect ставит 'disconnected' и отзывает по СОХРАНЁННОМУ id", async () => {
    signedIn("user-a");
    await connectProvider("stripe", CONN);
    const res = await disconnectProvider("stripe");
    expect(res.ok).toBe(true);
    const row = state.rows.find((r) => r.userId === "user-a");
    expect(row?.status).toBe("disconnected");
    // Отзыв на стороне Nango по реальному id из БД, не по вычислению.
    expect(deleteNangoConnection).toHaveBeenCalledWith("stripe", CONN);
  });
});

const DEMO_USER = "demo-user-id";
const READ_ONLY = { ok: false, error: "Demo is read-only." };

function seedDemoConnection(userId: string) {
  state.rows.push({
    id: "row-demo",
    userId,
    provider: "github",
    nangoConnectionId: CONN,
    status: "active",
  });
}

describe("публичное демо — гость не мутирует общий аккаунт", () => {
  beforeEach(() => {
    envState.allowPublicDemo = true;
    signedIn(DEMO_USER, DEMO_EMAIL);
  });

  // Самый острый путь: иначе гость привяжет СВОЙ реальный Stripe/GitHub к общему
  // демо-аккаунту, и его выручку увидят все следующие посетители.
  it("startConnectSession → отказ, session token не минтим", async () => {
    const res = await startConnectSession("github");
    expect(createNangoSession).not.toHaveBeenCalled();
    expect(res).toEqual(READ_ONLY);
  });

  it("connectProvider → отказ, в Nango не ходим и не пишем строку", async () => {
    const res = await connectProvider("github", CONN);
    expect(state.rows).toHaveLength(0);
    expect(getNangoConnectionOwner).not.toHaveBeenCalled();
    expect(sendEvent).not.toHaveBeenCalled();
    expect(res).toEqual(READ_ONLY);
  });

  it("requestSync → отказ, событие не шлём", async () => {
    seedDemoConnection(DEMO_USER);
    const res = await requestSync("github");
    expect(sendEvent).not.toHaveBeenCalled();
    expect(res).toEqual(READ_ONLY);
  });

  it("disconnectProvider → отказ, строка осталась active", async () => {
    seedDemoConnection(DEMO_USER);
    const res = await disconnectProvider("github");
    expect(state.rows[0].status).toBe("active");
    expect(deleteNangoConnection).not.toHaveBeenCalled();
    expect(res).toEqual(READ_ONLY);
  });
});

describe("read-only не задевает всех остальных", () => {
  it("публичное демо + обычный юзер → connect проходит", async () => {
    envState.allowPublicDemo = true;
    signedIn("user-a");
    const res = await connectProvider("github", CONN);
    expect(res).toEqual({ ok: true });
    expect(state.rows).toHaveLength(1);
    expect(state.rows[0].status).toBe("active");
  });

  it("флаг выключен + demo-аккаунт → connect и disconnect проходят", async () => {
    signedIn(DEMO_USER, DEMO_EMAIL);
    const connected = await connectProvider("github", CONN);
    expect(connected).toEqual({ ok: true });
    expect(state.rows).toHaveLength(1);

    const disconnected = await disconnectProvider("github");
    expect(disconnected).toEqual({ ok: true });
    expect(state.rows[0].status).toBe("disconnected");
  });

  it("флаг выключен + demo-аккаунт → sync и session token проходят", async () => {
    signedIn(DEMO_USER, DEMO_EMAIL);
    seedDemoConnection(DEMO_USER);
    createNangoSession.mockResolvedValue("sess-token-xyz");

    expect(await requestSync("github")).toEqual({ ok: true });
    expect(sendEvent).toHaveBeenCalledTimes(1);
    expect(await startConnectSession("github")).toEqual({
      ok: true,
      token: "sess-token-xyz",
    });
  });
});
