// numeric(20,2) Drizzle отдаёт и принимает строкой, поэтому арифметика тут только в minor units на BigInt: float на крупных суммах дрейфует.
export const NO_CURRENCY = "__none__";

export function minorUnitsToDecimal(minor: number | bigint): string {
  const asBig = typeof minor === "bigint" ? minor : BigInt(assertInt(minor));
  const neg = asBig < BigInt(0);
  const digits = (neg ? -asBig : asBig).toString().padStart(3, "0");
  const int = digits.slice(0, -2);
  const frac = digits.slice(-2);
  return `${neg ? "-" : ""}${int}.${frac}`;
}

export function decimalToMinorUnits(value: string): bigint {
  const m = /^(-?)(\d+)(?:\.(\d{1,2}))?$/.exec(value.trim());
  if (!m) {
    throw new Error(`Not a decimal value: ${JSON.stringify(value)}`);
  }
  const sign = m[1] === "-" ? BigInt(-1) : BigInt(1);
  const frac = (m[3] ?? "").padEnd(2, "0");
  return sign * BigInt(m[2] + frac);
}

// Суммируем строго внутри валюты: USD и EUR не должны попасть в один SUM.
export function sumMinorByCurrency(
  rows: readonly { value: string; currency: string | null }[],
): Map<string, bigint> {
  const sums = new Map<string, bigint>();
  for (const row of rows) {
    const key = row.currency ?? NO_CURRENCY;
    sums.set(key, (sums.get(key) ?? BigInt(0)) + decimalToMinorUnits(row.value));
  }
  return sums;
}

function assertInt(n: number): number {
  if (!Number.isInteger(n)) {
    throw new Error(`Expected integer minor units, got ${n}`);
  }
  return n;
}
