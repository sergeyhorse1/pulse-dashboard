import type { Metric, Provider } from "@/lib/sync/types";
import { decimalToMinorUnits, minorUnitsToDecimal } from "@/lib/money";

export type MetricKind = "money" | "count";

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
  date: string;
  value: string;
  currency: string | null;
};

export type Direction = "up" | "down" | "flat";

export type Kpi = {
  metric: Metric;
  kind: MetricKind;
  currency: string | null;
  value: bigint;
  deltaAbs: bigint;
  deltaPct: number | null;
  direction: Direction;
};

// Счётчики тоже лежат в numeric(20,2) и приходят как "519.00", поэтому берём целую часть: дробная у них всегда нулевая.
function scale(kind: MetricKind, value: string): bigint {
  if (kind === "money") return decimalToMinorUnits(value);
  return BigInt(value.trim().split(".")[0]);
}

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

// При равных суммах берём меньший код валюты, иначе порядок обхода Map тасовал бы карточку между рендерами.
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
    const decimal = minorUnitsToDecimal(kpi.value);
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

export function formatKpiDelta(
  kpi: Pick<Kpi, "deltaPct" | "direction">,
): string {
  if (kpi.deltaPct === null) return "—";
  const sign =
    kpi.direction === "up" ? "+" : kpi.direction === "down" ? "−" : "";
  return `${sign}${Math.abs(kpi.deltaPct).toFixed(1)}%`;
}
