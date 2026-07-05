import { describe, expect, it } from "vitest";

import {
  NO_CURRENCY,
  decimalToMinorUnits,
  minorUnitsToDecimal,
  sumMinorByCurrency,
} from "@/lib/money";

describe("minorUnitsToDecimal — центы → строка без float", () => {
  it("обычные суммы", () => {
    expect(minorUnitsToDecimal(12345)).toBe("123.45");
    expect(minorUnitsToDecimal(100)).toBe("1.00");
  });

  it("суммы < 1 (паддинг ведущих нулей)", () => {
    expect(minorUnitsToDecimal(5)).toBe("0.05");
    expect(minorUnitsToDecimal(0)).toBe("0.00");
    expect(minorUnitsToDecimal(70)).toBe("0.70");
  });

  it("отрицательные (возвраты)", () => {
    expect(minorUnitsToDecimal(-5)).toBe("-0.05");
    expect(minorUnitsToDecimal(-12345)).toBe("-123.45");
  });

  it("крупные суммы через BigInt не теряют точность (за пределом 2^53)", () => {
    // 99 999 999 999 999.99 — 16 значащих цифр, float бы уже дрейфил.
    const minor = BigInt("9999999999999999");
    expect(minorUnitsToDecimal(minor)).toBe("99999999999999.99");
  });

  it("не-целые minor units — ошибка (защита от float на входе)", () => {
    expect(() => minorUnitsToDecimal(12.5)).toThrow();
  });
});

describe("decimalToMinorUnits — строка БД → центы (BigInt)", () => {
  it("round-trip с minorUnitsToDecimal", () => {
    for (const minor of [0, 5, 100, 12345, -9900]) {
      expect(decimalToMinorUnits(minorUnitsToDecimal(minor))).toBe(
        BigInt(minor),
      );
    }
  });

  it("целое без дробной части ('580' счётчик)", () => {
    expect(decimalToMinorUnits("580")).toBe(BigInt(58000));
  });

  it("одна цифра после точки", () => {
    expect(decimalToMinorUnits("1.5")).toBe(BigInt(150));
  });

  it("мусор → ошибка, не тихий 0", () => {
    expect(() => decimalToMinorUnits("garbage")).toThrow();
    expect(() => decimalToMinorUnits("1.234")).toThrow();
    expect(() => decimalToMinorUnits("")).toThrow();
  });
});

describe("sumMinorByCurrency — НЕ смешивает валюты", () => {
  it("USD и EUR суммируются раздельно, не в одно число", () => {
    const rows = [
      { value: "100.00", currency: "usd" },
      { value: "50.00", currency: "usd" },
      { value: "30.00", currency: "eur" },
    ];
    const sums = sumMinorByCurrency(rows);
    expect(sums.get("usd")).toBe(BigInt(15000));
    expect(sums.get("eur")).toBe(BigInt(3000));
    // Ключевой инвариант: две валюты → две записи, а не сложенные 180.00.
    expect(sums.size).toBe(2);
  });

  it("счётчики (currency=null) идут под отдельным ключом", () => {
    const sums = sumMinorByCurrency([
      { value: "580", currency: null },
      { value: "12", currency: null },
    ]);
    expect(sums.get(NO_CURRENCY)).toBe(BigInt(59200));
    expect(sums.has("usd")).toBe(false);
  });

  it("крупные суммы одной валюты не переполняют (BigInt-аккум)", () => {
    const rows = Array.from({ length: 1000 }, () => ({
      value: "99999999.99",
      currency: "usd",
    }));
    // 1000 × 9_999_999_999 центов = 9_999_999_999_000 — за пределом бы дрейфило.
    expect(sumMinorByCurrency(rows).get("usd")).toBe(BigInt("9999999999000"));
  });
});
