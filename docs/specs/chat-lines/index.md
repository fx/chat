# Chat Lines

## Overview

`@fx-/chat-lines` lays a `@fx-/chat-core` transcript out as **lines** for a cell grid: lists of styled
spans with an owner, a copy join and an OPTIONAL click target, measured in terminal cells. It holds
the line model, message frames, block layouts, detail levels, the default markdown layout, the
layout cache, cell measurement, the scroll model, open state, and the theme roles and glyph sets the
spans name. It draws nothing: a renderer turns lines into its own output — `@fx-/chat-ink` into Ink
elements (see [ink-renderer](../ink-renderer/)), `@fx-/chat-tx` into tx screen nodes (see
[tx-renderer](../tx-renderer/)).

**Status: implemented** in `packages/lines` by [0050-chat-lines](../../changes/0050-chat-lines.md);
`@fx-/chat-ink` depends on it and re-exports it.

Supplementary documents (normative, same ownership rules):

- [Line layout](./layout.md) — the line model, message layout and frames, block layouts, detail
  levels.
- [Markdown layout](./markdown.md) — the default markdown-to-lines layout.

## Background

The line layer was written for the Ink viewport ([0028-ink-line-layout](../../changes/0028-ink-line-layout.md),
[0029-terminal-markdown](../../changes/0029-terminal-markdown.md)), but nothing in it needs React,
Ink or a terminal: it is a pure function from messages and a context to lines. A second cell-grid
renderer — tx 3's screen description, which a plugin builds inside a plain QuickJS isolate — needs
the same layout. Sharing it keeps what the two renderers draw identical, the way
[chat-core](../chat-core/) keeps labels and timers identical between the DOM and the terminal.

Such an isolate has no `Intl`, no timers and frozen globals, and loads only relative files, so the
package is written to run there: anything a runtime might lack is reached lazily, and the pieces
that depend on the runtime (segmentation, width) are injectable.

Behavior of activity (tool labels, plan, outcome, footer facts, live phase, placement, live tail) is
owned by [message-rendering § Agent Activity](../message-rendering/index.md#agent-activity); how a
cell grid draws it is owned by [layout](./layout.md).

## Requirements

### Package Boundary

- The package MUST be named `@fx-/chat-lines`, live at `packages/lines/`, ship ESM + `.d.ts`, and be
  published with the other libraries at the same version.
- Its only runtime dependency MUST be `@fx-/chat-core` (the root entry and `./json`). It MUST NOT
  import `react`, `react-dom`, `ink`, a JSX runtime, any `node:` module, or any DOM API — not even
  type-only.
- Loading the package MUST have no side effects beyond defining its exports: no `Intl` object is
  constructed, no timer is started, no global is read that a plain ES2022 runtime lacks, and no
  global is written.
- Everything the package exports MUST work in a runtime without `Intl`, without timers, and with
  frozen globals, given the default measure or an injected one.

#### Scenario: Lays out a transcript without Intl

- **GIVEN** a runtime with `Intl` removed and every global frozen
- **WHEN** the package is loaded and a transcript with markdown, a JSON tool result, CJK text and an
  emoji ZWJ sequence is laid out
- **THEN** loading throws nothing, and every line is no wider than the layout width by the default
  measure.

### Measurement and Segmentation

- Every width MUST be measured in terminal cells by a **measure** (text → cells) the caller passes;
  the layout never measures by string length. A measure returns a non-negative number of cells.
- Every cut, split and wrap MUST keep grapheme clusters whole, segmenting with the measure's own
  segmenter when it carries one, otherwise with the default segmenter.
- The default segmenter MUST use the runtime's grapheme segmentation (`Intl.Segmenter`) when the
  runtime has it, reached on first use rather than at load, and a built-in fallback otherwise. The
  fallback MUST agree with `Intl.Segmenter` on the fixture corpus below.
- The package MUST ship a dependency-free default cell width: 0 for controls, combining and
  enclosing marks, format characters and other zero-width code points; 2 for East Asian Wide and
  Fullwidth characters and for emoji-presentation clusters (emoji presentation by default or by
  VS16, ZWJ sequences, flags, keycaps, skin-tone sequences); 1 otherwise, East Asian Ambiguous
  included. It MUST agree with `string-width` (the measure Ink lays out by) on the fixture corpus.
- A caching measure MUST measure each distinct grapheme cluster once (bounded, starting over when
  full) and return exactly what the width it wraps returns summed over clusters. Printable ASCII MAY
  skip the width (one cell per character) only when the wrapped width is the built-in default or
  its caller declares that it measures printable ASCII as one cell per character; for any other
  width, ASCII goes through the width like all other text. Text containing an ESC or CSI character
  goes to the width whole, since stripping a sequence spans clusters.
- With a caching measure over the default segmenter, truncating text without an ESC or CSI character
  MUST segment and measure only as much of it as proves it too wide and fixes the cut; what remains
  over the whole text is one plain search for such a character. The result is the same as cutting
  after measuring the whole text. Any other measure, a caching one that carries its own segmenter
  included, is asked for the whole width.

#### Scenario: An injected width is honoured for ASCII

- **GIVEN** a width that counts every character as two cells, with no ASCII declaration
- **WHEN** a caching measure over it measures `abc`
- **THEN** the result is 6.

#### Scenario: A long title is not measured through

- **GIVEN** a caching measure over the default segmenter, a text of 100 words without control
  characters, and the same words repeated 100 times
- **WHEN** both are truncated to 20 cells
- **THEN** the results are equal, and as many clusters are segmented and measured for one as for the
  other.

#### Scenario: Fallback agrees with the runtime

- **GIVEN** the fixture corpus — ASCII, Latin with combining marks, Hangul, CJK ideographs, fullwidth
  forms, emoji with and without VS16, ZWJ families, flags, keycaps, skin tones, the shipped glyph sets
- **WHEN** each string is segmented by the fallback and by `Intl.Segmenter`, and measured by the
  default width and by `string-width`
- **THEN** the segments are identical and the widths are equal.

### Content Safety

- Every string that enters layout from a message, a tool, the model or a host (message text,
  markdown with its code blocks, tables, links and image alt text, reasoning, tool names, input and
  output, errors, attachments, footer facts, image captions) MUST be stripped of ESC sequences (CSI,
  OSC, DCS, SOS, PM, APC and others), C1 controls (U+0080–U+009F), DEL and C0 controls other than
  newline and tab before it is measured; carriage returns are removed. Widths are measured on what
  is drawn.
- An unterminated string command loses only its introducer, and the scan stays linear in the input.

### Theme Roles and Appearances

- Every span MAY name one **semantic role**, resolved by the renderer: `content`, `muted`, `strong`,
  `marker`, `chrome`, `cursor`, `positive`, `caution`, `danger`, `user`, `assistant`, `accent`,
  `code`, `link`, `selection`.
- An **appearance** is renderer-neutral: an OPTIONAL colour string (interpreted by the renderer),
  and OPTIONAL dim, bold, italic, inverse, underline and strikethrough. A **theme** maps every role
  to an appearance. Layout reads a theme only to resolve a message's accent (see
  [layout § Message Layout](./layout.md#message-layout)); every other span carries its role and is
  resolved when drawn.

### Glyphs

- Every glyph the layout draws (tool status, plan status, activity facts, the live tail's `earlier`
  marker, frames, folds, attachment, image, pending, pulse, spinner, rules, bars, markdown bullets,
  task markers and table joints) MUST be a named entry of an injected glyph set.
- The package MUST export three sets:
  - `plainGlyphs`, the default: monochrome text with no emoji-capable character (Unicode
    `Emoji=No`), so each glyph draws one cell in non-CJK terminals — `✻` thinking, `ƒ` tools,
    `§` system prompt, `☐` plan, `▣` image, `‖` queued, `⊕` attachment, `☐`/`☒` markdown tasks —
    sticking to glyphs common monospace fonts carry. Several (`§ ▣ ‖ ⊕`, `… ·` and the box drawing)
    are East Asian Width *Ambiguous*: a terminal that treats ambiguous characters as wide (common
    with CJK locales) draws them two cells, which a host there avoids with the ASCII set.
  - `asciiGlyphs`, for terminals and fonts without box-drawing or symbol glyphs.
  - `emojiGlyphs`, opt-in colour icons over the default set (`🧠` `🔧` `📜` `📋` `📷` `📎` `⏳`),
    using only `Emoji_Presentation=Yes` characters, which terminals draw and the default width
    counts as two cells.
- A test MUST hold every shipped set to these rules (ASCII digits, `#` and `*` exempt).

### Scroll and Open State

- A **scroll** state MUST be either **follow** (the window is the last lines and stays there as
  content grows) or pinned to a **top** line (content arriving below does not move the window).
  Scrolling to or past the bottom returns to follow.
- A **geometry** MUST report the total lines, the first visible line, the window's rows and the
  lines below it. Scroll helpers clamp: by lines, by pages (a page is the rows minus two lines of
  context), home, end.
- An **open state** MUST answer whether a member is open, per block (or row key) and path, and carry
  a version that changes whenever any member opens or closes (part of the layout cache key). The
  package MUST export a store that toggles members and hands out snapshots, so every renderer keys
  rows (the reserved row path) and JSON members the same way.

#### Scenario: Reading while it streams

- **GIVEN** a scroll pinned 40 lines above the bottom while a message streams
- **WHEN** 10 more lines arrive
- **THEN** the first visible line is unchanged and `below` grew by 10.

## Open Questions

- **Ambiguous-width glyphs in wide-ambiguous terminals.** Current default: counted as one cell; the
  ASCII set is the remedy.
- **Unicode version drift.** The default width's wide table and the fallback segmenter follow the
  Unicode data of the `string-width` and runtime versions the agreement tests run against; a newer
  Unicode release can move a code point until the table is refreshed.

## References

- [chat-core](../chat-core/), [message-rendering](../message-rendering/),
  [ink-renderer](../ink-renderer/), [tx-renderer](../tx-renderer/)
- Unicode UAX #29 (grapheme clusters), UAX #11 (East Asian Width), UTS #51 (emoji presentation)

## Changelog

| Date | Change | Document |
|------|--------|----------|
| 2026-12-13 | Initial spec created (planned): line layer extracted from the ink-renderer spec; injectable segmentation, dependency-free default width, no runtime globals at load; scroll model and open-state store shared by renderers | [0050-chat-lines](../../changes/0050-chat-lines.md) |
| 2026-12-13 | Implemented in `packages/lines`, published as `@fx-/chat-lines` in lockstep with the next release; the line layer leaves `@fx-/chat-ink` | [0050-chat-lines](../../changes/0050-chat-lines.md) |
| 2026-12-29 | With a caching measure over the default segmenter, truncating text without escape characters segments and measures only what settles the cut; a measure is non-negative; cleaning is remembered per block object | [0052-bounded-live-layout](../../changes/0052-bounded-live-layout.md) |
