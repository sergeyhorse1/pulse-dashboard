# ADR-008: Chart rendering, palette & delta contrast

Status: accepted

## Context

The dashboard has two charts, a daily-revenue area chart and a per-provider
revenue donut, both built on shadcn/charts (Recharts). Recharts is heavy, so it
must not weigh down the initial load (Lighthouse ≥ 90). The KPI delta text is
colored green and red, and the base palette is authored in `oklch()`, which axe
reports as `incomplete` for contrast and thereby hides real failures.

## Decision

- **Lazy client charts.** Each chart is its own `"use client"` file. A client
  wrapper (`dashboard-charts.tsx`) loads them with `next/dynamic({ ssr: false })`
  behind a skeleton, so Recharts is not server-rendered and does not hydrate with
  the rest of the dashboard. The KPI cards and page shell stay in the server
  component. Measured: Lighthouse mobile Performance 90 on the production build.
- **Validated categorical palette.** The base neutral theme ships a grayscale
  `--chart-1..5` (`chart-1 ≈ white`), which is invisible on a white card. We
  replaced it with a colorblind-safe categorical palette (worst adjacent CVD ΔE
  24.2 light, 10.3 dark), stepped separately for each surface. The donut carries
  identity in its legend labels rather than in color alone, so slots that sit
  below 3:1 on the light surface still read.
- **Delta emphasis tokens (contrast by computation).** Delta text uses
  `--success-emphasis` / `--destructive-emphasis` rather than the fill tokens
  `--success` / `--destructive`. A semantic fill token fails as _text_ color:
  base `--success` on a light card is 3.77:1 (< 4.5). The emphasis tokens are
  verified by computing the WCAG ratio from oklch, which axe cannot do, in both
  themes:

  | pair (delta text on card) | light | dark |
  | ------------------------- | ----- | ---- |
  | success-emphasis (↑)      | 5.05  | 7.07 |
  | destructive-emphasis (↓)  | 5.98  | 6.21 |

  A second method confirms it against the rendered production DOM: reading the
  browser-resolved sRGB of the delta text and card background gives the same
  ratios. An arrow icon and a sign carry direction as well, never color alone
  (1.4.1).

- **Motion.** The Recharts mount animation is decorative, so a SSR-safe
  `useSyncExternalStore` hook disables it under `prefers-reduced-motion`.

## Date range picker (rdp@10)

The picker is a Base UI Popover plus a react-day-picker@10 calendar. In rdp@10
the selection state lands on the `<td>` cell (`data-selected`, `range_*` slots),
and the shadcn calendar derives the day-button fill from those modifiers
(`data-range-start/-end/-middle`, `data-selected-single`). Computed-paint on the
production build verifies it: a selected day's button background is an opaque
fill (`rgb(23,23,23)`, alpha 255) at 375, 768 and 1280 px. Unit tests and axe do
not see this, so it is checked on rendered pixels. Selecting a range writes
`from`/`to` to the URL, which re-renders the whole dashboard (single source of
state, ADR-004).

## Consequences

- Charts add no bundle weight to first paint; they stream in after the shell.
- Swapping the brand palette means re-running the palette validator against both
  card surfaces and keeping the slot order that maximizes CVD separation.
- With one revenue provider (Stripe) the donut is a single labeled ring. It grows
  into a real breakdown as more monetized providers connect.
