import { getTableColumns } from "drizzle-orm";
import { beforeEach, describe, expect, it, vi } from "vitest";

import { users } from "@/db/schema";

// eq → простой предикат: fake-db реально фильтрует по нему. Тогда disproof
// ownership-скоупа настоящий (убрать eq(userId) → патч заденет чужую строку).
vi.mock("drizzle-orm", async (orig) => {
  const actual = await orig<typeof import("drizzle-orm")>();
  return {
    ...actual,
    eq: (col: unknown, val: unknown) => ({ __eq: true, col, val }),
    and: (...preds: unknown[]) => ({ __and: true, preds }),
  };
});

vi.mock("next/cache", () => ({ revalidatePath: vi.fn() }));

const cookieSet = vi.fn();
vi.mock("next/headers", () => ({
  cookies: () => Promise.resolve({ set: (...a: unknown[]) => cookieSet(...a) }),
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

type Row = Record<string, unknown>;
const state: { rows: Row[] } = { rows: [] };
const colKey = new Map<unknown, string>(
  Object.entries(getTableColumns(users)).map(([k, col]) => [col, k]),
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
        from: () => builder,
        where: (c: unknown) => {
          cond = c;
          return {
            limit: () =>
              Promise.resolve(state.rows.filter((r) => matches(cond, r))),
          };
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
          const hit = state.rows.filter((r) => matches(cond, r));
          hit.forEach((r) => Object.assign(r, patch));
          return Promise.resolve();
        },
      };
      return builder;
    },
  };
}

let fakeDb: ReturnType<typeof createFakeDb>;
vi.mock("@/lib/db", () => ({
  db: new Proxy({}, { get: (_t, prop) => (fakeDb as any)[prop] }),
}));

import { updateAccent, updateProfile } from "@/lib/actions/settings";
import { DEMO_EMAIL } from "@/lib/demo";

beforeEach(() => {
  state.rows = [];
  fakeDb = createFakeDb();
  envState.allowPublicDemo = false;
  authMock.mockReset();
  cookieSet.mockReset();
});

function seedUsers() {
  state.rows.push({ id: "user-a", name: "Old A", email: "a@x.dev" });
  state.rows.push({ id: "user-b", name: "Old B", email: "b@x.dev" });
  state.rows.push({
    id: "demo-user-id",
    name: "Demo Maker",
    email: DEMO_EMAIL,
  });
}

function signedInAsDemo() {
  authMock.mockResolvedValue({
    user: { id: "demo-user-id", email: DEMO_EMAIL },
  });
}

describe("updateProfile — auth-гейт", () => {
  it("без сессии → отказ, ни одной записи", async () => {
    seedUsers();
    authMock.mockResolvedValue(null);
    const res = await updateProfile({ name: "New Name" });
    expect(res.ok).toBe(false);
    expect(state.rows.find((r) => r.id === "user-a")?.name).toBe("Old A");
  });
});

describe("updateProfile — серверная валидация (клиент обойдён)", () => {
  it("пустое имя отбивается СЕРВЕРОМ, профиль не меняется", async () => {
    seedUsers();
    authMock.mockResolvedValue({ user: { id: "user-a" } });
    const res = await updateProfile({ name: "" });
    expect(res.ok).toBe(false);
    // Ключевой disproof: сервер сам отбил невалидное, БД не тронута.
    expect(state.rows.find((r) => r.id === "user-a")?.name).toBe("Old A");
  });

  it("слишком длинное имя отбивается сервером", async () => {
    seedUsers();
    authMock.mockResolvedValue({ user: { id: "user-a" } });
    const res = await updateProfile({ name: "a".repeat(200) });
    expect(res.ok).toBe(false);
    expect(state.rows.find((r) => r.id === "user-a")?.name).toBe("Old A");
  });

  it("не-объект / отсутствующее поле → отказ, без записи", async () => {
    seedUsers();
    authMock.mockResolvedValue({ user: { id: "user-a" } });
    const res = await updateProfile({ nope: 1 });
    expect(res.ok).toBe(false);
    expect(state.rows.find((r) => r.id === "user-a")?.name).toBe("Old A");
  });
});

describe("updateProfile — успех и скоуп по userId", () => {
  it("валидное имя пишется ТОЛЬКО в строку текущего юзера", async () => {
    seedUsers();
    authMock.mockResolvedValue({ user: { id: "user-a" } });
    const res = await updateProfile({ name: "  Ada  " });
    expect(res).toEqual({ ok: true });
    // Тримнуто и записано только user-a; user-b не тронут.
    expect(state.rows.find((r) => r.id === "user-a")?.name).toBe("Ada");
    expect(state.rows.find((r) => r.id === "user-b")?.name).toBe("Old B");
  });
});

describe("updateProfile — публичное демо", () => {
  it("гость демо не переименует общий аккаунт", async () => {
    seedUsers();
    envState.allowPublicDemo = true;
    signedInAsDemo();
    const res = await updateProfile({ name: "Pwned" });
    expect(state.rows.find((r) => r.id === "demo-user-id")?.name).toBe(
      "Demo Maker",
    );
    expect(res).toEqual({ ok: false, error: "Demo is read-only." });
  });

  it("публичное демо + обычный юзер → имя пишется", async () => {
    seedUsers();
    envState.allowPublicDemo = true;
    authMock.mockResolvedValue({ user: { id: "user-a", email: "a@x.dev" } });
    const res = await updateProfile({ name: "Ada" });
    expect(res).toEqual({ ok: true });
    expect(state.rows.find((r) => r.id === "user-a")?.name).toBe("Ada");
  });

  // Вне публичного деплоя demo-аккаунт мутабельный: на нём стоят локальная
  // разработка и браузерные тесты.
  it("флаг выключен + demo-аккаунт → имя пишется", async () => {
    seedUsers();
    signedInAsDemo();
    const res = await updateProfile({ name: "Demo Renamed" });
    expect(res).toEqual({ ok: true });
    expect(state.rows.find((r) => r.id === "demo-user-id")?.name).toBe(
      "Demo Renamed",
    );
  });
});

describe("updateAccent", () => {
  it("без сессии → отказ, cookie не ставим", async () => {
    authMock.mockResolvedValue(null);
    const res = await updateAccent("blue");
    expect(res.ok).toBe(false);
    expect(cookieSet).not.toHaveBeenCalled();
  });

  it("неизвестный акцент → отказ, cookie не ставим", async () => {
    authMock.mockResolvedValue({ user: { id: "user-a" } });
    const res = await updateAccent("../evil");
    expect(res.ok).toBe(false);
    expect(cookieSet).not.toHaveBeenCalled();
  });

  it("валидный акцент → ставит cookie", async () => {
    authMock.mockResolvedValue({ user: { id: "user-a" } });
    const res = await updateAccent("violet");
    expect(res).toEqual({ ok: true });
    expect(cookieSet).toHaveBeenCalledWith(
      "pulse_accent",
      "violet",
      expect.objectContaining({ path: "/" }),
    );
  });

  // Акцент лежит в cookie — он свой у каждого браузера, гостям друг друга не портит.
  it("на публичном демо остаётся доступным гостю", async () => {
    envState.allowPublicDemo = true;
    signedInAsDemo();
    const res = await updateAccent("violet");
    expect(res).toEqual({ ok: true });
    expect(cookieSet).toHaveBeenCalledWith(
      "pulse_accent",
      "violet",
      expect.objectContaining({ path: "/" }),
    );
  });
});
