# ADR-012: Test layers and continuous integration

Status: accepted

## Context

The project had a growing unit suite (pure aggregation, normalizers, URL-state
parsing, server actions against a fake database), but nothing exercised the real
browser. Focus traps, click-outside, hydration and the server-side pagination
contract were all asserted indirectly, and jsdom cannot see any of them. The
repository also carried a placeholder CI workflow that ran nothing.

## Decision

- **Three layers with explicit boundaries.** Unit tests (Vitest) own pure logic
  and anything reachable with a fake database. Function-level tests drive whole
  Inngest functions through the official test engine, so step orchestration and
  the idempotent upsert are checked through the real durable-step tooling rather
  than a hand-rolled stub. End-to-end tests (Playwright, Chromium) own everything
  that needs a browser: the demo sign-in round trip, server pagination limits,
  sorting and filtering through the URL, focus containment and click-outside.

- **End-to-end runs against the development server, by design.** The demo
  shortcut throws in a production build even when the flag is on (ADR-003), so a
  production server cannot exercise the sign-in path the tests are there to
  cover. The suite therefore boots `next dev` on a dedicated port, signs in once
  in a setup project, and reuses the stored session for the remaining specs. The
  base URL is `localhost` rather than `127.0.0.1`, because the dev server treats
  the latter as a cross-origin host and blocks its own asset requests, which
  yields a rendered but completely inert page.

- **Coverage thresholds cover the logic layer.** Thresholds apply to `src/lib`
  and `src/inngest`, the code whose correctness a unit test can actually
  establish. The browser suite measures components instead; folding them into the
  same number would dilute the threshold into noise. Only containers are excluded
  (test files and the seed script). Files are never excluded by name pattern:
  dropping something like a types or constants module would quietly hide runtime
  code of the public API from the gate.

- **The thresholds are calibrated to the measured figure**, a little below it, so
  ordinary drift does not fail the build while a real regression does. They were
  validated in both directions: raising a threshold above the actual figure fails
  the run, and so does running a fraction of the suite.

- **Five independent CI jobs** (lint, types, unit tests, browser tests, build),
  so a failure names the layer that broke. In-progress runs are cancelled only
  for pull requests; on the default branch these are required checks and must not
  be interrupted. Browser binaries are cached under a key derived from the
  lockfile hash, so a version bump re-downloads and re-saves the cache instead of
  restoring a stale one.

- **The schema is applied before the browser job runs.** The workflow pushes the
  schema and loads demo data into the test database branch before starting
  Playwright; without that step the suite meets an empty account and fails for
  the wrong reason. The database URL is the one secret the browser job genuinely
  needs, since the remaining variables fall back to placeholders and nothing in
  the suite talks to those services.

## Consequences

- Overlay behaviour that jsdom silently passes (focus containment, click-outside,
  hotkey open/close) is now asserted in a real browser.
- The pagination contract is proven end to end: removing the server-side limit
  makes the browser suite fail with the full result set rendered, which is what
  manual pagination is supposed to prevent.
- The browser suite needs a live database branch, so it is the one job that
  cannot run on a fork without configuration.
- Running end-to-end against a development server costs start-up time and does
  not certify the production bundle. The production build is a separate job, and
  deploy time is where production behaviour gets verified.
