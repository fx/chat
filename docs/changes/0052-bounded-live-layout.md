# 0052: Bounded Live Layout

## Summary

Laying out a live message no longer costs more the longer its tool titles, inputs and finished blocks are. A cut stops segmenting and measuring once the text is proven too wide, a header row reads only as much of its label and detail as it can draw, finished collapsed reasoning is not wrapped at all, and a message is cleaned of control sequences once per layout, each block once per block object. What is drawn and the public API are unchanged.

**Spec:** [chat-lines](../specs/chat-lines/)
**Status:** complete
**Depends On:** 0050

## Motivation

A host streaming a message with hundreds of tool calls in a runtime without `Intl.Segmenter` lays that message out on every frame. Each header row collapsed, segmented and measured its whole text, twice, to draw a few dozen cells of it, and every block was scanned for control sequences three times per layout, although only the last block had changed.

## Requirements

### Testing Requirements

This change MUST satisfy the project's standing testing rules (see
[Architecture § Testing](../specs/architecture/index.md#testing)). CI enforces these as merge gates.

### Functional requirements

The spec owns the behavior. This change owns:

- `truncate` returns exactly what it returned before for every text, width and measure, with either segmenter. With a `cachedMeasure`, the clusters it segments and measures do not grow with the text beyond the cut. Any other measure is still asked for the whole width once.
- A header row draws exactly what it drew before, reading a bounded head of a long label or detail.
- A layout scans each block for control sequences at most once, and a block kept from the replaced message not at all. `stripControlsDeep` keeps its behavior and remembers nothing.
- Host callbacks still receive the message they were given.

## Design

### Decisions

- **Stop on proof, not on a slice.** Slicing the first N characters is not equivalent: a long run of combining or zero-width characters fits in any width. The cut walks clusters one at a time and stops once the cut is fixed and the text is known to be too wide. That needs widths that add up over clusters and are never negative, which holds for a `cachedMeasure`; an opaque measure may do anything with the whole text, so it is given the whole text.
- **A visitor, not a generator.** The segmenter hands clusters to a callback that can stop it; interpreters run generators slowly.
- **A head ends at a confirmed boundary.** Whether a grapheme boundary falls at a position depends only on the text up to and including the next code point (UAX #29). So a cluster of a prefix that is followed by another cluster in that prefix is a cluster of the whole text.
- **Remember by block object, not by message.** A streaming host replaces the message on every token but keeps its finished blocks. The clean result is kept in a `WeakMap` under the block, with a marker for a block that is already clean: an engine that counts references cannot free an entry whose value is its own key.

### Non-Goals

Live reasoning still wraps all of its text to draw the last three rows, core still collapses a whole headline before cutting it, and `@fx-/chat-ink`'s own cleaning pass per render stays.

## Tasks

- [x] Stoppable segmentation in `packages/lines/src/segment.ts` and bounded `truncate` in `packages/lines/src/measure.ts`
- [x] Bounded header rows and no wrapping of undrawn reasoning in `packages/lines/src/layout.ts`
- [x] One cleaning per layout, remembered per block, in `packages/lines/src/sanitize.ts`
- [x] Equivalence tests against the whole-text algorithm, bounded-work tests that count, and a QuickJS memory test on the built `@fx-/chat-tx` module
- [x] chat-lines spec: bounded cuts, non-negative measures, blocks replaced and never mutated
