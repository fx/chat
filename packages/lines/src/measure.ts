/**
 * Terminal-cell measurement and cutting: wide and emoji characters count 2,
 * combining marks 0. The measure is injectable, and so is segmentation: a
 * measure MAY carry its own `graphemes`, which every cut, split and wrap then
 * segments with; without one they use the default segmenter.
 */
import { type Segment, defaultSegmenter } from './segment'
import { defaultWidth } from './width'

/**
 * Text → a non-negative number of cells, optionally carrying the grapheme
 * segmentation that matches it.
 */
export type Measure = ((text: string) => number) & { readonly graphemes?: Segment | undefined }

const PRINTABLE_ASCII = /^[\u0020-\u007E]*$/

/**
 * How a {@link cachedMeasure} over the default segmenter measures text without
 * ESC sequences: by its length when `narrow`, else by the sum of `cellsOf` over
 * its clusters. Knowing how the total is made lets a cut stop as soon as the
 * text is proven too wide.
 */
interface Summation {
  narrow(text: string): boolean
  cellsOf(cluster: string): number
}

const summations = new WeakMap<Measure, Summation>()

const hasEscape = (text: string) => text.includes('\u001B') || text.includes('\u009B')

/**
 * `width`'s results (default: {@link defaultWidth}), with each distinct
 * grapheme cluster measured once: layout sums independent per-cluster widths,
 * so caching changes no result, and the same few clusters are measured over
 * and over. Text with ESC sequences goes to `width` as it is (stripping spans
 * clusters). The cache is bounded and starts over when full.
 *
 * Printable ASCII skips `width` (one cell per character) only when
 * `asciiNarrow` declares that `width` measures it so — true by default for
 * the built-in width, false for any other. Clusters are segmented with
 * `width.graphemes` when it has one, and the result carries it on.
 */
export function cachedMeasure(
  width: Measure = defaultWidth,
  limit = 4096,
  asciiNarrow: boolean = width === defaultWidth,
): Measure {
  const cache = new Map<string, number>()
  const segment = width.graphemes
  const cellsOf = (cluster: string) => {
    let cells = cache.get(cluster)
    if (cells === undefined) {
      cells = width(cluster)
      if (cache.size >= limit) cache.clear()
      cache.set(cluster, cells)
    }
    return cells
  }
  const narrow = (text: string) => asciiNarrow && PRINTABLE_ASCII.test(text)
  const measure = (text: string) => {
    if (narrow(text)) return text.length
    if (hasEscape(text)) return width(text)
    let total = 0
    for (const cluster of segment ? segment(text) : defaultSegmenter().all(text)) {
      total += cellsOf(cluster)
    }
    return total
  }
  if (segment) return Object.assign(measure, { graphemes: segment })
  summations.set(measure, { narrow, cellsOf })
  return measure
}

/** The built-in width, cached. */
export const defaultMeasure: Measure = cachedMeasure()

/**
 * Grapheme clusters of `text` (so a wide or combined character is never
 * split), by `measure`'s segmentation when it carries one.
 */
export function graphemes(text: string, measure?: Measure): string[] {
  const segment = measure?.graphemes
  return segment ? segment(text) : defaultSegmenter().all(text)
}

/** The first grapheme cluster of `text` ('' when empty), segmenting no further. */
export function firstGrapheme(text: string, measure?: Measure): string {
  const segment = measure?.graphemes
  return segment ? (segment(text)[0] ?? '') : defaultSegmenter().first(text)
}

/** How `measure` sums `text` over clusters, when it is known to. */
function summationFor(text: string, measure: Measure): Summation | undefined {
  // A segmentation added to a cached measure later is not the one it sums by.
  if (measure.graphemes !== undefined || hasEscape(text)) return undefined
  return summations.get(measure)
}

/** `measure(cluster)`, without segmenting the cluster again when `sum` tells how. */
const clusterCells = (cluster: string, measure: Measure, sum: Summation | undefined) =>
  sum && !sum.narrow(cluster) ? sum.cellsOf(cluster) : measure(cluster)

/**
 * Cut `text` to at most `cells`, ending with `…` when cut. With a
 * {@link cachedMeasure} over the default segmenter, text without ESC sequences
 * is segmented and measured only until the cut is settled; past that it is only
 * searched for an escape character. Any other measure, one that carries its own
 * `graphemes` included, is asked for the whole width first.
 */
export function truncate(text: string, cells: number, measure: Measure = defaultMeasure): string {
  // Text longer than `cells` in code units is too wide by its length, so its
  // clusters' sum exceeding `cells` settles both ways a cached measure counts.
  const sum = text.length > cells ? summationFor(text, measure) : undefined
  if (!sum) {
    if (measure(text) <= cells) return text
    if (cells <= 0) return ''
  }
  let out = ''
  let width = 0
  let total = 0
  let cut = false
  let tooWide = !sum
  const visit = (g: string) => {
    if (!cut) {
      const w = clusterCells(g, measure, sum)
      cut = width + w > cells - 1
      if (!cut) {
        out += g
        width += w
      }
    }
    if (sum && !tooWide) {
      total += sum.cellsOf(g)
      tooWide = total > cells
    }
    return cut && tooWide
  }
  if (measure.graphemes) measure.graphemes(text).some(visit)
  else defaultSegmenter().walk(text, visit)
  // Walked to the end, `total` is the text's width, unless its length is.
  if (!tooWide && total <= cells && !sum?.narrow(text)) return text
  return cells <= 0 ? '' : `${out}…`
}

const collapse = (text: string) => text.replace(/\s+/g, ' ').trim()

/** How much raw text {@link collapsedHead} collapses first, per cell wanted, and how that grows. */
const HEAD_GROWTH = 4

/**
 * `raw` with its whitespace collapsed and trimmed, after `lead` unless that
 * leaves nothing — or a head of it all which any cut to at most `cells` cuts at
 * the same place. Given `sum`, a growing prefix of `raw` is collapsed until
 * it holds such a head; without it, all is. The head ends at a cluster boundary
 * with another cluster after it: a boundary (UAX #29) depends only on the text
 * up to and including the next code point, so it is one in the whole text too.
 */
function collapsedHead(
  raw: string,
  cells: number,
  measure: Measure,
  sum: Summation | undefined,
  lead = '',
): { text: string; cut: boolean } {
  const led = (part: string) => {
    const text = collapse(part)
    return text && lead + text
  }
  if (sum) {
    for (let end = HEAD_GROWTH * Math.max(1, cells); end < raw.length; end *= HEAD_GROWTH) {
      // Never half a surrogate pair: the lone half is another code point.
      if (/[\uD800-\uDBFF]/.test(raw.charAt(end - 1))) end++
      const start = led(raw.slice(0, end))
      let length = 0
      let total = 0
      let enough = false
      defaultSegmenter().walk(start, (g) => {
        enough = total > cells
        if (enough) return true
        length += g.length
        // The lesser of what it adds to a whole text and what a cut counts for it.
        total += Math.min(sum.cellsOf(g), clusterCells(g, measure, sum))
        return false
      })
      if (enough) return { text: start.slice(0, length), cut: true }
    }
  }
  return { text: led(raw), cut: false }
}

/**
 * A header's label, and its label and detail joined by a space, each with
 * whitespace collapsed — or, with a {@link cachedMeasure} over the default
 * segmenter and no ESC sequences (both texts are searched for them), only as
 * much of them as settles a cut to at most `cells`. The detail is collapsed
 * after the label, not on its own: one starting with a combining mark joins the
 * space.
 */
export function headerText(
  label: string,
  detail: string | undefined,
  cells: number,
  measure: Measure,
): { label: string; full: string } {
  const sum = detail && hasEscape(detail) ? undefined : summationFor(label, measure)
  const head = collapsedHead(label, cells, measure, sum)
  if (head.cut || !detail) return { label: head.text, full: head.text }
  const full = collapsedHead(detail, cells, measure, sum, `${head.text} `)
  return { label: head.text, full: full.text || head.text }
}

/** Split `text` into pieces of at most `cells` each, never inside a grapheme. */
export function hardSplit(
  text: string,
  cells: number,
  measure: Measure = defaultMeasure,
): string[] {
  const pieces: string[] = []
  let current = ''
  let width = 0
  for (const g of graphemes(text, measure)) {
    const w = measure(g)
    if (width + w > cells && current) {
      pieces.push(current)
      current = ''
      width = 0
    }
    current += g
    width += w
  }
  if (current || pieces.length === 0) pieces.push(current)
  return pieces
}

/** One wrapped row and how it joins the previous row when copied. */
export interface WrappedRow {
  text: string
  wrap?: 'soft' | 'hard'
}

/**
 * Wrap one paragraph (no newlines) to `width` cells at spaces. A word longer
 * than the line is split with a `hard` join; other continuation rows are
 * `soft` (a copy rejoins them with a space).
 */
export function wrapText(
  text: string,
  width: number,
  measure: Measure = defaultMeasure,
): WrappedRow[] {
  const max = Math.max(1, width)
  const words = text.split(' ')
  const rows: WrappedRow[] = []
  let current = ''
  let currentWidth = 0
  let join: WrappedRow['wrap']
  const push = (next: WrappedRow['wrap']) => {
    rows.push(join ? { text: current, wrap: join } : { text: current })
    current = ''
    currentWidth = 0
    join = next
  }
  for (const word of words) {
    const w = measure(word)
    const gap = current ? 1 : 0
    if (current && currentWidth + gap + w > max) push('soft')
    if (w > max) {
      const pieces = hardSplit(word, max, measure)
      pieces.forEach((piece, i) => {
        if (i > 0) push('hard')
        current = piece
        currentWidth = measure(piece)
      })
      continue
    }
    current = current ? `${current} ${word}` : word
    currentWidth += (current === word ? 0 : 1) + w
  }
  push(undefined)
  return rows
}

/** Wrap text with newlines: each line wrapped on its own (hard line breaks stay). */
export function wrapLines(
  text: string,
  width: number,
  measure: Measure = defaultMeasure,
): WrappedRow[] {
  return text.split('\n').flatMap((line) => wrapText(line, width, measure))
}
