# ADR-001: Drizzle singleton via globalThis

## Status

Accepted

## Context

Next.js development mode uses hot-module replacement (HMR), which re-executes module code on each change. Without precaution, every HMR cycle creates a new database connection, quickly exhausting the connection pool on Neon's serverless Postgres.

## Decision

Use the `globalThis` pattern to cache the Drizzle client instance across HMR reloads in development. In production, modules are only evaluated once, so the singleton is naturally maintained.

Additionally, `lib/db.ts` imports `server-only` to prevent accidental inclusion in client bundles, which would leak the `DATABASE_URL` secret.

## Consequences

- **Positive:** No connection pool exhaustion during development; single import pattern for all server code.
- **Positive:** `server-only` guard prevents database credentials from leaking to the browser bundle.
- **Negative:** The `globalThis` cast is a TypeScript escape hatch, but it's a well-established Next.js pattern and confined to one file.
