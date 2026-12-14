# tx Renderer

## Overview

`@fx-/chat-tx` renders a `@fx-/chat-core` transcript as **tx 3 screen nodes**: one row node per laid-out
line, each holding styled text nodes, with an OPTIONAL click id the renderer understands when the
host reports it back. It lays out with [chat-lines](../chat-lines/), so it draws exactly what the
Ink viewport draws, in the colours a tx screen node can carry. It ships as one dependency-free ES
module and one declaration file that a tx 3 plugin vendors and imports by relative path.

**Status: implemented** in `packages/tx` by [0051-chat-tx](../../changes/0051-chat-tx.md); published
as `@fx-/chat-tx` in lockstep with the next release.

## Background

tx 3 describes a plugin's screen as data rather than React elements, and runs plugins in a plain
QuickJS isolate. What this package needs from it, and nothing more:

- The isolate has no `Intl`, no timers and frozen globals, and loads only relative `.ts`, `.mts`,
  `.js` and `.mjs` files — a plugin cannot install packages.
- A screen is built from nodes; the two this package emits are `text` (a string with a foreground,
  a background and bold) and `row` (text nodes laid out left to right). The host validates a
  foreground or background colour as exactly `#rrggbb`: any other value — a colour name, `#abc` —
  makes the whole screen description invalid and fails the plugin's render. It ignores style keys
  it does not know; only an unknown node type is rejected.
- A node MAY carry a `click` id. The host reports a click on it to the plugin's event handler with
  that id; the plugin decides what it means.

The renderer owns no input, no composer and no stream: the host plugin owns those, and calls the
renderer whenever it wants a new screen (a delta arrived, the terminal resized, the user scrolled or
clicked).

Related: [chat-lines](../chat-lines/) (the layout), [ink-renderer](../ink-renderer/) (the other
cell-grid renderer), [architecture](../architecture/) (build and release).

## Requirements

### Package Boundary

- The package MUST be named `@fx-/chat-tx`, live at `packages/tx/`, and be published with the other
  libraries at the same version, with no dependencies and no peer dependencies.
- It MUST ship exactly one ES module and one declaration file. The module MUST contain no `import`
  or `export … from` of another module and no dynamic `import()`; the declaration file MUST NOT
  import or reference another module or package. `@fx-/chat-core` and `@fx-/chat-lines` of the same
  release are bundled in.
- The module MUST load and render in a plain QuickJS isolate with `Intl` absent, no timers, no
  `node:` modules, no DOM, and every global frozen. Loading it MUST have no side effects beyond
  defining its exports.
- The package MUST declare the node types it emits itself and MUST NOT depend on tx's own type
  declarations. The tx 3 host ignores style keys it does not know, so `click` renders on a host that
  does not act on it.

#### Scenario: Runs in a bare isolate

- **GIVEN** the built module copied alone into a QuickJS isolate with `Intl` deleted and globals
  frozen
- **WHEN** it is imported and a renderer renders a transcript with markdown, a JSON tool result, CJK
  text and an emoji
- **THEN** it returns rows, and nothing was thrown, scheduled or written to a global.

### Rendering

- `createChatRenderer()` MUST return a renderer with `render(messages, options)` and `click(id)`.
  Each renderer keeps its own open state and layout cache for its lifetime; a host renders a new
  conversation with a new renderer.
- `render` MUST lay the messages out with chat-lines at `options.width` and return the rows of the
  window and its geometry (total lines, first visible line, rows, lines below — see
  [chat-lines § Scroll and Open State](../chat-lines/index.md#scroll-and-open-state)). The window is
  at most `options.height` rows, placed by `options.scroll` (default follow); rows are not padded
  to the height.
- Options:

  | Option | Default | Meaning |
  |---|---|---|
  | `width`, `height` | required | Cells available; a width below 1 lays out at 1. |
  | `scroll` | follow | chat-lines scroll state. |
  | `streamingId` | none | The live message's id. |
  | `now` | the current time | Clock for live facts, timers and the spinner frame (whole seconds). |
  | `detail` | `collapsed` | chat-lines detail level. |
  | `theme` | `darkTheme` | Role appearances (see Theme); a partial theme replaces only the roles it names. |
  | `glyphs` | `plainGlyphs` | A chat-lines glyph set. |
  | `frame` | compact | A chat-lines message frame; the package re-exports both shipped frames. |
  | `measure` | chat-lines' default | Cell measure, for a host whose cell widths differ. |

- The renderer MUST start no timer. A live message animates only when the host renders again with a
  later `now`.
- A render MUST lay a message out again only when an input of its layout changed since this renderer
  last laid it out — the inputs being those of chat-lines' layout cache signature (see
  [chat-lines § Message Layout](../chat-lines/layout.md#message-layout)), taken from the
  **effective** options: defaults applied, the resolved `now` (whose whole second only a live message
  reads), and the renderer's open-state version, which every message's signature carries. So, with
  the same message objects, the same effective options and no state-changing `click` in between, no
  message is laid out again; with only the live message changed, only it is; a `now` that moved to
  another second lays out only the live message again; and a `click` that returned `true` lays every
  message out again on the next render.
- Images render as their text fallback (glyph, alt, source): the renderer passes chat-lines no image
  hook.
- The package MUST re-export the scroll helpers, the shipped frames and glyph sets, and the message
  types it accepts, inlined into its declaration file.

#### Scenario: Pinned while it streams

- **GIVEN** a transcript rendered with `scroll` pinned 10 lines above the bottom
- **WHEN** the live message grows by 5 lines and the host renders with the same scroll
- **THEN** the returned rows are the same lines as before and `below` grew by 5.

### Screen Nodes

- Each line MUST become one `row` node whose children are `text` nodes, in span order; consecutive
  spans that resolve to the same appearance MUST be merged into one text node.
- A row MUST hold at least one text node: a line with no visible text becomes a row with a single
  space, so a host that sizes rows by their content still draws one row per line.
- Text nodes MUST carry only `type`, `text` and, when set, `fg`, `bg` and `bold`; rows only `type`,
  `children` and, when the line has one, `click`. Text is the span text as chat-lines produced it
  (already cleaned of controls).

### Theme

- A theme MUST map every chat-lines role to an appearance of OPTIONAL `fg`, `bg` and `bold`. The
  package MUST export `darkTheme`, a default for a dark background whose every role sets `fg`, and
  any `bg` it sets, as a `#rrggbb` colour.
- Every `fg` and `bg` the renderer emits MUST be exactly `#` and six hexadecimal digits (either
  case). Every colour it reads — a theme's, a span's literal colour, an explicit appearance's colour —
  MUST first be normalised, and a colour that does not normalise counts as absent:

  | Colour read | Emitted |
  |---|---|
  | `#rrggbb` | as written |
  | `#rgb` | each digit doubled (`#abc` → `#aabbcc`) |
  | one of the sixteen terminal colour names, in any case | its fixed value below |
  | anything else (`ansi256(…)`, `rgb(…)`, other names, `#rgba`, …) | absent |

  | Name | Value | Name | Value |
  |---|---|---|---|
  | `black` | `#000000` | `gray`, `grey`, `blackBright` | `#7f7f7f` |
  | `red` | `#cd0000` | `redBright` | `#ff0000` |
  | `green` | `#00cd00` | `greenBright` | `#00ff00` |
  | `yellow` | `#cdcd00` | `yellowBright` | `#ffff00` |
  | `blue` | `#0000ee` | `blueBright` | `#5c5cff` |
  | `magenta` | `#cd00cd` | `magentaBright` | `#ff00ff` |
  | `cyan` | `#00cdcd` | `cyanBright` | `#00ffff` |
  | `white` | `#e5e5e5` | `whiteBright` | `#ffffff` |

  In the layout this renderer drives, chat-core and chat-lines put no literal colour on a span (the
  only one chat-lines sets comes from an image provider, which this renderer does not pass); literal
  and explicit colours reach a span from a host's theme and from a host's own message frame.
- A span MUST resolve to a node appearance as follows, each colour normalised and an absent one
  falling through to the next source:
  - `fg`: the span's literal colour, else its explicit appearance's colour (a message accent), else
    its role's `fg`, else the `content` role's `fg`, else none.
  - `dim`, when the span has no literal or explicit colour and its role is `content` or none: the
    `muted` role's `fg`. A dim span in any other role keeps that role's colour, since the role names
    a meaning the colour carries.
  - `bg`: the role's `bg`, else none.
  - `bold`: the span's own bold when set (including an explicit `false`), else its explicit
    appearance's, else the role's.
  - `inverse`: the `selection` role's appearance replaces `fg` and `bg`.
  - Italic, underline and strikethrough are not drawn: a screen node cannot carry them.
- Accents resolve through the theme: a message's accent role (default `assistant`) colours its
  frame gutter and footer corner with that role's `fg`.

#### Scenario: A colour the host would reject never reaches it

- **GIVEN** a theme whose `link` role sets `fg: 'blue'` and whose `code` role sets `fg: '#fa0'`, and a
  host frame whose gutter span carries the literal colour `ansi256(42)` in the `chrome` role
- **WHEN** a message with a link and a code span renders in that frame
- **THEN** the link's text node carries `fg: '#0000ee'`, the code's `fg: '#ffaa00'`, the gutter's the
  `chrome` role's `fg`, and no node carries a colour other than `#` and six hexadecimal digits.

#### Scenario: Dimmed tool output reads as muted

- **GIVEN** the default theme and a finished tool call whose output is open
- **WHEN** it renders
- **THEN** the output text nodes carry the `muted` role's `fg`, and the success glyph carries the
  `positive` role's `fg`.

### Clicks

- A row MUST carry a `click` id exactly when a click on its line changes what is drawn at the
  current detail level; other lines carry none. Per level:

  | Line target | `collapsed` | `details` | `full` |
  |---|---|---|---|
  | row toggle (reasoning, group, tool row) | id | none — rows are always open | none — rows are always open |
  | JSON member toggle | id | id — members fold unless opened | none — every member is open |
  | tool output | id — closes the output a click opened | none — output always shows | none — output always shows |
  | anything else, or no target | none | none | none |
- Every click id MUST begin with `chat:`. The rest is private to the renderer and MAY change between
  versions; a host passes ids back unchanged and MUST NOT build them. The id for a target MUST NOT
  change when the target's open state does.
- `click(id)` MUST, for an id of this renderer:
  - a row toggle: open or close that row (the same rows the Ink viewport toggles on a click);
  - a JSON member toggle: open or close that member;
  - a tool output: open or close the tool's row; ids appear on output lines only at `collapsed`,
    where the output shows only because its row is open, so the click closes it.

  It MUST then return `true`. For any other string — another prefix, or a malformed remainder — it
  MUST change nothing and return `false`, leaving the click to the host. An id whose block is no
  longer in the transcript, or one rendered at another detail level, still toggles state and returns
  `true`.
- Open state MUST persist across renders of one renderer, and an opened member MUST stay open when
  the detail level changes and changes back.

#### Scenario: Opening a tool's output

- **GIVEN** a collapsed transcript with a finished tool call that has output
- **WHEN** the host calls `click` with the tool row's id and renders again
- **THEN** `click` returned `true` and the output lines follow the tool row, each with a click id.

#### Scenario: Only clicks that change something carry ids

- **GIVEN** a finished answer with reasoning and a tool call whose JSON output has a folded array
  member
- **WHEN** it renders at `details`, and again at `full`
- **THEN** at `details` only the folded member's row carries a click id, and at `full` no row does.

#### Scenario: Foreign ids are the host's

- **GIVEN** a renderer
- **WHEN** the host calls `click('send')`
- **THEN** it returns `false` and the next render is unchanged.

## Open Questions

- **Cell widths.** The host measures cells itself; where its table differs from chat-lines' default
  width (ambiguous-width glyphs, newer emoji), a line can overrun by a cell. A host can pass its own
  measure.
- **Click id limits.** The tx 3 host does not act on `click` yet (it ignores the key); ids are short
  ASCII-prefixed strings carrying block ids, and any length or character limit the host adopts when
  it does is unknown.

## References

- [chat-lines](../chat-lines/), [ink-renderer](../ink-renderer/), [architecture](../architecture/)

## Changelog

| Date | Change | Document |
|------|--------|----------|
| 2026-12-13 | Initial spec created (planned) | [0051-chat-tx](../../changes/0051-chat-tx.md) |
| 2026-12-13 | Implemented in `packages/tx`; published as `@fx-/chat-tx` in lockstep with the next release | [0051-chat-tx](../../changes/0051-chat-tx.md) |
