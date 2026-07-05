// Деньги без float-дрейфа. Провайдеры (Stripe) отдают суммы в integer minor
// units (центы). numeric(20,2) в Drizzle возвращается/пишется СТРОКОЙ. Всю
// арифметику ведём в minor units через BigInt — ни одного промежуточного
// number/float, чтобы крупные суммы (до 18 знаков numeric) не теряли точность.

// Метку "нет валюты" (счётчики: stars/downloads) держим отдельным ключом, чтобы
// Map мог группировать и её, не смешивая с валютными суммами.
export const NO_CURRENCY = "__none__";

// Minor units → фиксированная строка с 2 знаками ("12345" → "123.45"), без float.
export function minorUnitsToDecimal(minor: number | bigint): string {
  const asBig = typeof minor === "bigint" ? minor : BigInt(assertInt(minor));
  const neg = asBig < BigInt(0);
  const digits = (neg ? -asBig : asBig).toString().padStart(3, "0");
  const int = digits.slice(0, -2);
  const frac = digits.slice(-2);
  return `${neg ? "-" : ""}${int}.${frac}`;
}

// Decimal-строка из БД ("123.45", "580", "-0.05") → minor units (BigInt), без float.
export function decimalToMinorUnits(value: string): bigint {
  const m = /^(-?)(\d+)(?:\.(\d{1,2}))?$/.exec(value.trim());
  if (!m) {
    throw new Error(`Not a decimal value: ${JSON.stringify(value)}`);
  }
  const sign = m[1] === "-" ? BigInt(-1) : BigInt(1);
  const frac = (m[3] ?? "").padEnd(2, "0");
  return sign * BigInt(m[2] + frac);
}

// Суммирование СТРОГО per-currency: USD и EUR никогда не попадают в один SUM.
// Ключ — код валюты (или NO_CURRENCY для счётчиков). Возвращаем minor-суммы
// BigInt по каждой валюте отдельно — вызывающий сам решает, как показать.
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
