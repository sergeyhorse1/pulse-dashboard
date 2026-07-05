import { describe, expect, it } from "vitest";

import { enumerateDays, resolvePeriod } from "@/lib/dashboard/period";
import { parseDashboardParams } from "@/lib/search-params";

const NOW = new Date("2026-07-05T14:30:00Z");

describe("resolvePeriod — дефолты и предыдущее окно", () => {
  it("пустые параметры → последние 30 дней в UTC + равное предыдущее окно", () => {
    const p = resolvePeriod({}, NOW);
    expect(p.to).toBe("2026-07-05");
    expect(p.from).toBe("2026-06-06");
    expect(p.days).toBe(30);
    expect(p.prevTo).toBe("2026-06-05");
    expect(p.prevFrom).toBe("2026-05-07");
  });

  it("явный диапазон уважается, предыдущее окно той же длины примыкает слева", () => {
    const p = resolvePeriod({ from: "2026-06-01", to: "2026-06-10" }, NOW);
    expect(p.days).toBe(10);
    expect(p.prevTo).toBe("2026-05-31");
    expect(p.prevFrom).toBe("2026-05-22");
  });

  it("только from → to достраивается на 30 дней вперёд", () => {
    const p = resolvePeriod({ from: "2026-06-01" }, NOW);
    expect(p.from).toBe("2026-06-01");
    expect(p.to).toBe("2026-06-30");
  });

  it("только to → from достраивается на 30 дней назад", () => {
    const p = resolvePeriod({ to: "2026-06-30" }, NOW);
    expect(p.to).toBe("2026-06-30");
    expect(p.from).toBe("2026-06-01");
  });

  it("перевёрнутый диапазон (from > to) разворачивается, не роняется", () => {
    const p = resolvePeriod({ from: "2026-06-30", to: "2026-06-01" }, NOW);
    expect(p.from).toBe("2026-06-01");
    expect(p.to).toBe("2026-06-30");
  });
});

describe("resolvePeriod — недоверенный ввод из URL (сквозь zod-парсинг)", () => {
  it("битые from/to/providers → безопасный дефолтный период, не throw", () => {
    const params = parseDashboardParams({
      from: "garbage",
      to: ";DROP",
      providers: "../evil",
    });
    expect(() => resolvePeriod(params, NOW)).not.toThrow();
    const p = resolvePeriod(params, NOW);
    expect(p.from).toBe("2026-06-06");
    expect(p.to).toBe("2026-07-05");
  });
});

describe("enumerateDays", () => {
  it("включительный список дней с обеих сторон", () => {
    expect(enumerateDays("2026-06-01", "2026-06-03")).toEqual([
      "2026-06-01",
      "2026-06-02",
      "2026-06-03",
    ]);
  });

  it("один день → массив из одного элемента", () => {
    expect(enumerateDays("2026-06-01", "2026-06-01")).toEqual(["2026-06-01"]);
  });

  it("длина совпадает с days периода", () => {
    const p = resolvePeriod({ from: "2026-01-01", to: "2026-01-31" }, NOW);
    expect(enumerateDays(p.from, p.to)).toHaveLength(p.days);
  });
});
