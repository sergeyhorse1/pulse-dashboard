import { describe, expect, it } from "vitest";

import { revenueByDay, revenueByProvider } from "@/lib/dashboard/charts";
import type { SnapshotRow } from "@/lib/dashboard/kpi";

function rev(
  date: string,
  value: string,
  currency: string | null = "usd",
  provider: SnapshotRow["provider"] = "stripe",
): SnapshotRow {
  return { provider, metric: "revenue", date, value, currency };
}

describe("revenueByDay", () => {
  it("заполняет пропуски нулём — непрерывная ось для area", () => {
    const rows = [rev("2026-06-01", "100.00"), rev("2026-06-03", "50.00")];
    const { series, currency } = revenueByDay(rows, [
      "2026-06-01",
      "2026-06-02",
      "2026-06-03",
    ]);
    expect(currency).toBe("usd");
    expect(series).toEqual([
      { date: "2026-06-01", revenue: 100 },
      { date: "2026-06-02", revenue: 0 },
      { date: "2026-06-03", revenue: 50 },
    ]);
  });

  it("суммирует только доминирующую валюту, чужую игнорирует", () => {
    const rows = [
      rev("2026-06-01", "100.00", "usd"),
      rev("2026-06-01", "9.00", "eur"),
    ];
    const { series, currency } = revenueByDay(rows, ["2026-06-01"]);
    expect(currency).toBe("usd"); // usd доминирует; eur не суммируется
    expect(series[0].revenue).toBe(100);
  });

  it("несколько провайдеров в один день складываются", () => {
    const rows = [
      rev("2026-06-01", "100.00", "usd", "stripe"),
      rev("2026-06-01", "40.00", "usd", "gumroad"),
    ];
    const { series } = revenueByDay(rows, ["2026-06-01"]);
    expect(series[0].revenue).toBe(140);
  });
});

describe("revenueByProvider", () => {
  it("разбивка по провайдерам, сортировка по убыванию, нулевые отброшены", () => {
    const rows = [
      rev("2026-06-01", "100.00", "usd", "stripe"),
      rev("2026-06-02", "50.00", "usd", "stripe"),
      rev("2026-06-01", "40.00", "usd", "gumroad"),
    ];
    const { slices, currency } = revenueByProvider(rows);
    expect(currency).toBe("usd");
    expect(slices.map((s) => s.provider)).toEqual(["stripe", "gumroad"]);
    expect(slices[0].value).toBe(150);
    expect(slices[1].value).toBe(40);
    expect(slices[0].fill).toMatch(/^var\(--chart-\d\)$/);
  });

  it("не-revenue строки не влияют", () => {
    const rows: SnapshotRow[] = [
      rev("2026-06-01", "100.00", "usd", "stripe"),
      {
        provider: "github",
        metric: "stars",
        date: "2026-06-01",
        value: "500",
        currency: null,
      },
    ];
    const { slices } = revenueByProvider(rows);
    expect(slices).toHaveLength(1);
    expect(slices[0].provider).toBe("stripe");
  });
});
