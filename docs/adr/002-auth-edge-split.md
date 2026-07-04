# ADR-002: Split auth config for edge middleware + JWT sessions

## Status

Accepted

## Context

Authentication uses Auth.js v5 with the Drizzle adapter for magic-link
(email) sign-in. Route protection runs in Next.js middleware, which executes on
the edge runtime. The Drizzle adapter pulls in the database driver, which is not
edge-compatible — importing the full auth config into middleware breaks at the
runtime boundary.

Separately, a database session strategy would require the middleware to read the
session from Postgres on every request, which again forces a database call on the
edge.

## Decision

Split the configuration in two:

- `src/lib/auth.config.ts` — edge-safe. Holds only pages, the `authorized`
  callback (route gating), the `session` callback, and an empty `providers`
  array. No adapter, no database, no env. This is what `middleware.ts` imports.
- `src/lib/auth.ts` — Node-only (`import 'server-only'`). Spreads the shared
  config and adds the Drizzle adapter and the real providers (Resend magic link,
  demo credentials). This is what route handlers and server actions import.

Use a **JWT session strategy** so the middleware verifies the session from the
signed cookie without any database round-trip. The adapter still persists the
verification token for the magic-link exchange; only the session itself is a JWT.
The user id is carried on `token.sub` and surfaced on `session.user.id` via the
`session` callback.

## Consequences

- **Positive:** Middleware stays edge-compatible and does no database work.
- **Positive:** One source of truth for gating logic (the shared `authorized`
  callback), reused by both instances.
- **Note:** Middleware only guards page routes. Server actions and route handlers
  are not covered by middleware and must call `auth()` themselves — the app-group
  layout establishes that reference pattern.
- **Trade-off:** JWT sessions cannot be revoked server-side before expiry, which
  is acceptable for this app's threat model.
