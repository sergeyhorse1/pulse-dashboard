# ADR-005: Third-party provider connections via Nango

Status: accepted

## Context

Pulse aggregates numbers from external providers (Stripe, Gumroad, GitHub, npm,
Twitter/X). Each one needs an OAuth or API-key grant, and we would rather not
write and maintain per-provider OAuth, token refresh and secret storage
ourselves.

## Decision

- **Nango Cloud (free tier) is the OAuth broker.** Nango stores and refreshes the
  tokens; our database keeps `nangoConnectionId` plus metadata (`status`,
  `lastSyncedAt`) and nothing else. Raw access and refresh tokens never land in
  it.
- **Server-side provider data goes through the Nango proxy** (`@nangohq/node` →
  `nango.proxy`). We never fetch raw credentials to use them, because Nango
  injects the token on its side, which keeps tokens out of our process, database
  and logs. `getConnection` serves one purpose only: reading `end_user.id` to
  verify ownership at connect time. Its `credentials` field is never read,
  persisted or logged.
- **Connect uses server-issued session tokens, not a public key.** New Nango
  accounts have no public key, so connecting requires a short-lived session token
  minted server-side with the secret key
  (`createConnectSession({ end_user: { id: userId } })`). The browser never sees
  the secret key.
- **Nango assigns the connection id; we verify ownership.** A session-token flow
  forbids the client from choosing `connection_id`. Nango assigns it (bound to
  `end_user.id`) and returns it to the browser, which hands it to
  `connectProvider`. Since that id now arrives from an untrusted client, the
  server re-checks ownership before writing: `getConnection(...).end_user.id` has
  to equal the session `userId`, otherwise the connect is rejected with no DB
  write (fail-closed). This replaces the earlier deterministic-id scheme, which
  session tokens make impossible.
- **Idempotency:** `connections` has a unique constraint on `(userId, provider)`;
  connect and reconnect are an upsert on that key storing the real Nango-assigned
  `nangoConnectionId`, so repeating a connect updates the row instead of
  duplicating it. Disconnect revokes the Nango connection by the stored id.
- **Status model:** `active` (connected), `disconnected` (user disconnected),
  `error` (sync failed, set later by background sync). Disconnect flips status to
  `disconnected` in place and best-effort revokes the Nango connection; the row
  is retained for audit and reconnect.

## Frontend flow

A server action mints a session token (`startConnectSession`, scoped to the
session user). `@nangohq/frontend` `new Nango({ connectSessionToken, host })` →
`nango.auth(provider, { detectClosedAuthWindow: true })` opens the OAuth popup
with no client-supplied `connectionId`. On success the SDK returns the
Nango-assigned `connectionId`, the client passes it to `connectProvider`, and the
server verifies ownership and records the connection. `host` comes from validated
server env passed as a prop, so the client never reads `process.env`.

## Security

Middleware does not cover server actions, so each one (`startConnectSession`,
`connectProvider`, `disconnectProvider`) calls `auth()` first and validates the
untrusted `provider` before any write. Reads and writes are scoped by the session
`userId`. Because the `connectionId` now arrives from the client,
`connectProvider` additionally asks Nango whether the connection's `end_user.id`
equals the session `userId` before writing, so a client cannot record or
impersonate another user's connection. `NANGO_SECRET_KEY` lives only in a
`server-only` module, and the client bundle is checked for its absence.

## Consequences / follow-ups

- Ownership verification costs one `getConnection` round-trip per connect. It is
  fail-closed: any error or `end_user` mismatch rejects the connect with no DB
  write. The `credentials` returned by that call are ignored, never read or
  stored.
- Background sync resolves the real `nangoConnectionId` from the `connections`
  row, since the event carries only `userId` and `provider`. If no active row
  exists, the run is recorded as an error and skipped without retry.
- Applying the `(userId, provider)` unique constraint requires running the schema
  push against the database.
