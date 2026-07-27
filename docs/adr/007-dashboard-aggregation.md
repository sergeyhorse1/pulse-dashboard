# ADR-007: Dashboard KPI aggregation & delta semantics

Status: accepted

## Context

The dashboard reads pre-aggregated `metric_snapshots` (ADR-001) and has to show
four KPI cards (MRR, Revenue, Stars, Downloads) with a delta versus the previous
period, plus a daily revenue chart and a per-provider breakdown. The period comes
from the URL (ADR-004) and is untrusted. Money has to stay exact, and currencies
must never be summed together.

## Decision

- **Two aggregation kinds by metric role.** A metric is either a _flow_ (summed
  over the window) or a _level_ (the value on the last day of the window):
  - `sum`: `revenue`, `net_revenue`, `downloads`
  - `latest`: `mrr`, `stars`, `followers`

  MRR and star counts are point-in-time balances, so summing them would mean
  nothing; daily revenue and downloads are flows that accumulate.

- **Delta versus an equal previous window.** `resolvePeriod` computes the
  selected window and a previous window of the same length immediately preceding
  it. Delta is `current − previous` in the same units. The percentage is `null`
  when the previous base is 0, and the card then shows an em dash rather than a
  fake +100%.
- **Per-currency, minor units, no float.** Aggregation groups by `currency` and
  works in scaled integers (`BigInt`): money in minor units via `money.ts`,
  counts as their integer value. The card shows the dominant currency (largest
  magnitude), and other currencies are never folded into it. Counts have
  `currency` null and aggregate under their own key.
- **Pure orchestration split from IO.** `buildDashboard(rows, period)` (in
  `lib/dashboard/build.ts`) is a pure function with no DB and no `server-only`,
  so it is unit-tested and benchmarked on fixtures. `queries.ts` (`server-only`)
  does one indexed range-scan over `[prevFrom, to]` and hands the rows to
  `buildDashboard`. The page calls `auth()` itself and passes `session.user.id`.

## Untrusted input & correctness

- `from`/`to`/`providers` are parsed by the searchParams zod schema (ADR-004):
  garbage collapses to safe defaults and never throws. `resolvePeriod` also fills
  a missing bound with a 30-day default and swaps an inverted range rather than
  failing. Hostile input (`?from=garbage&to=;DROP&providers=../`) is tested to
  yield the default period rather than a 500.
- Per-currency isolation is proven by disproof: collapsing the currency key makes
  the mixed-currency test fail, since USD and EUR would merge.

## Storage note (regression)

`metric_snapshots.value` is `numeric(20,2)`, so counts (stars, downloads) come
back from the DB as `"519.00"` rather than `"519"`. Count scaling takes the
integer part (`BigInt(value.split(".")[0])`), because parsing the raw decimal
with `BigInt` throws. A regression test locks the `"N.00"` form.

## Performance

The whole query is one index-covered range-scan (`idx_snapshot_lookup` on
`userId, provider, metric, date`) plus a pure in-memory fold. For a single user
over ~90 days × 5 providers the JS aggregation median sits well under 1 ms
(warmup and median measured on synthetic fixtures) against a 50 ms budget; the DB
round-trip is network-bound and small.

## Consequences

- Adding a metric means one entry each in `METRIC_KIND` and `METRIC_AGGREGATION`.
- The dominant-currency choice is deterministic (ties broken by lexicographic
  code), so cards do not flicker between currencies across renders.
- Multi-currency users see the dominant currency per card. A per-currency
  breakdown could be added later without changing the aggregation core.
