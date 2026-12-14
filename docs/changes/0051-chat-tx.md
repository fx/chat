# 0051: Chat tx Renderer

## Summary

Add `@fx-/chat-tx`, which renders a transcript as tx 3 screen nodes — row and text nodes with
foreground, background and bold (colours always `#rrggbb`, which the tx 3 host requires), click ids
for row, JSON and tool-output toggles wherever a click changes what is drawn, a theme with a default
dark look, and a scroll window — laid out by [`@fx-/chat-lines`](../specs/chat-lines/). It
ships as one dependency-free ES module plus a self-contained declaration file, published to npm with
the other libraries, so a tx 3 plugin can vendor it and import it by relative path.

**Spec:** [tx-renderer](../specs/tx-renderer/), [architecture](../specs/architecture/)
**Status:** complete
**Depends On:** 0047, 0050

## Motivation

1. tx 3 plugins describe their screen as nodes and run in a QuickJS isolate that cannot install
   packages. A chat plugin there has no way to use `@fx-/chat-ink` (React and Ink) and would have to
   re-implement transcript layout.
2. With the line layer extracted ([0050-chat-lines](./0050-chat-lines.md)), turning lines into screen
   nodes is a small, pure projection — the same relationship `@fx-/chat-ink`'s viewport has to the
   lines.
3. A local prototype proved the approach but imported `@fx-/chat-ink` source by relative path and
   patched `Intl.Segmenter` out at build time; this change is the version that can be published and
   pinned.

## Requirements

### Testing Requirements

This change MUST satisfy the project's standing testing rules (see
[Architecture § Testing](../specs/architecture/index.md#testing)). CI enforces these as merge gates:

- Vitest; every exported function has tests covering the tx-renderer spec's scenarios.
- No real-clock sleeps; the renderer starts no timers, and tests pass `now` explicitly; no `.only` /
  `.skip`.
- 100% lines/branches/functions/statements over `packages/*/src/**`, which now includes
  `packages/tx/src/**` (added to the coverage include list in `vitest.config.ts`).

Skipping or weakening any of these rules to land the PR MUST be treated as a bug in the PR, not in the
rule.

### Functional requirements

The [tx-renderer spec](../specs/tx-renderer/) owns the package boundary, the render options and
window, the node shapes, the theme mapping, the click ids and their scenarios — this change's
acceptance criteria, not restated here. What implementing them requires of this change:

- **The built file is what is tested for the boundary.** Two tests run against `dist/`, after the
  build:
  - the [bare-isolate scenario](../specs/tx-renderer/index.md#scenario-runs-in-a-bare-isolate), run
    in a real QuickJS engine (a WebAssembly build as a dev dependency), with `Intl` deleted and
    globals frozen before the module is evaluated;
  - the declaration file type-checks a consumer fixture that imports it by relative path with no
    `node_modules` in reach, and contains no `import`, `export … from`, `/// <reference` or
    `import(` type.
- **Colours are tested against the host's rule.** Besides a test per row of the spec's
  normalisation tables and its [colour scenario](../specs/tx-renderer/index.md#scenario-a-colour-the-host-would-reject-never-reaches-it),
  a test MUST render every fixture transcript at every detail level under `darkTheme` and under a
  theme of non-hex values (names, `#rgb`, `ansi256(…)`, `rgb(…)`, garbage), and assert that every
  emitted `fg` and `bg` matches `^#[0-9A-Fa-f]{6}$`: one bad value fails the plugin's whole render.
- **Release wiring.** release-please's `extra-files` MUST bump `packages/tx/package.json`; the
  publish job MUST publish `packages/tx` after `packages/ink`. The tarball's internal-dependency pin
  check passes trivially, as the package has no dependencies.
- **npm bootstrap.** Before the release pull request that first contains this change is merged, the
  maintainer MUST publish `@fx-/chat-tx` once by hand at `0.0.0` and add its trusted publisher, as
  [0047 § One-time npm bootstrap](./0047-npm-publishing.md#one-time-npm-bootstrap) describes.
- **No private references.** Fixtures, tests and the README use only invented content; nothing
  names a private tx marketplace, plugin or host. `check:no-internal-refs` covers `packages/tx`.

## Design

### Approach

- `packages/tx/src/index.ts`: node and theme types, `darkTheme`, `createChatRenderer()`, re-exports of
  chat-lines' scroll helpers, frames and glyph sets and of chat-core's message types.
- `render` builds a chat-lines layout context per call — the renderer's open-state snapshot, the
  default markdown layout, the chosen frame, glyphs and measure, no image hook, footer on the live
  message, empty hint labels (the keys are the host's) — lays the transcript out through the
  renderer's layout cache, takes the window from chat-lines' scroll helpers, and maps each line to a
  row.
- The theme handed to chat-lines (used only to resolve accents) is derived from the effective tx
  theme: each role's normalised `fg` as the appearance colour, and its `bold`. Accent spans then
  carry a colour that is already `#rrggbb`; the node mapping normalises it again anyway, since a
  host frame can set its own.
- One normalising function sits between every colour read and every node written, so no code path
  can emit a colour that skipped it.
- `click` decodes the id and toggles the chat-lines open-state store; the next `render` sees a new
  open-state version, which is part of every message's cache signature, so every message is laid out
  again once. That is chat-lines' contract; narrowing it to the toggled block would need a per-block
  version there and is not worth it for a click.
- Whether a line gets a click id is decided from its target and the render's detail level, per the
  spec's table; the line model is unchanged.

### Decisions

- **One self-contained file is the package.** `dist/chat-tx.js` and `dist/chat-tx.d.ts` are the
  whole published output (`exports["."]`); `@fx-/chat-core` and `@fx-/chat-lines` are bundled in
  and listed as dev dependencies only.
  - **Why**: a tx 3 plugin can only import relative files, so the vendorable file must stand alone;
    shipping the same file to npm consumers avoids a second build and a second behavior.
  - **Alternatives considered**: a normal package with dependencies plus a separate standalone
    build (two outputs to keep equal); a bundle attached to the GitHub release only (no npm
    version to pin, no provenance).
- **Published to npm, lockstep.** `@fx-/chat-tx` is released by the [0047](./0047-npm-publishing.md)
  workflow at the shared version.
  - **Why**: a plugin vendoring the file needs a versioned, provenance-attested source to copy it
    from (`npm pack @fx-/chat-tx@<version>`), and the bundled core and lines code is then exactly
    that release's. Excluding it would make it the only library without a pinnable artifact.
- **Bundled with tsdown, types resolved inline.** `tsdown` (already the build tool) with the two
  workspace packages marked as not external and declaration bundling set to inline their types.
  - **Why**: no new build tool; the declaration file must carry `RenderableMessage` and the
    chat-lines types itself because there is no `node_modules` beside a vendored copy.
- **Click ids are a `chat:` prefix plus encoded target, without open state.** The remainder is the
  JSON of the target's kind and keys (block id, path or row key), not its `open` flag.
  - **Why**: block ids are arbitrary strings, so JSON avoids an escaping scheme; leaving out `open`
    keeps an id stable across toggles, so a host that diffs nodes sees one id per target. The format
    stays private (the spec promises only the prefix), so it can change.
- **A tool-output click toggles the tool's row, at `collapsed` only.** The Ink viewport uses single
  clicks on output for nothing and double clicks for copying; tx has no copy, so a click on output
  closes what a click on the row opened. At `details` and `full`, chat-lines shows tool output
  whatever the row's open state, so a toggle there would change nothing visible and only surprise the
  reader when they return to `collapsed`.
  - **Why the same rule for every target**: a click id is a promise that clicking does something. Row
    toggles at `details` and `full`, and JSON members at `full`, are always open, so they carry no id
    either; JSON members at `details` fold and keep theirs. Ink's own click handling is unchanged.
  - **Alternatives considered**: ids everywhere, toggling state invisibly as the Ink viewport does
    (a click that visibly does nothing); tool output collapsing the row at every level (would need
    chat-lines to honour row state at `details`, changing Ink).
- **Theme is `fg` / `bg` / `bold` only, colours normalised.** Those are the styles a tx 3 text node
  carries; dim maps to the `muted` colour for body text and inverse to the `selection` role, as the
  spec says. The tx 3 host rejects the whole screen for any colour not written `#rrggbb`, so colours
  are normalised (`#rgb` expanded, the sixteen terminal names mapped to xterm's default palette) and
  anything else is dropped to the next source rather than passed through.
  - **Why the terminal names**: a plugin porting an Ink theme carries chalk names; mapping them is
    cheap, while dropping them would silently grey out a ported theme. Nothing in chat-core or the
    chat-lines layout this renderer drives emits a colour of its own (the only literal colour
    chat-lines sets comes from an image provider, which is not passed).
  - **Alternatives considered**: throwing on an invalid theme colour (fails the plugin at the first
    render instead of degrading); passing colours through (fails the host's validation).
- **Rows are not padded.** The host owns the layout around the transcript and knows how it wants a
  short transcript placed.
- **QuickJS in tests.** `quickjs-emscripten` (MIT, actively maintained) as a dev dependency runs
  the bundle in the engine family the host embeds.

### Non-Goals

- A composer, input handling or key bindings (the host plugin owns input).
- Timers, streaming or re-rendering on a clock (the host re-renders and passes `now`).
- Images (the text fallback only), mouse selection and copy.
- A tx 3 plugin, example marketplace or demo in this repository, and any change to tx itself.
- Any change to `@fx-/chat-ink`, `apps/tui`, `@fx-/chat`, `@fx-/chat-shadcn` or the mobile app.

## Tasks

- [x] Add `@fx-/chat-tx` (one PR)
  - [x] Scaffold `packages/tx` (`package.json` with no dependencies, dev dependencies on
        `@fx-/chat-core` and `@fx-/chat-lines`, `publishConfig` public with provenance;
        `tsdown.config.ts` emitting `dist/chat-tx.js` and an inlined `dist/chat-tx.d.ts`;
        `tsconfig.json`); root `tsconfig.json` reference, root `build` script after lines and
        ink, coverage include list
  - [x] Node and theme types, `darkTheme`, span-to-node mapping with merging of equal runs and the
        one-space empty row; tests for every mapping rule and the dimmed-output scenario
  - [x] Colour normalisation: `#rrggbb` kept, `#rgb` expanded, the sixteen names, everything else
        absent and falling through; the colour scenario; the every-fixture `^#[0-9A-Fa-f]{6}$` test
  - [x] `createChatRenderer`: options and defaults, window and geometry; layout cache reuse asserted
        by counting calls to a stable injected measure — none for an identical render with a fixed
        `now`, only the live message for a changed live message or a `now` in another second, every
        message after a `click` that returned `true`; pinned-scroll scenario
  - [x] Click ids and `click`: ids per target and detail level per the spec's table, row, JSON
        member and tool-output toggles, foreign and malformed ids, stale block ids and ids from
        another detail level, ids stable across toggles; scenarios
  - [x] Bundle tests against `dist/`: bare QuickJS isolate scenario; self-contained declaration
        file type-checking a relative-import consumer fixture
  - [x] Release wiring: release-please `extra-files` entry, publish order in `release.yml`
  - [x] Specs: mark tx-renderer's status paragraph done; README package list and a short "vendor
        into a tx 3 plugin" section
- [ ] Maintainer: bootstrap `@fx-/chat-tx` on npm (manual `0.0.0` publish, trusted publisher) before
      merging the release pull request that first contains this change

## Open Questions

- [ ] **QuickJS variant.** The test engine should match the host's (QuickJS or QuickJS-ng); both
      are available as WebAssembly builds. Current default: QuickJS-ng.
- [ ] **Cell widths and click id limits** — see [tx-renderer § Open Questions](../specs/tx-renderer/index.md#open-questions).

## References

- Spec: [tx-renderer](../specs/tx-renderer/), [chat-lines](../specs/chat-lines/),
  [architecture](../specs/architecture/)
- Related changes: [0047-npm-publishing](./0047-npm-publishing.md),
  [0050-chat-lines](./0050-chat-lines.md)
