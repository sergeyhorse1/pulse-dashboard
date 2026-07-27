# ADR-004: Dashboard state lives in URL searchParams

## Status

Accepted

## Context

The dashboard exposes a set of view controls: date range, active providers, sort
field and order, a search term, and pagination. That state has to be shareable,
bookmarkable, survive a reload, and stay in sync with server components that read
it directly during render.

React `useState` gets none of that right. A reload loses it, a link cannot carry
it, and a server component cannot see client state. It also splits ownership of
the same values between client and server.

`searchParams` is untrusted input. A hand-crafted or mangled URL
(`?from=garbage&providers=;DROP&sort=../`, extra or typo'd keys, repeated keys)
has to degrade to safe defaults rather than crash the page or return a 500.

## Decision

Treat the URL query string as the single source of truth for dashboard view
state. Parse it through a Zod schema in `lib/search-params.ts`
(`parseDashboardParams`) that returns a fully-typed, fully-defaulted object.

Each field defends itself: every one carries `.catch(default)` (and `.default`
for absence), so `.parse` cannot throw on any input. Unknown keys are ignored,
providers are filtered to the known enum and de-duplicated, a repeated key takes
its first value, and `page` is coerced and clamped. A canonical serializer
(`dashboardParamsToSearchParams`) writes only non-default values, which keeps
shared URLs clean and round-trip stable.

The safety has to come from `.catch`/`.default`, not from `.passthrough`.
Removing a `.catch` makes `.parse` throw on hostile input and reddens the
hostile-input tests, so disproof backs the guarantee.

## Consequences

- **Positive:** State is shareable, bookmarkable, reload-safe, and readable by
  server components with no client round-trip.
- **Positive:** A malformed URL yields safe defaults instead of a crash, proven
  by adversarial tests (`search-params.test.ts`).
- **Negative:** Every stateful control has to read from and write to the URL
  rather than local state. That is a deliberate constraint, and later table and
  chart work follows it.
- **Note:** Provider and metric value lists are duplicated as flat constants here
  rather than imported from the Drizzle schema, which keeps the ORM out of the
  client bundle for these helpers. The schema enums remain the source of truth.
