![A token-rate gauge docked above the message composer, showing the live rate, its throughput curve, and the reading chips beside them](preview.svg)

# Xinyu Token Rate

A token-throughput gauge for the message composer. It reads the conversation this
session already loaded — no extra requests, no telemetry, no stored history.

## What it shows

The dock is one row: state mark, rate, an 8-second throughput curve, and the
readings that explain the number. TTFT only appears once a step has settled;
while the model is writing, the space goes to the current step instead of a
stale first-token time.

| Reading | Meaning |
| --- | --- |
| **Rate** | Completion tokens per second over the newest one-second window while streaming, then the settled value the provider reported |
| **Curve** | 40 buckets of 200 ms, colored segment by segment in one line (blue = writing, amber = waiting or tooling), self-scaled to the observed band |
| **Step** | Output tokens of the current or last step |
| **TTFT** | Time from step start to the first token; `≈` marks an estimate |
| **Cache** | Share of billed prompt tokens served from cache |
| **Context** | Projected pressure against the context window |

## Interaction

- Press the dock anywhere to open the detail panel; press it again, `Escape`, or
  outside the panel to close it.
- The panel is a conversation dashboard: besides the hero reading and curve,
  **Session totals** lists output, uncached input, cache read, cache write, cache
  hit and **elapsed** (each turn's span from first step start to last step
  completion, including tool calls inside the turn but excluding idle time
  waiting for the user between turns).
- It stays 404 × 404 px on desktop (narrowing to the viewport), so state changes,
  errors and steps appearing or disappearing never resize it; errors share the
  footer line and truncate with the full text on hover.
- Hover or drag across the curve to read that minute's clock time and step
  count, combined rate, output tokens, mean TTFT, total duration, input tokens
  and cache hit directly below the chart;
  leaving restores the minute-count hint. On the live curve this reads any one
  bucket, and releasing returns to the window average and peak.
- The panel curve is the **rate per minute**: measurable settled steps of this
  conversation grouped into the local clock minute they finished in, one point
  per minute, with each rate being that minute's total output over its total
  decode time; with fewer than two minutes it falls back to the
  live 8-second curve (blue for output, amber for waiting or tool calls, one
  continuous timeline per run, frozen on settlement). The dock keeps the
  8-second throughput curve while sampling live and shows the minute summary
  when reopened without live samples.
- The bar stays 36 px at every width, drops chips from right to left on narrow
  windows, and honours `prefers-reduced-motion`.

## Where the numbers come from

Streaming numbers come from the streamed characters, classified by script
(CJK, Latin, digits, code punctuation) and refined by a per-session ridge fit
against the reported usage of earlier settled steps. On 2534 replayed steps the
estimate lands at a **6.5 % median error**, and the live window rate at
**4.3 %**.

A replayed step carries no first-token stamp — the host records it from live
stream deltas only — so the settled decode window is reconstructed from step
length, output size and prompt size. Scored leave-one-session-out over 2556
steps that is a **26 % median error**, against 59 % for using the whole step
window, and it is marked `≈` wherever it appears. Every row keeps the
provider-reported token count, so totals are exact even where the rate is not.

## How the motion runs

Everything is composed CSS (`opacity`, `transform`) — no canvas, no per-frame
JavaScript. The only clock is the 200 ms sample, and it runs while the
model is running (writing, waiting, tool calls): idle, settled and error are completely still, at 0 % of the
main thread. When the window is hidden, samples are not even committed.

- The reading eases only when its whole-number digits change, so it renders
  as often as you can actually see.
- The dock keeps a single infinite loop; the other states are expressed with
  static opacity differences.
- Segment colors and the fade at both ends are drawn by the stroke gradient,
  not a container mask, and the frosted layer stays on the floating panel only —
  the bar itself uses the 94 %-opaque surface token.

## Cost

| State | CPU (above a page without the widget) | Note |
| --- | --- | --- |
| idle / settled / error | **0 %** | completely still; nothing is animating |
| writing | ~3–4 % | the curve and its head — the one loop that means "moving" |
| waiting / tooling | ~3–4 % | an amber zero-rate segment appended every 200 ms |

The memory cost is a fixed DOM and stylesheet; there is no structure that
grows while the session runs. Figures are the per-tab delta at 2× scale with
GPU compositing on, against a baseline page that already spends ~3 % on its
own rendering.

## Notes

- Only the current session is counted; switching sessions resets the curve.
- Nothing leaves the page: the plugin registers one dock slot and one locale
  namespace.
