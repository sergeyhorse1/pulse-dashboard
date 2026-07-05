# ADR-007 — Dashboard KPI aggregation & delta semantics

Status: accepted

## Context

The dashboard reads pre-aggregated `metric_snapshots` (ADR-001) and must show four
KPI cards (MRR, Revenue, Stars, Downloads) with a delta versus the previous period,
plus a daily revenue chart and a per-provider breakdown. The period comes from the
URL (ADR-004) and is untrusted. Money must stay exact and currencies must never be
summed together.

## Decision

- **Two aggregation kinds by metric role.** A metric is either a *flow* (summed
  over the window) or a *level* (the value on the last day of the window):
  - `sum`: `revenue`, `net_revenue`, `downloads`
  - `latest`: `mrr`, `stars`, `followers`

  MRR and star counts are point-in-time balances — summing them would be
  meaningless; daily revenue and downloads are flows that accumulate.
- **Delta versus an equal previous window.** `resolvePeriod` computes the selected
  window and a previous window of the **same length** immediately preceding it.
  Delta is `current − previous` in the same units; the percentage is `null` when
  the previous base is 0 (rendered as "—", not a fake +100%).
- **Per-currency, minor units, no float.** Aggregation groups by `currency`
  and works in scaled integers (`BigInt`): money in minor units via `money.ts`,
  counts as their integer value. The card shows the **dominant** currency (largest
  magnitude); other currencies are never folded into it. Counts have `currency`
  null and aggregate under their own key.
- **Pure orchestration split from IO.** `buildDashboard(rows, period)` (in
  `lib/dashboard/build.ts`) is a pure function — no DB, no `server-only` — so it is
  unit-tested and benchmarked on fixtures. `queries.ts` (`server-only`) does one
  indexed range-scan over `[prevFrom, to]` and hands the rows to `buildDashboard`.
  The page calls `auth()` itself and passes `session.user.id`.

## Untrusted input & correctness

- `from`/`to`/`providers` are parsed by the searchParams zod schema (ADR-004):
  garbage collapses to safe defaults, never throws. `resolvePeriod` additionally
  fills a missing bound with a 30-day default and **swaps** an inverted range
  rather than failing. Hostile input (`?from=garbage&to=;DROP&providers=../`) is
  tested to yield the default period, not a 500.
- Per-currency isolation is proven by disproof: collapsing the currency key makes
  the mixed-currency test fail (USD+EUR would merge).

## Storage note (regression)

`metric_snapshots.value` is `numeric(20,2)`, so counts (stars/downloads) come back
from the DB as `"519.00"`, not `"519"`. Count scaling takes the integer part
(`BigInt(value.split(".")[0])`); parsing the raw decimal with `BigInt` throws. A
regression test locks the `"N.00"` form.

## Performance

The whole query is one index-covered range-scan (`idx_snapshot_lookup` on
`userId, provider, metric, date`) plus a pure in-memory fold. For a single user
over ~90 days × 5 providers the JS aggregation median is well under 1 ms
(warmup + median measured on synthetic fixtures), against a 50 ms budget; the
DB round-trip is network-bound and small.

## Consequences

- Adding a metric means one entry each in `METRIC_KIND` and `METRIC_AGGREGATION`.
- The dominant-currency choice is deterministic (ties broken by lexicographic
  code) so cards do not flicker between currencies across renders.
- Multi-currency users see the dominant currency per card; a per-currency
  breakdown could be added later without changing the aggregation core.
