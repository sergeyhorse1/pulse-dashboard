# ADR-006 — Background provider sync with Inngest

Status: accepted

## Context

Connected providers must be polled and their numbers normalized into
`metric_snapshots` on a schedule, plus backfilled once on connect. We need
durable, retryable background jobs (cron + event-driven) without running our own
queue/worker infrastructure. Sync must be idempotent — re-running a day must not
duplicate rows — and money must stay exact across currencies.

## Decision

- **Inngest** for both cron and event-driven jobs, served from a single Next
  route handler (`/api/inngest`). Functions are defined with the v4 API:
  `inngest.createFunction(options, handler)` where the trigger lives inside
  `options.triggers` (`{ cron }` or `{ event }`).
- **Typed events (zod).** Events are declared with `eventType(name, { schema })`
  using zod schemas (zod implements Standard Schema, which the SDK consumes).
  Two events: `pulse/sync.requested` and `pulse/connection.created`, both
  `{ userId, provider }`. One function subscribes to exactly one event type.
- **Cron → fan-out.** `refresh-stripe` (`*/15 * * * *`), `refresh-github`
  (`0 * * * *`), `refresh-npm` (`0 0 * * *`) each load their provider's **active**
  connections (scoped by `connections.status`) and emit one `sync.requested` per
  connection. The crons never write snapshots themselves.
- **Per-provider sync functions.** `sync-stripe/github/npm` each trigger on
  `sync.requested` filtered by provider (CEL `if`), so each has its own
  concurrency limit — i.e. a concurrency cap **per provider** — and its own
  retry budget (5 attempts, exponential backoff, the Inngest default).
- **One write funnel.** Every path — cron sync, backfill, and any future manual
  trigger — goes through `runProviderSync` → `upsertSnapshots`. There is no
  path that writes snapshots while bypassing throttling/retry.
- **Backfill on connect.** `connection.created` (emitted by the connect action)
  runs a 90-day backfill through the **same** funnel; only the fetch window
  differs. Idempotency is not a separate code path.
- **`sync_runs` audit.** Every run records a row on success (with `rowsWritten`)
  and on error (with a truncated message). Errors are re-thrown so Inngest
  retries; the error message is capped to keep provider text out of the DB at
  size and reduce any incidental secret/PII surface.

## Idempotency & date canon

- `metric_snapshots` has `UNIQUE(userId, provider, metric, date)`; writes use
  `onConflictDoUpdate` on that key, so a repeated sync for the same day updates
  in place. Removing the conflict clause makes the idempotency test fail (proven
  by disproof).
- All snapshot dates are bucketed to a **UTC calendar day** through one module
  (`lib/date-bucket`). Every path — cron sync, backfill, normalization — uses it.
  If one path used local time, a sync near midnight would create a second row for
  the "same" day and silently break idempotency; a boundary test (23:xx vs 00:xx
  across the UTC day line) guards this.

## Money

- Amounts are handled as integer **minor units** (Stripe cents) and converted to
  the `numeric(20,2)` decimal **string** with integer/`BigInt` math only — no
  float division, so large sums do not drift.
- Currencies are **never mixed** in a sum: aggregation groups by currency (the
  `currency` column is nullable for counts like stars/downloads, which aggregate
  under their own key). A mixed-currency test guards this by disproof.

## Security

- `/api/inngest` is authenticated by the Inngest **signing key** (verified inside
  `serve`), not a user session — correct for a machine-to-machine endpoint. It
  performs no user-session mutations; its only writes are snapshots through the
  same idempotent funnel, driven by signed event invocations. Sending arbitrary
  events requires the secret event key, which never reaches the client.
- Tokens are never read or stored: sync reaches providers only through the Nango
  proxy (ADR-005). `metric_snapshots` holds normalized metrics only. The Inngest
  client is confined to the server graph and carries no `NEXT_PUBLIC` secret;
  the signing key is verified absent from the client bundle.

## Consequences / follow-ups

- Incremental sync and backfill are **separate** Inngest functions, so each keeps
  its own per-provider concurrency pool; a provider could briefly see up to the
  two limits combined. Both paths are throttled and retried (no bypass); a single
  shared per-provider queue can be added later if provider rate limits require it.
- A transient sync failure records an `error` run but **does not** flip the
  connection's status to `error`, because the crons scope to `active`; degrading
  status on one blip would sideline a connection until manual reconnect. `error`
  status is reserved for an explicit auth-revoke path.
- Provider fetch endpoints (Stripe expand, GitHub repo scope, npm package/range)
  are thin glue finalized against the live Nango integration; the tested surface —
  normalization, date canon, money, idempotency — does not depend on them.
- GitHub stars and Stripe MRR are point-in-time metrics: their backfill produces
  the same "as of today" snapshot as an incremental run (history is not
  retrievable retroactively). npm downloads are historical per-day.
- Live snapshot writes require Neon (`DATABASE_URL`), Nango (`NANGO_SECRET_KEY`)
  and a running Inngest dev server or cloud app; the pure functions are unit
  tested without live infrastructure.
