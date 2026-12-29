# Chat Lines — Line Layout

Part of the [chat-lines spec](./index.md). Behavior of activity (tool labels, plan, outcome, footer
facts, live phase, placement, live tail) is owned by
[message-rendering § Agent Activity](../message-rendering/index.md#agent-activity); this document
owns how a cell grid draws it. What a renderer does with the lines — scrolling, drawing, hit-testing,
copying — is owned by that renderer's spec ([ink-renderer § layout](../ink-renderer/layout.md),
[tx-renderer](../tx-renderer/)).

## Line Model

A cell-grid renderer scrolls by line, draws only visible lines, maps a cell back to what is under
it, and caches finished messages. Element trees cannot be sliced by line or hit-tested, so such a
renderer draws from a laid-out **line model**.

- A **line** MUST be a list of **spans** plus metadata: its owner (message id, OPTIONAL block id), how
  it joins the previous line when copied (`soft` wrap — a space; `hard` — nothing; absent — a line
  break), whether it is pure decoration (`frame`: skipped by copy), and an OPTIONAL click **target**
  (`tool-output` of a block, a `json-toggle` with its path and open state, an `image` with its
  source, a `row-toggle` with its key).
- A **span** MUST carry text and MAY carry a theme role (resolved at render time), explicit
  attributes over the role (bold, italic, dim, underline, strikethrough, inverse), a literal colour
  (only where no role can say it), `chrome` (layout such as borders, gutters, indents and bars:
  drawn, never copied), and a per-character copy replacement (a fold marker drawn over indentation
  copies as spaces).
- Prefixing or suffixing spans onto a line MUST preserve its metadata.
- Every width is measured in terminal cells by the measure in the layout context (see
  [Measurement and Segmentation](./index.md#measurement-and-segmentation)); truncation cuts with
  `…`, and hard splits never split a grapheme cluster.

## Message Layout

- Laying out a message MUST be a pure function of the message, a layout context (width, detail
  level, placement, whether the message is live, the whole-second clock for live facts, JSON open
  state, the markdown layout, the image provider, glyphs, hint labels, custom block layouts, a
  measure) and the next message (which decides a frame's junction).
- A layout cache MUST key each message by its object identity plus a signature of everything layout
  reads (width, detail, placement, frame id, live tail, live footer, finished-activity mode,
  activity spacing, liveness and — when live — the second, the open-state and image versions, whether the next
  message shows, the host's footer facts, the hint labels, the resolved accent, the glyphs, the
  markdown layout, the measure, the image hook and the custom block layouts). Plain values (facts,
  hints, accent) count by value; the glyph set and injected functions count by identity, so hosts
  SHOULD pass stable ones (a new one lays every message out again). Finished messages MUST NOT be
  laid out again when only the live message changes. Messages and their blocks MUST be replaced,
  never mutated in place: a changed message is a new object, and so is each changed block, while
  unchanged blocks SHOULD keep their identity. Cleaning (see
  [Content Safety](./index.md#content-safety)) is remembered per block object, so a block mutated
  in place may be drawn stale or uncleaned.
- **Frames are injected.** The message frame — what surrounds a user message and an answer (box,
  gutter, footer corner, separators) — MUST be a replaceable layout slot. The package ships two:
  `compact` (the default: role glyph, rows, footer line) and an OPTIONAL `threaded` frame (user
  message in a round-cornered box with the time set into its top edge and its attachments listed;
  an answer hanging from it on a gutter with a footer corner). Frames draw only with injected roles
  and glyphs. With footer facts the threaded answer ends with a blank gutter line and the corner
  followed by the facts; without, the corner glyph alone closes the gutter right after the body
  (no empty footer line, no trailing space).
- **Activity spacing.** One blank decoration line (`frame`, never copied) MUST separate a content
  row (a non-activity block or the outcome) from an adjacent activity row, group or `earlier` row,
  on either side; consecutive activity rows are not separated. Frames draw it like any body line (the
  threaded gutter continues through it). A host MAY turn it off (on by default).
- **Adjacent paragraphs.** Two text blocks whose rows are adjacent — in either placement, including
  when the activity between them is not shown (footer-only finished activity) — MUST be separated
  by one blank line. A text block with no visible content (a stream's empty start) draws nothing
  and does not count as a paragraph. It is a paragraph break, so a copy keeps it (unlike activity spacing, which is
  decoration). It is always on — it does not follow the activity-spacing option, since without it
  two paragraphs run together.
- An answer **shows** once it has content, reasoning, an outcome, a tool call or a plan. Before that,
  a live answer in the threaded frame draws nothing (a renderer's status reports waiting); the
  compact frame keeps the pending row.
- A per-message **accent** (a role or appearance, default the `assistant` role) MUST colour a frame's
  gutter, footer corner and the live pulse; the host chooses it per message.
- Custom block kinds MUST lay out through host-supplied line layouts; without one, an inert labelled
  row (core summary label, `marker` role).

## Block Layouts

- **Reasoning:** wrapped, italic, `muted`.
- **Tool row:** one line — status glyph (success, error; a pending or running call draws the
  spinner while its message is live and the idle glyph otherwise), the label, the input when it
  adds something, the approval qualifier, then its time (duration, or live elapsed while it runs).
  Whitespace collapsed and truncated to the width; the glyph, qualifier and time are exempt from
  truncation. A call awaiting approval is not live: the idle glyph, no spinner, no ticking time.
- **Tool output box** (details and full): the output text, each line prefixed by an indented dotted
  bar (chrome), every line targeted at the block. Plain text is wrapped and dim and never cut. JSON is laid out with core's loose-JSON layout — folded in
  `details` (strings cut at 80, array members folded unless opened), open in `full`. Indentation is
  content (a copy keeps the JSON's shape); a foldable member draws a fold marker in place of its
  last indent step, its preview and a size label, and targets the toggle. Trailing non-JSON follows
  as text. Open state is per block and path (see
  [Scroll and Open State](./index.md#scroll-and-open-state)), kept by the renderer or controlled by
  the host.
- **Plan:** one row per entry — status glyph (done, active, pending), the content with a hanging
  indent; completed entries dim; an in-progress entry draws the spinner while its message is live,
  else the active glyph, dim.
- **One spinner.** Every live affordance in the transcript — live reasoning, the status row, live
  group headers, running tool rows, in-progress plan entries — MUST draw the same spinner frames,
  stepped by the same clock.
- **Outcome:** an error row `✗ <message>` (glyph injected), wrapped, `danger`, after the content.
- **Group header:** core's plan, drawn with glyphs. A tool group: the tools glyph, one call as its
  row reads (label, input, qualifier), else `N tool calls`, then — when any failed — the counts as
  `<ok> <success glyph> <failed> <error glyph>` in the positive and danger roles, then the running
  call's headline while live, then the time, each joined by the separator. A reasoning group: core's
  label (`Thought ×N · <total>`). Others: `(+N)`, icon, label, timer and rate as before.
- **One header row ≤ width.** A header is one line no wider than its width: the label (and detail)
  is cut first, but once the label would drop below 16 cells (or its whole width, if shorter) the
  time or rate goes, then the tool counts — and when the counts carried a failure, the label is
  drawn in the danger role instead.
- **Earlier row:** the `earlier` glyph (a `marker`, chrome; none when empty), then core's label,
  `muted`.
- **Footer:** the planned facts joined by a separator, with fact glyphs (reasoning, plan, tools) from
  the glyph set, then host-labelled hints: `retry` with an outcome, `details` when collapsed with
  activity, `openAll` in details with tool output, `close` in details or full. Hint labels default to
  empty, since the keys are the host's. A host MAY add its own facts per message and detail level
  (e.g. a turn id in details); they come after the message's facts and before the hints.

## Detail Levels

Three levels apply to every message laid out:

| Level | Finished message | Live message |
|---|---|---|
| `collapsed` | content; activity in its rows and footer facts (or, by host option, footer facts only — every activity row hidden when the footer shows) | content; the live tail (reasoning while nothing else arrived, the plan, the newest tool rows after an `earlier` row) |
| `details` | everything; JSON folded | same |
| `full` | everything; JSON open, nothing cut | same |

Per-member JSON opening is independent of the level and persists as long as the renderer keeps its
open state.
