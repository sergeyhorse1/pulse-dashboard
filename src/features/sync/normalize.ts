import { unixSecondsToDateBucket } from "@/lib/date-bucket";
import { minorUnitsToDecimal } from "@/lib/money";

import type { SnapshotInput } from "@/types/snapshot";

function asFiniteInt(v: unknown): number | null {
  return typeof v === "number" && Number.isFinite(v) && Number.isInteger(v)
    ? v
    : null;
}

function asNonEmptyString(v: unknown): string | null {
  return typeof v === "string" && v.length > 0 ? v : null;
}

type MoneyBucket = Map<string, bigint>;

function addMoney(
  bucket: MoneyBucket,
  date: string,
  currency: string,
  minor: number,
): void {
  const key = `${date}|${currency}`;
  bucket.set(key, (bucket.get(key) ?? BigInt(0)) + BigInt(minor));
}

function moneyBucketToSnapshots(
  bucket: MoneyBucket,
  base: { userId: string; provider: SnapshotInput["provider"]; metric: SnapshotInput["metric"] },
): SnapshotInput[] {
  const rows: SnapshotInput[] = [];
  for (const [key, minor] of bucket) {
    const [date, currency] = key.split("|");
    rows.push({
      userId: base.userId,
      provider: base.provider,
      metric: base.metric,
      date,
      value: minorUnitsToDecimal(minor),
      currency,
    });
  }
  return rows;
}

export type StripeCharge = {
  amount?: unknown;
  currency?: unknown;
  created?: unknown;
  paid?: unknown;
  refunded?: unknown;
  fee?: unknown;
  balance_transaction?: { fee?: unknown } | string | null;
};

// Stripe кладёт комиссию не на сам charge, а в раскрытый balance_transaction; плоский fee оставлен запасным.
function chargeFee(c: StripeCharge): number {
  const flat = asFiniteInt(c.fee);
  if (flat !== null) return flat;
  if (c.balance_transaction && typeof c.balance_transaction === "object") {
    return asFiniteInt(c.balance_transaction.fee) ?? 0;
  }
  return 0;
}

export function normalizeStripeCharges(
  charges: readonly StripeCharge[],
  userId: string,
): SnapshotInput[] {
  const gross: MoneyBucket = new Map();
  const net: MoneyBucket = new Map();

  for (const c of charges) {
    const amount = asFiniteInt(c.amount);
    const currency = asNonEmptyString(c.currency);
    const created = asFiniteInt(c.created);
    if (amount === null || currency === null || created === null) continue;
    if (c.paid === false || c.refunded === true) continue;

    const date = unixSecondsToDateBucket(created);
    const fee = chargeFee(c);
    addMoney(gross, date, currency, amount);
    addMoney(net, date, currency, amount - fee);
  }

  return [
    ...moneyBucketToSnapshots(gross, { userId, provider: "stripe", metric: "revenue" }),
    ...moneyBucketToSnapshots(net, { userId, provider: "stripe", metric: "net_revenue" }),
  ];
}

export type StripeSubscription = {
  status?: unknown;
  items?: unknown;
};

type StripeItem = {
  quantity?: unknown;
  price?: {
    unit_amount?: unknown;
    currency?: unknown;
    recurring?: { interval?: unknown } | null;
  } | null;
};

export function normalizeStripeMrr(
  subscriptions: readonly StripeSubscription[],
  userId: string,
  asOfDate: string,
): SnapshotInput[] {
  const mrr: MoneyBucket = new Map();

  for (const sub of subscriptions) {
    if (sub.status !== "active" && sub.status !== "trialing") continue;
    const items = Array.isArray(sub.items) ? (sub.items as StripeItem[]) : [];
    for (const item of items) {
      const price = item?.price;
      const unit = asFiniteInt(price?.unit_amount);
      const currency = asNonEmptyString(price?.currency);
      if (unit === null || currency === null) continue;
      const qty = asFiniteInt(item?.quantity) ?? 1;
      const interval = price?.recurring?.interval;
      const monthly =
        interval === "year" ? Math.round((unit * qty) / 12) : unit * qty;
      addMoney(mrr, asOfDate, currency, monthly);
    }
  }

  return moneyBucketToSnapshots(mrr, {
    userId,
    provider: "stripe",
    metric: "mrr",
  });
}

export type GithubRepo = { stargazers_count?: unknown };

export function normalizeGithubStars(
  repos: readonly GithubRepo[],
  userId: string,
  date: string,
): SnapshotInput[] {
  let stars = 0;
  let sawAny = false;
  for (const r of repos) {
    const s = asFiniteInt(r.stargazers_count);
    if (s === null) continue;
    stars += s;
    sawAny = true;
  }
  if (!sawAny) return [];
  return [
    { userId, provider: "github", metric: "stars", date, value: String(stars), currency: null },
  ];
}

export type NpmDownloadPoint = { day?: unknown; downloads?: unknown };
export type NpmDownloadRange = { downloads?: unknown };

export function normalizeNpmDownloads(
  range: NpmDownloadRange,
  userId: string,
): SnapshotInput[] {
  const points = Array.isArray(range?.downloads)
    ? (range.downloads as NpmDownloadPoint[])
    : [];
  const rows: SnapshotInput[] = [];
  for (const p of points) {
    const day = asNonEmptyString(p.day);
    const downloads = asFiniteInt(p.downloads);
    if (day === null || downloads === null) continue;
    if (!/^\d{4}-\d{2}-\d{2}$/.test(day)) continue;
    rows.push({
      userId,
      provider: "npm",
      metric: "downloads",
      date: day,
      value: String(downloads),
      currency: null,
    });
  }
  return rows;
}
