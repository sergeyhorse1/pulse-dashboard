import { describe, expect, it } from "vitest";

import {
  DASHBOARD_DEFAULTS,
  dashboardParamsToSearchParams,
  parseDashboardParams,
} from "@/lib/search-params";

describe("parseDashboardParams — чистый ввод", () => {
  it("round-trip валидных значений", () => {
    const parsed = parseDashboardParams({
      from: "2026-01-01",
      to: "2026-03-01",
      providers: "stripe,github",
      sort: "value",
      order: "asc",
      search: "mrr",
      page: "3",
    });
    expect(parsed).toEqual({
      from: "2026-01-01",
      to: "2026-03-01",
      providers: ["stripe", "github"],
      sort: "value",
      order: "asc",
      search: "mrr",
      page: 3,
    });
  });

  it("пустой ввод → полные дефолты", () => {
    expect(parseDashboardParams({})).toEqual(DASHBOARD_DEFAULTS);
  });
});

describe("parseDashboardParams — ВРАЖДЕБНЫЙ ввод (N3)", () => {
  it("битые значения по всем ключам → безопасный дефолт, не краш", () => {
    const parsed = parseDashboardParams({
      from: "garbage",
      to: "2026-13-99",
      providers: ";DROP TABLE users;--",
      sort: "../../etc/passwd",
      order: "SIDEWAYS",
      page: "-3",
      search: "x".repeat(5000),
    });
    expect(parsed.from).toBeUndefined();
    expect(parsed.to).toBeUndefined();
    expect(parsed.providers).toEqual([]);
    expect(parsed.sort).toBe("date");
    expect(parsed.order).toBe("desc");
    expect(parsed.page).toBe(1);
    expect(parsed.search.length).toBeLessThanOrEqual(100);
  });

  it("лишние/типо-битые ключи игнорируются", () => {
    const parsed = parseDashboardParams({
      From: "2026-01-01", // wrong case
      provider: "stripe", // typo (без s)
      __proto__: "polluted",
      foo: "bar",
    } as Record<string, string>);
    expect(parsed).toEqual(DASHBOARD_DEFAULTS);
  });

  it("providers: невалидные отсеиваются, дубли схлопываются, валидные остаются", () => {
    const parsed = parseDashboardParams({
      providers: "stripe,evil,stripe,github,,twitter,DROP",
    });
    expect(parsed.providers).toEqual(["stripe", "github", "twitter"]);
  });

  it("повтор ключа (array) → берётся первое значение, не краш", () => {
    const parsed = parseDashboardParams({
      sort: ["value", "date"],
      page: ["7", "нет"],
    });
    expect(parsed.sort).toBe("value");
    expect(parsed.page).toBe(7);
  });

  it("page: нечисловой → 1; дробный/огромный отсекается", () => {
    expect(parseDashboardParams({ page: "abc" }).page).toBe(1);
    expect(parseDashboardParams({ page: "2.5" }).page).toBe(1);
    expect(parseDashboardParams({ page: "999999999" }).page).toBe(1);
  });

  it("никогда не бросает на произвольном мусоре", () => {
    const junk: Array<Record<string, string | string[] | undefined>> = [
      { from: "", to: "", providers: "", sort: "", order: "", page: "" },
      { page: "NaN", providers: ",,,," },
      { sort: "0", order: "1" },
    ];
    for (const raw of junk) {
      expect(() => parseDashboardParams(raw)).not.toThrow();
    }
  });
});

describe("dashboardParamsToSearchParams — каноничная сериализация", () => {
  it("пишет только не-дефолтные значения", () => {
    const sp = dashboardParamsToSearchParams({
      providers: ["stripe"],
      sort: "value",
      page: 2,
    });
    expect(sp.toString()).toBe("providers=stripe&sort=value&page=2");
  });

  it("дефолты не попадают в URL", () => {
    const sp = dashboardParamsToSearchParams(DASHBOARD_DEFAULTS);
    expect(sp.toString()).toBe("");
  });

  it("parse ∘ serialize идемпотентен на валидном состоянии", () => {
    const state = parseDashboardParams({
      from: "2026-01-01",
      providers: "github,npm",
      order: "asc",
    });
    const roundTripped = parseDashboardParams(
      Object.fromEntries(dashboardParamsToSearchParams(state)),
    );
    expect(roundTripped).toEqual(state);
  });
});
