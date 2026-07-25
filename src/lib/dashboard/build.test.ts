import { describe, expect, it } from "vitest";

import { KPI_METRICS, buildDashboard } from "@/lib/dashboard/build";
import type { SnapshotRow } from "@/lib/dashboard/kpi";
import { resolvePeriod } from "@/lib/dashboard/period";

const period = resolvePeriod(
  { from: "2026-07-01", to: "2026-07-03" },
  new Date("2026-07-03T12:00:00Z"),
);

function row(overrides: Partial<SnapshotRow> = {}): SnapshotRow {
  return {
    provider: "stripe",
    metric: "revenue",
    date: "2026-07-02",
    value: "100.00",
    currency: "usd",
    ...overrides,
  };
}

describe("buildDashboard — нарезка окон", () => {
  it("строки предыдущего окна идут в базу delta, а не в текущее значение", () => {
    const data = buildDashboard(
      [
        row({ date: "2026-07-02", value: "100.00" }),
        row({ date: period.prevTo, value: "40.00" }),
      ],
      period,
    );

    const revenue = data.kpis.find((k) => k.metric === "revenue")!;
    expect(revenue.value).toBe(BigInt(10000));
    expect(revenue.deltaAbs).toBe(BigInt(6000));
    expect(revenue.direction).toBe("up");
  });

  it("строки вне обоих окон игнорируются", () => {
    const data = buildDashboard(
      [
        row({ date: "2026-07-02", value: "100.00" }),
        row({ date: "2026-08-15", value: "999.00" }),
        row({ date: "2025-01-01", value: "999.00" }),
      ],
      period,
    );

    const revenue = data.kpis.find((k) => k.metric === "revenue")!;
    expect(revenue.value).toBe(BigInt(10000));
  });
});

describe("buildDashboard — форма модели", () => {
  it("отдаёт KPI на каждую карточку дашборда и ось графика по дням периода", () => {
    const data = buildDashboard([row()], period);

    expect(data.kpis.map((k) => k.metric)).toEqual([...KPI_METRICS]);
    expect(data.period).toEqual(period);
    expect(data.revenueSeries.series.map((p) => p.date)).toEqual([
      "2026-07-01",
      "2026-07-02",
      "2026-07-03",
    ]);
  });

  it("пустой вход не роняет свёртку: нулевые KPI, ряд из нулей, пустой донат", () => {
    const data = buildDashboard([], period);

    expect(data.kpis).toHaveLength(KPI_METRICS.length);
    for (const kpi of data.kpis) {
      expect(kpi.value).toBe(BigInt(0));
      expect(kpi.direction).toBe("flat");
    }
    expect(data.revenueSeries.series.every((p) => p.revenue === 0)).toBe(true);
    expect(data.providerBreakdown.slices).toHaveLength(0);
  });

  it("разбивка по провайдерам считается по строкам текущего окна", () => {
    const data = buildDashboard(
      [
        row({ provider: "stripe", value: "100.00" }),
        row({ provider: "gumroad", value: "25.00" }),
        row({ provider: "gumroad", date: period.prevTo, value: "500.00" }),
      ],
      period,
    );

    const byProvider = Object.fromEntries(
      data.providerBreakdown.slices.map((s) => [s.provider, s.value]),
    );
    expect(byProvider).toEqual({ stripe: 100, gumroad: 25 });
  });
});
