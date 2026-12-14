# 0050: Chat Lines

## Summary

Extract the React-free line layer of `@fx-/chat-ink` — line model, message layout and frames, block
layouts, markdown layout, measure, layout cache, content cleaning, theme roles, glyph sets, scroll
model and open state — into a new renderer-neutral package, `@fx-/chat-lines`, that `@fx-/chat-ink`
depends on and re-exports with no change in behavior. Segmentation and width become injectable, and
nothing touches `Intl` (or anything else a plain QuickJS isolate lacks) at load, so a second
renderer can run the same layout inside tx 3's plugin isolate.

**Spec:** [chat-lines](../specs/chat-lines/), [ink-renderer](../specs/ink-renderer/), [architecture](../specs/architecture/)
**Status:** complete
**Depends On:** 0028, 0029, 0047

## Motivation

1. tx 3 describes a plugin's screen as nodes built inside a QuickJS isolate. Laying a transcript out
   for it needs exactly the line layer `@fx-/chat-ink` already has, but that layer lives inside a
   package whose entry binds React and Ink, so a second renderer could only reach it by importing
   `packages/ink/src/lines/*` by relative path.
2. The layer is not loadable in such an isolate: `lines/measure.ts` constructs `Intl.Segmenter` at
   module load, and its default width, `string-width`, constructs another and uses `v`-flag
   `\p{RGI_Emoji}` regular expressions. A local prototype worked around this by rewriting the
   source at build time, which a published package cannot rely on.
3. One layout for both cell-grid renderers keeps what they draw identical, as
   [0019-core-extraction](./0019-core-extraction.md) did for labels and timers.

## Requirements

### Testing Requirements

This change MUST satisfy the project's standing testing rules (see
[Architecture § Testing](../specs/architecture/index.md#testing)). CI enforces these as merge gates:

- Vitest; every exported function has tests covering its spec scenarios — the existing line-layer
  tests move with the code and keep passing unchanged apart from import paths.
- Timing logic uses fake timers only; no real-clock sleeps; no `.only` / `.skip`.
- 100% lines/branches/functions/statements over `packages/*/src/**`, which now includes
  `packages/lines/src/**` (added to the coverage include list in `vitest.config.ts`).
- The cross-renderer parity test keeps passing unchanged.

Skipping or weakening any of these rules to land the PR MUST be treated as a bug in the PR, not in the
rule.

### Functional requirements

The [chat-lines spec](../specs/chat-lines/) owns the package boundary, measurement and
segmentation, content safety, roles, glyphs, scroll and open state and their scenarios; its
[layout](../specs/chat-lines/layout.md) and [markdown](../specs/chat-lines/markdown.md) documents
own the layout behavior, moved verbatim (apart from renderer-neutral wording) from the ink-renderer
spec. The [ink-renderer spec](../specs/ink-renderer/) owns what `@fx-/chat-ink` keeps and re-exports.
Those are this change's acceptance criteria. What implementing them requires of this change:

- **No behavior change in `@fx-/chat-ink`.** Every name `@fx-/chat-ink` exports today MUST still be
  exported, with the same signature (an added optional parameter aside) and defaults; the Ink
  renderer's output for every existing test fixture MUST be unchanged. A test MUST pin `@fx-/chat-ink`'s runtime export names, recorded
  before any code moves.
- **No behavior change in `apps/tui`.** It keeps importing only `@fx-/chat-core`, `@fx-/chat-agent`
  and `@fx-/chat-ink`; `@fx-/chat-lines` reaches it as a dependency of the published `@fx-/chat-ink`.
- **The extracted package is published before anything depends on it.** A published
  `@fx-/chat-ink` that depends on an unpublished `@fx-/chat-lines` breaks `tx marketplace add` for
  the terminal app (see [0048-tx-plugin-install](./0048-tx-plugin-install.md)), so the release that
  first carries this change MUST publish `@fx-/chat-lines` first. That requires, before the release
  pull request is merged, the one-time bootstrap
  [0047-npm-publishing § One-time npm bootstrap](./0047-npm-publishing.md#one-time-npm-bootstrap)
  describes, for `@fx-/chat-lines` only: a manual publish at `0.0.0` and a trusted publisher for
  `release.yml`.
- **Release wiring.** release-please's `extra-files` MUST bump `packages/lines/package.json`, and the
  publish job MUST publish `packages/lines` after `packages/core` and before `packages/ink`.
- **The load-time check.** A test MUST load the built `@fx-/chat-lines` entry in a context with
  `Intl` removed and every global frozen and run the
  [chat-lines scenario](../specs/chat-lines/index.md#scenario-lays-out-a-transcript-without-intl);
  running source modules under the test runner does not prove the built output.

## Design

### Approach

Moves from `packages/ink/src` to `packages/lines/src`, with their tests:

| From `@fx-/chat-ink` | Notes |
|---|---|
| `lines/model.ts`, `lines/layout.ts`, `lines/frames.ts`, `lines/transcript.ts` | unchanged apart from imports |
| `lines/markdown/*` | unchanged apart from imports |
| `lines/images.ts` | the provider contract types and the pure block-image layout; the kitty provider stays in ink |
| `lines/measure.ts` | segmentation injectable; default width replaced (below) |
| `sanitize.ts` | `stripControls`, `stripControlsDeep` |
| `theme.ts` | roles, appearance, theme and glyph types, the three glyph sets; `plainTheme` stays in ink as the Ink look |
| `Viewport.tsx`'s `Scroll`, `Geometry`, `firstLine`, `scrollBy`, `pageBy`, `scrollHome`, `scrollEnd` | pure; the component keeps using them |
| `Viewport.tsx`'s `useOpenState` key scheme | a React-free open-state store; `useOpenState` wraps it |

Stays in `@fx-/chat-ink`: `Lines.tsx`, `Viewport.tsx`, `Status.tsx`, `Markdown.tsx`, `mouse.ts`
(including the pure `copyText` / `highlightLine`, which only a terminal uses), the kitty provider,
`plainTheme`, the registry and everything else.

`@fx-/chat-ink`'s `lines/index.ts` and `index.ts` re-export the moved names. Where a moved function's
default argument was the string-width measure (`truncate`, `hardSplit`, `wrapText`, `wrapLines`,
`cachedMeasure`, `defaultMeasure`), ink exports a thin wrapper keeping that default; the type names
`InkAppearance`, `InkTheme`, `InkThemeRole`, `InkGlyphs` become aliases of the chat-lines types.

### Decisions

- **Segmentation travels with the measure.** `Measure` stays a function `(text) => number` and MAY
  carry a `graphemes` property; cuts, splits and wraps segment with it when present.
  - **Why**: every caller already threads a measure; a global setter would be shared mutable state,
    and a new required argument would break every host's existing measure.
  - **Alternatives considered**: a measure object `{ width, graphemes }` (breaks `Bun.stringWidth`
    as a measure); a module-level `setSegmenter` (global state across renderers in one process).
- **Default segmenter resolved on first use.** The first call looks for `Intl.Segmenter` and caches
  either a grapheme segmenter or the built-in fallback.
  - **Why**: on Node and Bun it is exactly today's segmentation (so the Ink editor and layout do not
    change); in an isolate without `Intl` it still works, with nothing constructed at load.
- **A dependency-free default width in chat-lines; `string-width` stays ink's default.** chat-lines
  ships its own width: a vendored East Asian Wide/Fullwidth range table plus Unicode property
  escapes the QuickJS regex engine supports (`\p{Extended_Pictographic}`, `\p{Emoji_Presentation}`,
  `\p{M}`, `\p{Cf}`), no `v` flag. `@fx-/chat-ink` keeps `string-width` as a dependency and wraps it
  with chat-lines' caching measure, so its widths stay exactly `string-width`'s.
  - **Why**: Ink lays out by `string-width`, so ink must keep it; `string-width` cannot load in the
    isolate, so the shared package cannot depend on it. The agreement test against `string-width`
    on the fixture corpus keeps the two in step.
  - **Alternatives considered**: depend on `get-east-asian-width` (fine at load, but its sibling
    `string-width` is the part that fails, and vendoring the table removes the last runtime
    dependency beyond core).
- **Spec text moves with the code.** The line model, layout, frames, block layouts, detail levels and
  markdown sections move from the ink-renderer spec to the chat-lines spec, as do the role list,
  glyph-set rules and content-cleaning definition; the ink-renderer spec keeps the viewport, status
  line, performance of drawing, mouse, images, composer and the `TerminalMarkdown` element, and links
  to chat-lines for the rest.
  - **Why**: one owner per rule, and the owner is the package that implements it. Images stay in the
    ink-renderer spec because only a terminal provider draws them.
- **ASCII shortcut only for widths that declare it.** Today's caching measure returns string length
  for printable ASCII whatever width it wraps, which is wrong for an injected width that counts ASCII
  otherwise. The caching measure gains an optional declaration that the wrapped width measures
  printable ASCII as one cell per character; chat-lines' default width and chat-ink's `string-width`
  wrapper declare it, so Ink keeps its fast path. A host that passes its own width without the
  declaration gets the same results as today whenever its width counts ASCII as one cell, and only
  loses the shortcut.
  - **Why**: "returns exactly what the wrapped width returns" has to hold for every width; the
    declaration is an added optional argument, so no existing call changes.
  - **Alternatives considered**: probing the width with a sample string (a probe proves nothing about
    other characters); dropping the shortcut (Ink measures every visible row on every frame).
- **Names kept.** `terminalMarkdown`, `ROW_PATH`, `NOTHING_OPEN` and the rest keep their names in
  chat-lines even where "terminal" now means "cell grid".
  - **Why**: ink re-exports them under the same names; two names for one function would be noise.
- **`@fx-/chat-lines` is published, lockstep.** It is a dependency of a published package, so it
  must be on npm; one version with the rest follows [0047](./0047-npm-publishing.md).

### Non-Goals

- Any change to what the Ink renderer or `apps/tui` draws or does.
- Moving the mouse, selection and copy logic, the images provider or the kitty protocol.
- A tx renderer (that is [0051-chat-tx](./0051-chat-tx.md)).
- Changing `@fx-/chat-core`.

## Tasks

- [x] Extract `@fx-/chat-lines` (one PR)
  - [x] Pin `@fx-/chat-ink`'s runtime export names in a test, before moving anything
  - [x] Scaffold `packages/lines` (`package.json` with `@fx-/chat-core` as its only dependency,
        `publishConfig` public with provenance, `tsdown.config.ts`, `tsconfig.json`); add it to the
        root `tsconfig.json` references, the root `build` script (after core, before ink) and the
        coverage include list
  - [x] Move model, layout, frames, transcript, markdown, images layout, measure, sanitize, theme types
        and glyph sets, scroll helpers; add the open-state store; move their tests
  - [x] Injectable segmentation on the measure; lazily resolved default segmenter with the built-in
        fallback; dependency-free default width with its wide table; agreement tests against
        `Intl.Segmenter` and `string-width` on the fixture corpus; the ASCII declaration on the
        caching measure and the injected-width scenario
  - [x] Load-time test of the built entry with `Intl` removed and globals frozen
  - [x] `@fx-/chat-ink` depends on `@fx-/chat-lines`, re-exports every moved name, keeps
        `string-width` defaults through wrappers and `Ink…` type aliases; `useOpenState` uses the store
  - [x] Release wiring: release-please `extra-files` entry, publish order in `release.yml`
  - [x] Specs: chat-lines spec and ink-renderer split as written here; mark chat-lines' status
        paragraph done; README package list
- [x] Maintainer: bootstrap `@fx-/chat-lines` on npm (manual `0.0.0` publish, trusted publisher)
      before merging the release pull request that first contains this change

## Open Questions

- [ ] **Fallback segmenter scope.** The fixture corpus covers what transcripts carry (marks, Hangul,
      emoji sequences); full UAX #29 (Indic conjuncts, prepend characters) is not attempted. Current
      default: extend the corpus when a real transcript shows a difference.

## References

- Spec: [chat-lines](../specs/chat-lines/), [ink-renderer](../specs/ink-renderer/),
  [architecture](../specs/architecture/)
- Related changes: [0028-ink-line-layout](./0028-ink-line-layout.md),
  [0029-terminal-markdown](./0029-terminal-markdown.md), [0047-npm-publishing](./0047-npm-publishing.md),
  [0048-tx-plugin-install](./0048-tx-plugin-install.md), [0051-chat-tx](./0051-chat-tx.md)
