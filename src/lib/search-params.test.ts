import { describe, expect, it } from "vitest";

import {
  DASHBOARD_DEFAULTS,
  DEFAULT_PAGE_SIZE,
  METRICS_DEFAULTS,
  dashboardParamsToSearchParams,
  metricsParamsToSearchParams,
  parseDashboardParams,
  parseMetricsParams,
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

describe("parseDashboardParams — ВРАЖДЕБНЫЙ ввод", () => {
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

describe("parseMetricsParams — чистый ввод", () => {
  it("round-trip валидных значений", () => {
    const parsed = parseMetricsParams({
      from: "2026-01-01",
      to: "2026-03-01",
      providers: "stripe,github",
      metrics: "mrr,revenue",
      search: "usd",
      sort: "value",
      order: "asc",
      page: "3",
      pageSize: "50",
    });
    expect(parsed).toEqual({
      from: "2026-01-01",
      to: "2026-03-01",
      providers: ["stripe", "github"],
      metrics: ["mrr", "revenue"],
      search: "usd",
      sort: "value",
      order: "asc",
      page: 3,
      pageSize: 50,
    });
  });

  it("пустой ввод → полные дефолты (pageSize 25)", () => {
    expect(parseMetricsParams({})).toEqual(METRICS_DEFAULTS);
    expect(parseMetricsParams({}).pageSize).toBe(DEFAULT_PAGE_SIZE);
  });
});

describe("parseMetricsParams — ВРАЖДЕБНЫЙ ввод", () => {
  it("битые ключи → безопасный дефолт, pageSize КЛАМПИТСЯ к потолку, не 500", () => {
    const parsed = parseMetricsParams({
      page: "-3",
      sort: "../",
      providers: ";DROP",
      metrics: "evil,mrr,mrr",
      pageSize: "99999",
      order: "sideways",
      from: "garbage",
      to: "2026-13-40",
      search: "z".repeat(4000),
    });
    expect(parsed.page).toBe(1);
    expect(parsed.sort).toBe("date");
    expect(parsed.order).toBe("desc");
    expect(parsed.providers).toEqual([]);
    expect(parsed.metrics).toEqual(["mrr"]); // валидное остаётся, дубль схлопнут
    expect(parsed.pageSize).toBe(100); // кламп к потолку, НЕ дефолт, НЕ 99999
    expect(parsed.from).toBeUndefined();
    expect(parsed.to).toBeUndefined();
    expect(parsed.search.length).toBeLessThanOrEqual(100);
  });

  it("pageSize: отрицательный/нечисловой → дефолт; в пределах → как есть", () => {
    expect(parseMetricsParams({ pageSize: "-5" }).pageSize).toBe(DEFAULT_PAGE_SIZE);
    expect(parseMetricsParams({ pageSize: "abc" }).pageSize).toBe(DEFAULT_PAGE_SIZE);
    expect(parseMetricsParams({ pageSize: "0" }).pageSize).toBe(DEFAULT_PAGE_SIZE);
    expect(parseMetricsParams({ pageSize: "10" }).pageSize).toBe(10);
    expect(parseMetricsParams({ pageSize: "101" }).pageSize).toBe(100);
  });

  it("никогда не бросает на произвольном мусоре", () => {
    const junk: Array<Record<string, string | string[] | undefined>> = [
      { pageSize: "", page: "", metrics: ",,," },
      { pageSize: "NaN", providers: "", sort: "" },
      { metrics: "0", pageSize: "Infinity" },
    ];
    for (const raw of junk) {
      expect(() => parseMetricsParams(raw)).not.toThrow();
    }
  });

  it("повтор ключа (array) → берётся первое значение", () => {
    const parsed = parseMetricsParams({
      pageSize: ["50", "нет"],
      sort: ["value", "date"],
    });
    expect(parsed.pageSize).toBe(50);
    expect(parsed.sort).toBe("value");
  });
});

describe("metricsParamsToSearchParams — каноничная сериализация", () => {
  it("пишет только не-дефолтные значения (pageSize 25 не пишется)", () => {
    const sp = metricsParamsToSearchParams({
      providers: ["stripe"],
      metrics: ["mrr"],
      sort: "value",
      page: 2,
      pageSize: 25,
    });
    expect(sp.toString()).toBe("providers=stripe&metrics=mrr&sort=value&page=2");
  });

  it("не-дефолтный pageSize попадает в URL", () => {
    const sp = metricsParamsToSearchParams({ pageSize: 50 });
    expect(sp.toString()).toBe("pageSize=50");
  });

  it("parse ∘ serialize идемпотентен", () => {
    const state = parseMetricsParams({
      metrics: "mrr,stars",
      pageSize: "50",
      order: "asc",
    });
    const roundTripped = parseMetricsParams(
      Object.fromEntries(metricsParamsToSearchParams(state)),
    );
    expect(roundTripped).toEqual(state);
  });
});
