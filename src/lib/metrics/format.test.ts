import { describe, expect, it } from "vitest";

import { formatMetricValue } from "@/lib/metrics/format";

describe("formatMetricValue — деньги", () => {
  it("USD с символом, группировкой и 2 знаками", () => {
    expect(formatMetricValue("revenue", "4231.5", "usd")).toBe("$4,231.50");
    expect(formatMetricValue("mrr", "3353.64", "usd")).toBe("$3,353.64");
  });

  it("неизвестная валюта → суффикс кодом", () => {
    expect(formatMetricValue("revenue", "1200.00", "cad")).toBe("1,200.00 CAD");
  });

  it("отрицательное значение сохраняет знак", () => {
    expect(formatMetricValue("net_revenue", "-58.9", "usd")).toBe("-$58.90");
  });

  it("numeric(20,2)-форма '519.00' не теряет точность", () => {
    expect(formatMetricValue("revenue", "1000000.00", "eur")).toBe(
      "€1,000,000.00",
    );
  });
});

describe("formatMetricValue — счётчики", () => {
  it("stars/downloads: целое с группировкой, без валюты", () => {
    expect(formatMetricValue("stars", "519.00", null)).toBe("519");
    expect(formatMetricValue("downloads", "37227.00", null)).toBe("37,227");
  });

  it("дробная часть счётчика (.00 из numeric) отбрасывается", () => {
    expect(formatMetricValue("followers", "1200.00", null)).toBe("1,200");
  });
});
