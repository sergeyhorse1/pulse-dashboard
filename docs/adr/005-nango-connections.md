# ADR-005 — Third-party provider connections via Nango

Status: accepted

## Context

Pulse aggregates numbers from external providers (Stripe, Gumroad, GitHub, npm,
Twitter/X). Each needs an OAuth (or API-key) grant. We do not want to implement
and maintain per-provider OAuth, token refresh, or secret storage ourselves.

## Decision

- **Use Nango Cloud (free tier)** as the OAuth broker. Tokens are stored and
  refreshed by Nango; our database keeps **only** `nangoConnectionId` +
  metadata (`status`, `lastSyncedAt`). We never store raw access/refresh tokens.
- **Server-side provider data access is exclusively through the Nango proxy**
  (`@nangohq/node` → `nango.proxy`). We never fetch raw credentials to use them;
  Nango injects the token on its side. This keeps tokens out of our process, DB
  and logs entirely. (`getConnection` is used for one thing only — reading
  `end_user.id` to verify ownership at connect time — and its `credentials`
  field is never read, persisted or logged.)
- **Connect uses server-issued session tokens, not a public key.** New Nango
  accounts have no public key; connect is only possible with a short-lived
  session token minted server-side with the secret key
  (`createConnectSession({ end_user: { id: userId } })`). The browser never sees
  the secret key.
- **Nango assigns the connection id; we verify ownership.** A session-token flow
  forbids the client from choosing `connection_id` — Nango assigns it (bound to
  `end_user.id`) and returns it to the browser, which hands it to
  `connectProvider`. Because that id now arrives from an untrusted client, the
  server re-checks ownership before writing: `getConnection(...).end_user.id`
  must equal the session `userId`, otherwise the connect is rejected with no DB
  write (fail-closed). This replaces the earlier deterministic-id scheme, which
  is impossible under session tokens.
- **Idempotency:** `connections` has a unique constraint on `(userId, provider)`;
  connect/reconnect is an upsert on that key storing the real Nango-assigned
  `nangoConnectionId`, so repeating a connect updates the row instead of
  duplicating. Disconnect revokes the Nango connection by the **stored** id.
- **Status model:** `active` (connected), `disconnected` (user disconnected),
  `error` (sync failed — set later by background sync). Disconnect flips status
  to `disconnected` in place and best-effort revokes the Nango connection; the
  row is retained for audit/reconnect.

## Frontend flow

A server action mints a session token (`startConnectSession`, scoped to the
session user). `@nangohq/frontend` `new Nango({ connectSessionToken, host })` →
`nango.auth(provider, { detectClosedAuthWindow: true })` opens the OAuth popup
(no client-supplied `connectionId`). On success the SDK returns the
Nango-assigned `connectionId`, which the client passes to `connectProvider`;
the server verifies ownership and records the connection. `host` comes from
validated server env passed as a prop (the client never reads `process.env`).

## Security

middleware does not cover server actions, so **every** action
(`startConnectSession`, `connectProvider`, `disconnectProvider`) calls `auth()`
first and validates the untrusted `provider` before any write. Reads/writes are
scoped by the session `userId`. Because the `connectionId` now arrives from the
client, `connectProvider` additionally verifies with Nango that the connection's
`end_user.id` equals the session `userId` before writing — a client cannot record
or impersonate another user's connection. `NANGO_SECRET_KEY` lives only in a
`server-only` module and is verified absent from the client bundle.

## Consequences / follow-ups

- Ownership verification costs one `getConnection` round-trip per connect. It is
  fail-closed: any error or `end_user` mismatch rejects the connect with no DB
  write. The `credentials` returned by that call are ignored (never read/stored).
- Background sync resolves the real `nangoConnectionId` from the `connections`
  row (the event carries only `userId`+`provider`); if no active row exists the
  run is recorded as an error and skipped without retry.
- Applying the `(userId, provider)` unique constraint requires running the schema
  push against the database.
