# ADR-009: Server-driven pagination & query strategy for the metrics table

Status: accepted

## Context

The metrics screen lists every metric snapshot for the signed-in user, which runs
to tens of thousands of rows at scale. It needs sorting, provider/metric/date
filters, search and pagination, all reflected in the URL (ADR-004). Two forces
shape the design: the client must never receive more than one page of rows, and
the largest contentful paint has to stay fast (Lighthouse ≥ 90) despite the data
living in a network-remote Postgres.

## Decision

- **One page per request, enforced on the server.** `getMetrics` runs the query
  with `LIMIT pageSize OFFSET (page-1)*pageSize`. Page size is parsed from the
  URL and clamped to a hard ceiling (100), so a hostile `?pageSize=99999` still
  returns at most 100 rows. The Tanstack Table runs in manual mode
  (`manualPagination/Sorting/Filtering = true`) and renders only the rows it is
  given, never re-paginating client-side.

- **Self-authorizing action.** Middleware does not cover server actions, so
  `getMetrics` calls `auth()` itself and scopes every query by the session user
  id. Untrusted URL input is validated with the same zod schema the page uses
  before it touches the database; broken input degrades to safe defaults, never
  a 500.

- **Single windowed-count query.** The rows query also selects `count(*) over()`,
  so the total row count travels back with the page in one round trip instead of
  a separate `SELECT count(*)`. This matters because the Neon HTTP driver is
  network-bound: halving the round trips roughly halves time-to-first-byte on the
  server-rendered page. A fallback count query runs only in the rare case of an
  empty non-first page (paging past the end).

- **Dedicated sort indexes.** The existing composite index leads with
  `provider, metric`, so it cannot order a user's rows by `date` or `value`, and
  the planner fell back to a sequential scan. Two indexes, `(user_id, date)` and
  `(user_id, value)`, turn the paged query into an index scan. Verified with
  `EXPLAIN ANALYZE` on 100k seeded rows: the date-sorted page is an
  `Index Scan Backward using idx_snapshot_user_date`, server-side execution
  ~0.09 ms, against ~50 ms for the composite-only seq scan. A stable `id`
  tiebreaker is appended to the sort so `OFFSET` pagination never skips or
  repeats a row.

- **Server-driven table, lazy query client.** The page (a server component)
  fetches the current page and passes it down, so the table is server-rendered
  with data and the LCP element paints immediately instead of waiting on a client
  fetch. URL navigation re-runs the server component with the new selection.
  Tanstack Query is loaded lazily, only inside the row-detail drawer, which
  fetches the snapshot's latest sync run on demand and stays out of the initial
  bundle.

- **View options in localStorage.** Column visibility is a per-viewer preference
  rather than shared query state, so it lives in `localStorage` (read via
  `useSyncExternalStore`), separate from the URL.

## Consequences

- The table always shows one page; the ≤ pageSize invariant is proven by a test
  whose expectation fails the moment the `LIMIT` is removed.
- Sorted paging scales: an index scan instead of a full scan per page.
- Client bundle stays light, and the heavy fetching library only loads on
  interaction.
- Sorting is limited to `date` and `value`, the columns with supporting indexes;
  adding another sortable column means adding its index.
