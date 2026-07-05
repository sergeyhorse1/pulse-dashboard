import type { Metric, Provider } from "@/lib/sync/types";
import { decimalToMinorUnits, minorUnitsToDecimal } from "@/lib/money";

// Агрегация снапшотов в KPI — чистые функции (тестируемы враждебным вводом,
// без БД). Инвариант денег: арифметика в масштабированных целых (BigInt),
// НИКОГДА в float; валюты не смешиваются (агрегируем per-currency).

// Метрика — либо ДЕНЬГИ (per-currency, minor units), либо СЧЁТЧИК (целое, без
// валюты). Разное представление: деньги масштабируем ×100, счётчик — как есть.
export type MetricKind = "money" | "count";

// Как метрика сворачивается по периоду: SUM (поток: дневная выручка/загрузки)
// или LATEST (уровень: MRR/звёзды/подписчики — значение на последний день).
export type Aggregation = "sum" | "latest";

export const METRIC_KIND: Record<Metric, MetricKind> = {
  mrr: "money",
  revenue: "money",
  net_revenue: "money",
  stars: "count",
  downloads: "count",
  followers: "count",
};

export const METRIC_AGGREGATION: Record<Metric, Aggregation> = {
  mrr: "latest",
  revenue: "sum",
  net_revenue: "sum",
  stars: "latest",
  downloads: "sum",
  followers: "latest",
};

export type SnapshotRow = {
  provider: Provider;
  metric: Metric;
  date: string; // YYYY-MM-DD
  value: string; // numeric-строка из БД
  currency: string | null;
};

export type Direction = "up" | "down" | "flat";

export type Kpi = {
  metric: Metric;
  kind: MetricKind;
  currency: string | null; // доминирующая валюта (для денег), иначе null
  /** Масштабированное значение текущего периода (minor units | целое). */
  value: bigint;
  /** current − previous в тех же единицах. */
  deltaAbs: bigint;
  /** Процент изменения к прошлому периоду; null если база 0 (нет базы). */
  deltaPct: number | null;
  direction: Direction;
};

// Масштаб под инвариант money.ts: деньги → minor units. Счётчики (stars/
// downloads/followers) лежат в numeric(20,2) → из БД приходят как "519.00":
// берём целую часть (дробная у счётчиков всегда .00), без float.
function scale(kind: MetricKind, value: string): bigint {
  if (kind === "money") return decimalToMinorUnits(value);
  return BigInt(value.trim().split(".")[0]);
}

// Сворачиваем строки ОДНОЙ метрики в per-currency масштабированные суммы.
// latest берёт значение максимального дня внутри каждой валютной корзины.
function aggregateByCurrency(
  rows: readonly SnapshotRow[],
  metric: Metric,
): Map<string | null, bigint> {
  const kind = METRIC_KIND[metric];
  const agg = METRIC_AGGREGATION[metric];
  const out = new Map<string | null, bigint>();
  const latestDate = new Map<string | null, string>();

  for (const row of rows) {
    if (row.metric !== metric) continue;
    const key = row.currency;
    const scaled = scale(kind, row.value);
    if (agg === "sum") {
      out.set(key, (out.get(key) ?? BigInt(0)) + scaled);
    } else {
      const prevDate = latestDate.get(key);
      if (prevDate === undefined || row.date > prevDate) {
        latestDate.set(key, row.date);
        out.set(key, scaled);
      }
    }
  }
  return out;
}

// Валюта с наибольшей |суммой| — её и показывает карточка. Детерминировано:
// при равенстве берём лексикографически меньший код (стабильно между рендерами).
function dominantCurrency(sums: Map<string | null, bigint>): string | null {
  let best: string | null = null;
  let bestAbs = BigInt(-1);
  let seen = false;
  for (const [cur, val] of sums) {
    const abs = val < BigInt(0) ? -val : val;
    if (
      abs > bestAbs ||
      (abs === bestAbs && seen && cur !== null && (best === null || cur < best))
    ) {
      best = cur;
      bestAbs = abs;
      seen = true;
    }
  }
  return best;
}

function percentChange(current: bigint, previous: bigint): number | null {
  if (previous === BigInt(0)) return null;
  // (Δ / base) с двумя знаками, целочисленно: ×10000, затем /100 при выводе.
  const base = previous < BigInt(0) ? -previous : previous;
  const scaled = ((current - previous) * BigInt(10000)) / base;
  return Number(scaled) / 100;
}

export function computeKpi(
  metric: Metric,
  currentRows: readonly SnapshotRow[],
  previousRows: readonly SnapshotRow[],
): Kpi {
  const kind = METRIC_KIND[metric];
  const currentSums = aggregateByCurrency(currentRows, metric);
  const currency = dominantCurrency(currentSums);
  const previousSums = aggregateByCurrency(previousRows, metric);

  const value = currentSums.get(currency) ?? BigInt(0);
  const previous = previousSums.get(currency) ?? BigInt(0);
  const deltaAbs = value - previous;
  const direction: Direction =
    deltaAbs > BigInt(0) ? "up" : deltaAbs < BigInt(0) ? "down" : "flat";

  return {
    metric,
    kind,
    currency,
    value,
    deltaAbs,
    deltaPct: percentChange(value, previous),
    direction,
  };
}

// ─── Форматирование (display-слой) ──────────────────────────────────

// Группировка разрядов на СТРОКЕ (без Number → без потери точности на целой части).
function groupDigits(intDigits: string): string {
  return intDigits.replace(/\B(?=(\d{3})+(?!\d))/g, ",");
}

const CURRENCY_SYMBOL: Record<string, string> = {
  usd: "$",
  eur: "€",
  gbp: "£",
};

export function formatKpiValue(
  kpi: Pick<Kpi, "kind" | "currency" | "value">,
): string {
  if (kpi.kind === "money") {
    const decimal = minorUnitsToDecimal(kpi.value); // "-4231.05" | "4231.00"
    const neg = decimal.startsWith("-");
    const [int, frac] = (neg ? decimal.slice(1) : decimal).split(".");
    const sym = kpi.currency ? (CURRENCY_SYMBOL[kpi.currency] ?? "") : "";
    const suffix = kpi.currency && !sym ? ` ${kpi.currency.toUpperCase()}` : "";
    return `${neg ? "-" : ""}${sym}${groupDigits(int)}.${frac}${suffix}`;
  }
  const neg = kpi.value < BigInt(0);
  const digits = (neg ? -kpi.value : kpi.value).toString();
  return `${neg ? "-" : ""}${groupDigits(digits)}`;
}

// Подпись дельты вида "+12.4%" / "−3.1%" / "—" (нет базы). Знак несёт направление.
export function formatKpiDelta(
  kpi: Pick<Kpi, "deltaPct" | "direction">,
): string {
  if (kpi.deltaPct === null) return "—";
  const sign =
    kpi.direction === "up" ? "+" : kpi.direction === "down" ? "−" : "";
  return `${sign}${Math.abs(kpi.deltaPct).toFixed(1)}%`;
}
