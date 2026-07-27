# ADR-003: Demo login with a hard production guard

## Status

Accepted

## Context

The product ships a demo experience so evaluators can explore the dashboard
without connecting real provider accounts. The demo account (`demo@pulse.dev`)
skips the magic-link email and signs in directly through a credentials provider.

That shortcut bypasses the normal auth flow, so production must not be able to
reach it. Not by accident, and not because someone set the enabling flag to
`true` on a production deployment.

## Decision

Gate the shortcut behind two conditions at once: `ENABLE_DEMO_LOGIN` is `true`
and `NODE_ENV` is not `production`. In production the guard throws and the flag
has no say.

The check lives in a pure function, `assertDemoLoginAllowed`, that takes the
email, the runtime mode and the flag as plain arguments, with no environment or
database access behind it. A thin wrapper binds it to the real runtime, and the
credentials provider's `authorize` calls the guard before touching the database.

Because the core is pure, a unit test walks every combination directly,
including the invariant that matters: in `production` the guard throws even with
the flag enabled. Disproof validates that test. Remove the production branch and
it fails.

## Amendment: publicly hosted demo

A portfolio deployment needs the demo account to work on a public production URL,
which the rule above forbids by design. The rule stays as it is, and a second,
separately named flag opts a deployment in instead: `ALLOW_PUBLIC_DEMO`.

The guard now allows the shortcut when `ALLOW_PUBLIC_DEMO` is `true`, or when
the runtime is not production and `ENABLE_DEMO_LOGIN` is `true`. The original
invariant survives untouched and its test still covers it: with
`ALLOW_PUBLIC_DEMO` off, production rejects the shortcut even if
`ENABLE_DEMO_LOGIN` is `true`. An `ENABLE_DEMO_LOGIN=true` that leaks into a real
production environment therefore still cannot open the bypass. Opening it takes a
deliberate second flag whose only purpose is the public demo instance.

The predicate is exported as `isDemoLoginAllowed`, and the login page reuses it
to decide whether to render the demo button, so visibility and permission cannot
drift apart.

## Amendment: the public demo account is read-only

Every visitor of a public demo instance signs into the same account, so whatever
one of them writes is what the next one sees. The worst case goes well past
cosmetic: the connect flow would let a visitor attach their own real Stripe or
GitHub account to the shared demo user, publishing their revenue to everyone who
opens the page. Smaller corruptions come from renaming the profile,
disconnecting a provider or triggering a manual sync.

Server actions are the only surface a visitor can write through, so that is where
the refusal lives. `isDemoReadOnly({ allowPublicDemo, email })` is a second pure
predicate next to `isDemoLoginAllowed`; the mutating actions call it right after
the session check and return `{ ok: false, error: "Demo is read-only." }` before
touching the database, Nango or the event bus. In `connections.ts` the check sits
inside the shared `requireSession` helper, which every mutating action in that
file already goes through, so a future one inherits it.

The predicate depends on `ALLOW_PUBLIC_DEMO`, not on the email alone. Local
development and the browser test suite sign in as `demo@pulse.dev` through
`ENABLE_DEMO_LOGIN` while `ALLOW_PUBLIC_DEMO` stays off, and there the account
must remain fully mutable, since connecting and disconnecting providers is
exactly what those runs exercise. Matching on the email alone would silently
freeze them. A unit test covers that combination, and weakening the predicate
makes it fail.

`updateAccent` is deliberately excluded. The accent lives in a cookie, so it is
per-browser: one visitor changing it cannot be seen by another, and blocking it
would only make the demo look broken.

Scheduled syncing skips the demo account too. The seed gives it three active
connections whose Nango ids are invented, so a scheduled sync can only fail: it
asks Nango for a connection that does not exist, and every run lands in
`sync_runs` as an error that the row drawer then shows as "Latest sync run:
error". The refresh crons therefore drop the demo account from the connections
they emit `sync.requested` for, and its numbers stay at whatever the seed wrote.
The filter calls the same `isDemoReadOnly` predicate the actions use, so one rule
freezes the account rather than two that can drift apart. With
`ALLOW_PUBLIC_DEMO` off the crons treat it like any other account, which is what
local development and the browser suite rely on.

## Consequences

- **Positive:** A test proves the production lockout instead of a config file
  claiming it.
- **Positive:** The guard is trivially testable without booting the auth stack.
- **Negative:** The demo user row is created on first demo sign-in if absent,
  which couples the shortcut to the users table. Acceptable, and idempotent.
- **Negative:** On a public demo instance every visitor shares one account, so
  the mutating actions have to refuse them. The controls stay visible and
  clickable and answer with a toast, which is a slightly odd experience by
  design.
- **Negative:** The connect button opens the Nango modal synchronously before the
  session token is minted, so on a public demo the modal appears and closes again
  right away, next to the refusal toast.
- **Negative:** Nothing refreshes the seeded snapshots on a public demo, so they
  age in place. The dashboard's default window is relative to today, so after a
  few months it slides past the seeded dates and shows an empty demo. The fix is
  to reseed periodically, which is a separate piece of work and not part of this
  decision.
