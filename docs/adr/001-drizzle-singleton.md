# ADR-001: Drizzle singleton via globalThis

## Status

Accepted

## Context

Next.js dev mode reloads modules on every change (HMR), which re-runs their
top-level code. A fresh Drizzle client per reload means a fresh connection per
reload, and the pool on Neon's serverless Postgres drains fast.

## Decision

Cache the Drizzle client on `globalThis` so it survives HMR reloads. Production
evaluates each module once, so there the singleton holds without any help.

`lib/db.ts` also imports `server-only`, which turns an accidental client-side
import into a build error rather than a leaked `DATABASE_URL`.

## Consequences

- **Positive:** Development no longer drains the connection pool, and every
  server module imports the client the same way.
- **Positive:** The `server-only` guard keeps database credentials out of the
  browser bundle.
- **Negative:** Casting `globalThis` is a TypeScript escape hatch. It is a
  common Next.js workaround, and it lives in exactly one file.
