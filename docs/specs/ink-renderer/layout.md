# Ink Renderer — Line Viewport

Part of the [ink-renderer spec](./index.md). The line model, message layout and frames, block
layouts and detail levels are owned by [chat-lines § layout](../chat-lines/layout.md), and the scroll
model and open state by [chat-lines § Scroll and Open State](../chat-lines/index.md#scroll-and-open-state);
this document owns how the Ink renderer scrolls, draws and reports them. Element-based custom block
renderers apply to the inline transcript only; the viewport lays custom blocks out through
chat-lines' custom block layouts.

## Viewport

- The viewport MUST render exactly its given height and draw only the lines in its window, placed
  by chat-lines' scroll state (follow, or pinned to a top line).
- Any message MAY be redrawn (width, detail, a toggle, an image arriving); there is no static output.
- The host owns scroll state (controlled) and receives the geometry; the package re-exports
  chat-lines' scroll helpers.
- An empty state renders when there are no lines — including a live answer that shows nothing yet
  as the only message.
- The rendered window MUST be memoised on a shape signature (message count, the live message's
  revision, width, detail, open/image versions, the live second, the window, the selection), so a
  keystroke in a sibling composer does not rebuild the transcript.
- The viewport's own keys (when focused and not consumed by the composer or the host): PgUp/PgDn
  page, Shift+↑/↓ scroll three lines, Home/End top/follow when there is no composer or it is empty,
  Ctrl+T cycles detail (reported to the host). A host MAY remap or disable them.
- A hook MUST expose the laid-out lines and geometry for hosts that draw extra chrome or hit-test.

## Status Line, Pending Rows, Empty State

- **Status line:** a full-width rule with a label set into it near the left, cut to fit. While a
  message is live: the pulse (frames from the glyph set, one step per clock tick, in the accent),
  the live phase (`waiting`, `thinking`, `running <tool label and input as its row reads them,
  ≤32 cells>`, `awaiting approval <the same>`, `writing`, or a host
  label per phase), whole elapsed seconds, the tool count, an OPTIONAL slow-phase hint after a
  host-given delay, then host facts. Not live: a host notice (`✓`/`✗` in its tone), else the host's
  own state label and `↓ N more` (either or both), else a plain rule.
- **Pending rows** (for hosts that queue messages typed while an answer streams): at most a host
  maximum (default 3), newest last; each row the pending glyph, `+N` on the first row when more are
  hidden, an attachment count when present, then the collapsed text, truncated and dim.
- **Empty state:** title in the accent, subtitle and notes muted, centred in the viewport.

## Performance

- Everything that animates (pulse, live facts, timers, spinners) MUST follow the shared clock when
  the host provides one, and start no interval of its own then.
- Lines MUST render as runs that keep terminal width measurement on its fast path: consecutive ASCII
  spans as one run, each non-ASCII stretch as its own run, long repeats of one character cut into
  fixed short chunks, the split cached per line, and each line in a one-row clipped box (layout
  already wrapped it). Runs MUST be sibling text nodes: Ink merges nested text into one string per
  line before measuring it.
- Coalescing stream deltas is the host's (it owns the stream); the viewport stays correct when
  deltas are batched.
- The default measure MUST return exactly `string-width`'s widths (what Ink lays out by): it is
  chat-lines' caching measure over `string-width`, so each distinct grapheme cluster is measured
  once. Ink's own measuring uses the host's `string-width`; on Bun the host should make that fast
  too.
