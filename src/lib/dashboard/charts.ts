import type { Provider } from "@/lib/sync/types";
import { PROVIDER_META } from "@/lib/providers";
import { decimalToMinorUnits, minorUnitsToDecimal } from "@/lib/money";
import type { SnapshotRow } from "@/lib/dashboard/kpi";

function dominantRevenueCurrency(rows: readonly SnapshotRow[]): string | null {
  const sums = new Map<string | null, bigint>();
  for (const row of rows) {
    if (row.metric !== "revenue") continue;
    const key = row.currency;
    sums.set(
      key,
      (sums.get(key) ?? BigInt(0)) + decimalToMinorUnits(row.value),
    );
  }
  let best: string | null = null;
  let bestAbs = BigInt(-1);
  for (const [cur, val] of sums) {
    const abs = val < BigInt(0) ? -val : val;
    if (abs > bestAbs) {
      best = cur;
      bestAbs = abs;
    }
  }
  return best;
}

const minorToNumber = (minor: bigint): number =>
  Number(minorUnitsToDecimal(minor));

export type RevenuePoint = { date: string; revenue: number };

export function revenueByDay(
  rows: readonly SnapshotRow[],
  dates: readonly string[],
): { currency: string | null; series: RevenuePoint[] } {
  const currency = dominantRevenueCurrency(rows);
  const perDate = new Map<string, bigint>();
  for (const row of rows) {
    if (row.metric !== "revenue" || row.currency !== currency) continue;
    perDate.set(
      row.date,
      (perDate.get(row.date) ?? BigInt(0)) + decimalToMinorUnits(row.value),
    );
  }
  const series = dates.map((date) => ({
    date,
    revenue: minorToNumber(perDate.get(date) ?? BigInt(0)),
  }));
  return { currency, series };
}

export type ProviderSlice = {
  provider: Provider;
  label: string;
  value: number;
  fill: string;
};

export function revenueByProvider(rows: readonly SnapshotRow[]): {
  currency: string | null;
  slices: ProviderSlice[];
} {
  const currency = dominantRevenueCurrency(rows);
  const perProvider = new Map<Provider, bigint>();
  for (const row of rows) {
    if (row.metric !== "revenue" || row.currency !== currency) continue;
    perProvider.set(
      row.provider,
      (perProvider.get(row.provider) ?? BigInt(0)) +
        decimalToMinorUnits(row.value),
    );
  }
  const slices: ProviderSlice[] = [];
  let i = 0;
  for (const [provider, minor] of perProvider) {
    if (minor === BigInt(0)) continue;
    slices.push({
      provider,
      label: PROVIDER_META[provider].label,
      value: minorToNumber(minor),
      fill: `var(--chart-${(i % 5) + 1})`,
    });
    i++;
  }
  slices.sort((a, b) => b.value - a.value);
  return { currency, slices };
}
