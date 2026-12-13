/**
 * Terminal-cell measurement as Ink lays out: `@fx-/chat-lines`' caching
 * measure over `string-width`, so a wrapped line ends exactly where Ink's
 * edge is. The cutting helpers are chat-lines' own, defaulting to this
 * measure instead of chat-lines' built-in width.
 */
import {
  type Measure,
  type WrappedRow,
  cachedMeasure as linesCachedMeasure,
  hardSplit as linesHardSplit,
  truncate as linesTruncate,
  wrapLines as linesWrapLines,
  wrapText as linesWrapText,
} from '@fx-/chat-lines'
import stringWidth from 'string-width'

export type { Measure, WrappedRow }
export { firstGrapheme, graphemes } from '@fx-/chat-lines'

/**
 * `width`'s results (default: `string-width`, which Ink measures with), with
 * each distinct grapheme cluster measured once (see chat-lines'
 * `cachedMeasure`). `string-width` measures printable ASCII one cell per
 * character, so it keeps the ASCII shortcut; another width keeps it only when
 * `asciiNarrow` says so.
 */
export function cachedMeasure(
  width: Measure = stringWidth,
  limit = 4096,
  asciiNarrow: boolean = width === stringWidth,
): Measure {
  return linesCachedMeasure(width, limit, asciiNarrow)
}

export const defaultMeasure: Measure = cachedMeasure()

/** Cut `text` to at most `cells`, ending with `…` when cut. */
export function truncate(text: string, cells: number, measure: Measure = defaultMeasure): string {
  return linesTruncate(text, cells, measure)
}

/** Split `text` into pieces of at most `cells` each, never inside a grapheme. */
export function hardSplit(
  text: string,
  cells: number,
  measure: Measure = defaultMeasure,
): string[] {
  return linesHardSplit(text, cells, measure)
}

/** Wrap one paragraph (no newlines) to `width` cells at spaces (see chat-lines' `wrapText`). */
export function wrapText(
  text: string,
  width: number,
  measure: Measure = defaultMeasure,
): WrappedRow[] {
  return linesWrapText(text, width, measure)
}

/** Wrap text with newlines: each line wrapped on its own (hard line breaks stay). */
export function wrapLines(
  text: string,
  width: number,
  measure: Measure = defaultMeasure,
): WrappedRow[] {
  return linesWrapLines(text, width, measure)
}
