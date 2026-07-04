# ADR-003: Demo login with a hard production guard

## Status

Accepted

## Context

The product ships a demo experience so evaluators can explore the dashboard
without connecting real provider accounts. The demo account (`demo@pulse.dev`)
skips the magic-link email and signs in directly through a credentials provider.

A direct sign-in shortcut is a bypass of the normal auth flow, so it must be
impossible to reach in production — even by accident, and even if the enabling
flag is misconfigured to `true` on a production deployment.

## Decision

Gate the shortcut behind a **double condition**: it is allowed only when
`ENABLE_DEMO_LOGIN` is `true` **and** `NODE_ENV` is not `production`. In
production the guard throws unconditionally, ignoring the flag.

The check lives in a pure function, `assertDemoLoginAllowed`, that takes the
email, the runtime mode, and the flag as plain arguments — no environment or
database access. A thin wrapper binds it to the real runtime. The credentials
provider's `authorize` calls the guard before touching the database.

Keeping the core pure lets a unit test exercise every combination directly,
including the critical invariant: in `production` the guard throws even with the
flag enabled. That test is validated by disproof — removing the production branch
makes it fail.

## Consequences

- **Positive:** The production lockout is proven by a test, not just asserted in
  config.
- **Positive:** The guard is trivially testable without booting the auth stack.
- **Negative:** The demo user row is created on first demo sign-in if absent,
  which couples the shortcut to the users table — acceptable, and idempotent.
