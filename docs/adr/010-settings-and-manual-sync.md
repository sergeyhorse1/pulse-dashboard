# ADR-010: Settings forms, appearance accent & manual sync

Status: accepted

## Context

The settings and connections screens let a signed-in user edit their profile
name, pick a theme and accent color, and trigger an on-demand sync of a connected
provider. Each of those writes state, so each needs its own authorization and
input validation, and the manual sync must not become a second, unthrottled path
into the sync pipeline.

## Decision

- **Every form validates twice with one schema.** The profile form shares a
  single zod schema between the client (`@hookform/resolvers`) and the server
  action. The action never trusts the client: it re-parses the input with the
  same schema before writing, so a bypassed or malformed client request (empty
  name, over-length name, wrong shape) is rejected server-side and nothing is
  written. The action also calls `auth()` itself, since middleware does not cover
  server actions, and scopes the update by the session user id, so a user can
  only edit their own profile.

- **Accent lives in a cookie, applied server-side.** The accent is a per-browser
  appearance preference rather than domain data, so a cookie holds it instead of
  the database. The root layout reads the cookie and stamps `data-accent` on
  `<html>` during server rendering, which applies the choice without a flash of
  the default accent. The tokens themselves are plain CSS custom properties
  overriding `--primary`. Light accents pair a saturated fill with a light
  foreground; dark accents pair a brighter fill with a dark foreground, mirroring
  the neutral dark primary, so button-label contrast clears 4.5:1 in both themes.
  Computing the oklch→sRGB→WCAG ratio for every accent verifies that, since axe
  reports oklch contrast as indeterminate. The theme itself stays with
  next-themes (class on `<html>`), and the two mechanisms compose on the same
  element.

- **Manual sync reuses the one sync funnel.** The "Sync now" button emits the
  same `sync.requested` event the cron functions emit, so it flows through the
  identical provider sync function with its concurrency limit and retry/backoff.
  There is no separate force path that skips throttling. The action authorizes
  with `auth()`, scopes by user id, and only emits when the caller owns an
  _active_ connection for that provider; a disconnected or absent connection is
  refused. The emit is best-effort: a bus failure returns an error to the UI but
  never throws, since no connection state changed.

## Consequences

- Invalid profile input is refused at the server boundary; a test proves it by
  writing invalid data the moment the server-side parse is removed.
- The accent choice survives reloads and renders without FOUC, at the cost of a
  cookie read in the root layout on every request.
- Manual and scheduled syncs share one code path, so throttling and idempotency
  guarantees hold for both. The button cannot be used to sync a provider the user
  has not connected, or someone else's connection.
