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
- **Server-side provider access is exclusively through the Nango proxy**
  (`@nangohq/node` → `nango.proxy`). We never fetch raw credentials
  (`getConnection`-for-credentials is off-limits); Nango injects the token on
  its side. This keeps tokens out of our process, DB and logs entirely.
- **Deterministic connection id:** `connectionId = "${userId}:${provider}"`,
  always derived **server-side** from the session user. The client never
  supplies it to our mutations — so a connection can never be recorded against
  another user (see Security).
- **Idempotency:** `connections` has a unique constraint on `(userId, provider)`;
  connect/reconnect is an upsert on that key, so repeating a connect updates the
  row instead of creating duplicates.
- **Status model:** `active` (connected), `disconnected` (user disconnected),
  `error` (sync failed — set later by background sync). Disconnect flips status
  to `disconnected` in place and best-effort revokes the Nango connection; the
  row is retained for audit/reconnect.

## Frontend flow

`@nangohq/frontend` `new Nango({ publicKey, host })` → `nango.auth(provider,
connectionId)` opens the OAuth popup. `publicKey`/`host` come from validated
server env passed as props (the client never reads `process.env`). On success a
server action records the connection.

## Security

middleware does not cover server actions, so **every** action (`connectProvider`,
`disconnectProvider`) calls `auth()` first and validates the untrusted `provider`
before any write. All reads/writes are scoped by the session `userId`, and the
`connectionId` is server-derived, so a client cannot touch or impersonate another
user's connection. `NANGO_SECRET_KEY` lives only in a `server-only` module and is
verified absent from the client bundle.

## Consequences / follow-ups

- The frontend uses the **public-key** auth form, where the browser passes the
  `connectionId`. Because our server re-derives the id and scopes every DB
  read/write by session user, cross-user access **through Pulse** is not
  possible. The residual (Nango-side) consideration and a hardening path via
  server-issued **Connect Sessions** (`createConnectSession`, available in the
  SDK) are tracked for a later hardening pass once live integrations exist.
- `connectProvider` trusts that the browser completed the OAuth popup; a stray
  direct call would create an `active` row for the caller's **own** account only,
  which self-heals when background sync proxies it and marks it `error`. A
  provider webhook (`connection.created`) is the intended source of truth for
  background sync.
- Applying the new `(userId, provider)` unique constraint requires running the
  schema push against the database.
