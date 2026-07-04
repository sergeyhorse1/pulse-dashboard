# ADR-004: Dashboard state lives in URL searchParams

## Status

Accepted

## Context

The dashboard exposes a set of view controls — date range, active providers,
sort field and order, a search term, and pagination. This state needs to be
shareable, bookmarkable, survive a reload, and stay in sync with server
components that read it directly during render.

Holding it in React `useState` would make none of those true: a reload loses it,
a link can't carry it, and a server component can't see client state. It would
also split ownership between client and server for the same values.

`searchParams` is untrusted input. A hand-crafted or mangled URL
(`?from=garbage&providers=;DROP&sort=../`, extra or typo'd keys, repeated keys)
must never crash the page or return a 500 — it must degrade to safe defaults.

## Decision

Treat the URL query string as the **single source of truth** for dashboard view
state. Parse it through a Zod schema in `lib/search-params.ts`
(`parseDashboardParams`) that returns a fully-typed, fully-defaulted object.

Robustness is per-field: every field carries `.catch(default)` (and `.default`
for absence), so `.parse` cannot throw on any input. Unknown keys are ignored;
providers are filtered to the known enum and de-duplicated; a repeated key takes
its first value; `page` is coerced and clamped. A canonical serializer
(`dashboardParamsToSearchParams`) writes only non-default values, keeping shared
URLs clean and round-trip stable.

The safety must come from `.catch`/`.default`, not from `.passthrough`. Removing
a `.catch` makes `.parse` throw on hostile input, which reddens the hostile-input
tests — the guarantee is proven by disproof, not asserted.

## Consequences

- **Positive:** State is shareable, bookmarkable, reload-safe, and readable by
  server components with no client round-trip.
- **Positive:** A malformed URL yields safe defaults instead of a crash, proven
  by adversarial tests (`search-params.test.ts`).
- **Negative:** Every stateful control must read from and write to the URL rather
  than local state — a deliberate constraint that later table/chart work follows.
- **Note:** Provider and metric value lists are duplicated as flat constants here
  rather than imported from the Drizzle schema, to keep the ORM out of the client
  bundle for these helpers. The schema enums remain the source of truth.
