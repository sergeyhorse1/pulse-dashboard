# ADR-011: Loading skeletons, empty states, toasts & surface depth

Status: accepted

## Context

The app screens worked but were bare on the edges: a blank frame while a server
component streamed, a wall of zeros for a user with nothing connected, inline
text feedback that competed with the content, and flat white-on-white cards. This
pass fills in the missing states and lifts the visual hierarchy without touching
data flow or the validated color contrast.

## Decision

- **Route-level `loading.tsx` skeletons mirror real geometry.** Each server
  screen (dashboard, metrics, connections, settings) gets a skeleton that reuses
  the same `Card`, grid and list wrappers as the real content, so the layout does
  not shift when the page resolves (CLS≈0). The skeleton shimmer is decorative,
  so it drops to no animation under `prefers-reduced-motion`.

- **A single `EmptyState` primitive.** It takes an icon (decorative and
  `aria-hidden`, since the meaning is in the text), a title, a description, and
  either a link action or a custom action slot. The dashboard shows it when the
  user has no connections at all, counted in parallel with the data query so it
  costs no extra TTFB, and points them to Connections. The charts and the metrics
  table use it for the no-data and no-match cases; the metrics table
  distinguishes an active-filter miss (offering "Clear filters") from a genuinely
  empty account (offering "Connect a provider").

- **Server-action results speak through toasts.** Connect, disconnect, manual
  sync, and the profile and accent saves report success and failure with sonner
  toasts rather than inline banners, which takes transient text out of the
  layout. Field-level form validation stays inline where it belongs, next to the
  input. The toaster inherits the next-themes theme and our popover surface
  tokens, so toast text keeps the validated popover-foreground/popover contrast
  in both themes.

- **Depth via an off-white app background.** The page background moves to
  `oklch(0.985 0 0)` while cards stay pure white, so a soft tinted shadow reads
  the cards as raised (weaker in dark, never pure black) instead of a ring doing
  that work alone. Shifting the background moves every on-surface pair, so we
  re-verified all of them by computing the oklch→sRGB→WCAG ratio in both themes,
  since axe reports oklch contrast as indeterminate. The tightest new pair,
  muted-foreground on the background, is 4.85:1.

- **One motion vocabulary.** Two easing tokens (`--ease-out` for entering
  transitions, `--ease-drawer` for the sheet) replace ad-hoc curves; the button
  swaps `transition-all` for an explicit property list on `ease-out`, and the
  recharts draw-in is pinned to 450ms ease-out (0ms under reduced motion) instead
  of the ~1500ms default.

- **Charts mount after first paint.** The two recharts panels are the heaviest
  client code on the dashboard and are secondary to the KPI numbers, so they
  mount on `requestIdleCallback` with a matched skeleton holding their geometry
  until then. That keeps the recharts chunk off the LCP critical path: the
  largest contentful paint is the top KPI number, and enlarging that number had
  made it the definitive LCP element, gated on the dashboard's hydration graph.
  The toaster is lazy for the same reason. This measurably lowered
  simulated-mobile LCP (~1s) without changing what renders.

## Consequences

- Navigation shows a matched skeleton and settles without a jump; wrapper reuse
  covers the transition structurally, so no hand-tuned height is involved.
- Empty screens now explain themselves and route the user to the next action.
- Feedback no longer reflows content, at the cost of a client toaster mounted in
  the app layout.
- The identity accent (a brand color) is deliberately left out of this pass. It
  would change tokens and needs an explicit decision of its own; the accent
  picker keeps the neutral primary as its default.
