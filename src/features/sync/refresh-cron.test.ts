import { InngestTestEngine } from "@inngest/test";
import { getTableColumns } from "drizzle-orm";
import { beforeEach, describe, expect, it, vi } from "vitest";

import { connections } from "@/db/schema";
import { DEMO_EMAIL } from "@/lib/demo";

vi.mock("drizzle-orm", async (orig) => {
  const actual = await orig<typeof import("drizzle-orm")>();
  return {
    ...actual,
    eq: (col: unknown, val: unknown) => ({ __eq: true, col, val }),
    and: (...preds: unknown[]) => ({ __and: true, preds }),
  };
});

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
  Object.entries(getTableColumns(connections)).map(([k, col]) => [col, k]),
);

function matches(cond: any, row: Row): boolean {
  if (cond?.__and) return cond.preds.every((p: any) => matches(p, row));
  if (cond?.__eq) return row[colKey.get(cond.col)!] === cond.val;
  return true;
}

const fakeDb = {
  select: () => ({
    from: () => ({
      innerJoin: () => ({
        where: (cond: unknown) =>
          Promise.resolve(
            state.rows
              .filter((row) => matches(cond, row))
              .map((row) => ({ userId: row.userId, email: row.email })),
          ),
      }),
    }),
  }),
};

vi.mock("@/lib/db", () => ({
  db: new Proxy(
    {},
    { get: (_t, prop) => (fakeDb as Record<string | symbol, unknown>)[prop] },
  ),
}));

vi.mock("@/lib/nango", () => ({
  nangoProxy: vi.fn(),
  deleteNangoConnection: vi.fn(),
}));

import { refreshStripe } from "./functions";

const demoRow = {
  userId: "demo-user-id",
  email: DEMO_EMAIL,
  provider: "stripe",
  status: "active",
};
const makerRow = {
  userId: "maker-user-id",
  email: "maker@example.com",
  provider: "stripe",
  status: "active",
};

const sendEventStub = { id: "emit-sync", handler: () => ({ ids: [] }) };

const newRun = () =>
  new InngestTestEngine({
    function: refreshStripe,
    events: [{ name: "inngest/scheduled.timer" }],
    steps: [sendEventStub],
  });

function sentEvents(ctx: {
  step: { sendEvent: unknown };
}): { name: string; data: { userId: string; provider: string } }[][] {
  return (
    ctx.step.sendEvent as unknown as {
      mock: {
        calls: [
          string,
          { name: string; data: { userId: string; provider: string } }[],
        ][];
      };
    }
  ).mock.calls.map(([, events]) => events);
}

beforeEach(() => {
  envState.allowPublicDemo = false;
  state.rows = [];
});

describe("refresh-cron: демо-аккаунт на публичном демо", () => {
  it("флаг включён → эмитит обычного юзера и пропускает демо", async () => {
    envState.allowPublicDemo = true;
    state.rows = [demoRow, makerRow];

    const { result, ctx } = await newRun().execute();

    expect(result).toEqual({ emitted: 1 });
    expect(sentEvents(ctx)).toEqual([
      [
        {
          name: "pulse/sync.requested",
          data: { userId: "maker-user-id", provider: "stripe" },
        },
      ],
    ]);
  });

  it("флаг включён и активен только демо → ни одного события", async () => {
    envState.allowPublicDemo = true;
    state.rows = [demoRow];

    const { result, ctx } = await newRun().execute();

    expect(result).toEqual({ emitted: 0 });
    expect(sentEvents(ctx)).toEqual([]);
  });

  it("флаг выключен → демо синкается как обычный аккаунт", async () => {
    state.rows = [demoRow, makerRow];

    const { result, ctx } = await newRun().execute();

    expect(result).toEqual({ emitted: 2 });
    expect(sentEvents(ctx)[0].map((e) => e.data.userId)).toEqual([
      "demo-user-id",
      "maker-user-id",
    ]);
  });

  it("обычный юзер эмитится при любом положении флага", async () => {
    state.rows = [makerRow];

    const off = await newRun().execute();
    expect(off.result).toEqual({ emitted: 1 });

    envState.allowPublicDemo = true;
    const on = await newRun().execute();
    expect(on.result).toEqual({ emitted: 1 });
    expect(sentEvents(on.ctx)[0][0].data.userId).toBe("maker-user-id");
  });

  it("неактивная connection демо-юзера не эмитится и при выключенном флаге", async () => {
    state.rows = [{ ...demoRow, status: "disconnected" }, makerRow];

    const { result } = await newRun().execute();

    expect(result).toEqual({ emitted: 1 });
  });
});
