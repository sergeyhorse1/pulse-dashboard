import { describe, expect, it } from "vitest";

import {
  computeKpi,
  formatKpiDelta,
  formatKpiValue,
  type SnapshotRow,
} from "@/lib/dashboard/kpi";

function row(
  metric: SnapshotRow["metric"],
  date: string,
  value: string,
  currency: string | null = null,
  provider: SnapshotRow["provider"] = "stripe",
): SnapshotRow {
  return { provider, metric, date, value, currency };
}

describe("computeKpi — свёртка LATEST (уровень: MRR/stars)", () => {
  it("MRR берёт значение последнего дня периода, дельта к последнему дню прошлого", () => {
    const current = [
      row("mrr", "2026-06-01", "4000.00", "usd"),
      row("mrr", "2026-06-30", "4200.00", "usd"),
    ];
    const previous = [row("mrr", "2026-05-31", "4000.00", "usd")];
    const kpi = computeKpi("mrr", current, previous);
    expect(kpi.value).toBe(BigInt(420000)); // minor units
    expect(kpi.deltaAbs).toBe(BigInt(20000));
    expect(kpi.deltaPct).toBe(5);
    expect(kpi.direction).toBe("up");
    expect(formatKpiValue(kpi)).toBe("$4,200.00");
    expect(formatKpiDelta(kpi)).toBe("+5.0%");
  });

  it('счётчик из numeric(20,2) приходит как "N.00" — берём целую часть, не throw', () => {
    // Регресс: БД-колонка numeric(20,2) отдаёт stars/downloads как "519.00".
    const kpi = computeKpi(
      "stars",
      [row("stars", "2026-06-20", "519.00")],
      [row("stars", "2026-05-20", "500.00")],
    );
    expect(kpi.value).toBe(BigInt(519));
    expect(kpi.deltaAbs).toBe(BigInt(19));
    expect(formatKpiValue(kpi)).toBe("519");
  });

  it("stars — счётчик без валюты, latest, падение → down", () => {
    const kpi = computeKpi(
      "stars",
      [row("stars", "2026-06-10", "560"), row("stars", "2026-06-20", "540")],
      [row("stars", "2026-05-20", "600")],
    );
    expect(kpi.value).toBe(BigInt(540));
    expect(kpi.direction).toBe("down");
    expect(formatKpiValue(kpi)).toBe("540");
    expect(formatKpiDelta(kpi)).toBe("−10.0%");
  });
});

describe("computeKpi — свёртка SUM (поток: revenue/downloads)", () => {
  it("revenue суммирует период, дельта к сумме прошлого периода", () => {
    const current = [
      row("revenue", "2026-06-01", "100.00", "usd"),
      row("revenue", "2026-06-02", "50.50", "usd"),
    ];
    const previous = [row("revenue", "2026-05-30", "120.00", "usd")];
    const kpi = computeKpi("revenue", current, previous);
    expect(kpi.value).toBe(BigInt(15050));
    expect(kpi.deltaAbs).toBe(BigInt(3050));
    expect(kpi.direction).toBe("up");
    expect(formatKpiValue(kpi)).toBe("$150.50");
  });

  it("downloads — счётчик, группировка разрядов", () => {
    const kpi = computeKpi(
      "downloads",
      [
        row("downloads", "2026-06-01", "1200"),
        row("downloads", "2026-06-02", "800"),
      ],
      [],
    );
    expect(kpi.value).toBe(BigInt(2000));
    expect(formatKpiValue(kpi)).toBe("2,000");
    expect(kpi.deltaPct).toBeNull(); // нет базы
    expect(formatKpiDelta(kpi)).toBe("—");
  });
});

describe("computeKpi — валюты НЕ смешиваются (per-currency)", () => {
  it("доминирующая валюта агрегируется отдельно, не суммируется с другой", () => {
    const current = [
      row("revenue", "2026-06-01", "100.00", "usd"),
      row("revenue", "2026-06-01", "40.00", "eur"),
      row("revenue", "2026-06-02", "30.00", "eur"),
    ];
    const kpi = computeKpi("revenue", current, []);
    // usd=10000 minor доминирует над eur=7000; значение — ТОЛЬКО usd, не 17000.
    expect(kpi.currency).toBe("usd");
    expect(kpi.value).toBe(BigInt(10000));
    expect(kpi.value).not.toBe(BigInt(17000));
  });

  it("дельта считается в рамках доминирующей валюты", () => {
    const current = [row("revenue", "2026-06-01", "200.00", "usd")];
    const previous = [
      row("revenue", "2026-05-01", "100.00", "usd"),
      row("revenue", "2026-05-01", "9999.00", "eur"), // чужая валюта не влияет
    ];
    const kpi = computeKpi("revenue", current, previous);
    expect(kpi.currency).toBe("usd");
    expect(kpi.deltaAbs).toBe(BigInt(10000));
    expect(kpi.deltaPct).toBe(100);
  });
});

describe("computeKpi — устойчивость", () => {
  it("игнорирует строки других метрик", () => {
    const kpi = computeKpi(
      "revenue",
      [
        row("revenue", "2026-06-01", "100.00", "usd"),
        row("mrr", "2026-06-01", "9999.00", "usd"),
        row("stars", "2026-06-01", "500"),
      ],
      [],
    );
    expect(kpi.value).toBe(BigInt(10000));
  });

  it("пустой период → 0, flat, дельта null", () => {
    const kpi = computeKpi("revenue", [], []);
    expect(kpi.value).toBe(BigInt(0));
    expect(kpi.direction).toBe("flat");
    expect(kpi.deltaPct).toBeNull();
  });
});

describe("formatKpiValue — отрицательные и крупные суммы", () => {
  it("отрицательная сумма денег", () => {
    const kpi = computeKpi(
      "revenue",
      [row("revenue", "2026-06-01", "-1234.50", "usd")],
      [],
    );
    expect(formatKpiValue(kpi)).toBe("-$1,234.50");
  });

  it("крупная сумма без потери точности (BigInt-путь)", () => {
    const kpi = computeKpi(
      "revenue",
      [row("revenue", "2026-06-01", "9999999999.99", "usd")],
      [],
    );
    expect(formatKpiValue(kpi)).toBe("$9,999,999,999.99");
  });
});
