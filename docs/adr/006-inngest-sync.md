# ADR-006: Background provider sync with Inngest

Status: accepted

## Context

Connected providers have to be polled and their numbers normalized into
`metric_snapshots` on a schedule, plus backfilled once on connect. That calls for
durable, retryable background jobs (cron and event-driven) without us running a
queue or worker infrastructure. Two constraints ride along: re-running a day must
not duplicate rows, and money has to stay exact across currencies.

## Decision

- **Inngest** handles both cron and event-driven jobs, served from a single Next
  route handler (`/api/inngest`). Functions use the v4 API,
  `inngest.createFunction(options, handler)`, where the trigger lives inside
  `options.triggers` (`{ cron }` or `{ event }`).
- **Typed events (zod).** Events are declared with `eventType(name, { schema })`
  using zod schemas, since zod implements Standard Schema and the SDK consumes
  it. There are two: `pulse/sync.requested` and `pulse/connection.created`, both
  `{ userId, provider }`. One function subscribes to exactly one event type.
- **Cron → fan-out.** `refresh-stripe` (`*/15 * * * *`), `refresh-github`
  (`0 * * * *`) and `refresh-npm` (`0 0 * * *`) each load their provider's active
  connections (scoped by `connections.status`) and emit one `sync.requested` per
  connection. The crons never write snapshots themselves.
- **Per-provider sync functions.** `sync-stripe/github/npm` each trigger on
  `sync.requested` filtered by provider (CEL `if`), which gives every provider
  its own concurrency cap and its own retry budget (5 attempts, exponential
  backoff, the Inngest default).
- **One write funnel.** Cron sync, backfill and any future manual trigger all go
  through `runProviderSync` → `upsertSnapshots`. Nothing writes snapshots while
  bypassing throttling and retry.
- **Backfill on connect.** `connection.created` (emitted by the connect action)
  runs a 90-day backfill through that same funnel; only the fetch window differs.
  Idempotency is not a separate code path.
- **`sync_runs` audit.** Every run records a row on success (with `rowsWritten`)
  and on error (with a truncated message). Errors are re-thrown so Inngest
  retries. Capping the error message keeps provider text out of the database at
  size and shrinks any incidental secret or PII surface.

## Idempotency & date canon

- `metric_snapshots` has `UNIQUE(userId, provider, metric, date)`; writes use
  `onConflictDoUpdate` on that key, so a repeated sync for the same day updates
  in place. Removing the conflict clause makes the idempotency test fail, which
  is the disproof.
- All snapshot dates are bucketed to a UTC calendar day through one module
  (`lib/date-bucket`), and cron sync, backfill and normalization all use it. If
  one path used local time, a sync near midnight would create a second row for
  the "same" day and silently break idempotency. A boundary test (23:xx vs 00:xx
  across the UTC day line) guards that.

## Money

- Amounts are handled as integer minor units (Stripe cents) and converted to the
  `numeric(20,2)` decimal string with integer and `BigInt` math only. Nothing
  divides floats, so large sums do not drift.
- Currencies are never mixed in a sum: aggregation groups by currency. The
  `currency` column is nullable for counts like stars and downloads, which
  aggregate under their own key. A mixed-currency test guards this by disproof.

## Security

- `/api/inngest` is authenticated by the Inngest signing key (verified inside
  `serve`) rather than a user session, which is the right shape for a
  machine-to-machine endpoint. It performs no user-session mutations; its only
  writes are snapshots through the same idempotent funnel, driven by signed event
  invocations. Sending arbitrary events requires the secret event key, which
  never reaches the client.
- Tokens are never read or stored: sync reaches providers only through the Nango
  proxy (ADR-005), and `metric_snapshots` holds normalized metrics only. The
  Inngest client is confined to the server graph and carries no `NEXT_PUBLIC`
  secret; the client bundle is checked for the absence of the signing key.

## Consequences / follow-ups

- Incremental sync and backfill are separate Inngest functions, so each keeps its
  own per-provider concurrency pool and a provider could briefly see up to the
  two limits combined. Both paths are throttled and retried, with no bypass; a
  single shared per-provider queue can be added later if provider rate limits
  require it.
- A transient sync failure records an `error` run but leaves the connection's
  status alone, because the crons scope to `active`. Degrading status on one blip
  would sideline a connection until manual reconnect, so `error` status is
  reserved for an explicit auth-revoke path.
- Provider fetch endpoints (Stripe expand, GitHub repo scope, npm package/range)
  are thin glue finalized against the live Nango integration. The tested surface
  (normalization, date canon, money, idempotency) does not depend on them.
- GitHub stars and Stripe MRR are point-in-time metrics: their backfill produces
  the same "as of today" snapshot as an incremental run, since history is not
  retrievable retroactively. npm downloads are historical per-day.
- Live snapshot writes require Neon (`DATABASE_URL`), Nango (`NANGO_SECRET_KEY`)
  and a running Inngest dev server or cloud app; the pure functions are unit
  tested without live infrastructure.
