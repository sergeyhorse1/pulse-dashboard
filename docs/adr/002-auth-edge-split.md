# ADR-002: Split auth config for edge middleware + JWT sessions

## Status

Accepted

## Context

Authentication uses Auth.js v5 with the Drizzle adapter for magic-link (email)
sign-in. Route protection runs in Next.js middleware, which executes on the edge
runtime. The Drizzle adapter pulls in the database driver, and that driver does
not run on the edge, so importing the full auth config into middleware breaks at
the runtime boundary.

A database session strategy fails from the other side: the middleware would have
to read the session out of Postgres on every request, which puts a database call
back on the edge.

## Decision

Split the configuration in two:

- `src/lib/auth.config.ts` is the edge-safe half. It holds pages, the
  `authorized` callback (route gating), the `session` callback, and an empty
  `providers` array. No adapter, no database, no env. `middleware.ts` imports
  this one.
- `src/lib/auth.ts` is Node-only (`import 'server-only'`). It spreads the shared
  config and adds the Drizzle adapter plus the real providers (Resend magic
  link, demo credentials). Route handlers and server actions import this one.

Sessions are JWTs, so the middleware verifies one from the signed cookie without
a database round-trip. The adapter still persists the verification token for the
magic-link exchange; only the session itself is a JWT. The user id rides on
`token.sub`, and the `session` callback surfaces it as `session.user.id`.

## Consequences

- **Positive:** Middleware stays edge-compatible and does no database work.
- **Positive:** Both instances share one `authorized` callback, so gating logic
  has a single home.
- **Note:** Middleware guards page routes only. Server actions and route
  handlers fall outside it and have to call `auth()` themselves; the app-group
  layout is the reference for how.
- **Trade-off:** A JWT session cannot be revoked server-side before it expires,
  which this app's threat model accepts.
