/**
 * The scroll model a cell-grid renderer places its window by: follow the
 * bottom (the window is the last lines and stays there as content grows), or
 * stay pinned to a top line (content arriving below does not move it).
 */

/** Follow the bottom, or stay pinned to a top line. */
export type Scroll = { follow: true } | { follow: false; top: number }

/** The window's geometry: total lines, the first visible one, rows, and lines below. */
export interface Geometry {
  total: number
  first: number
  rows: number
  below: number
}

export const scrollHome: Scroll = { follow: false, top: 0 }
export const scrollEnd: Scroll = { follow: true }

/** The window's first line for a scroll state. */
export function firstLine(scroll: Scroll, total: number, rows: number): number {
  const last = Math.max(0, total - rows)
  return scroll.follow ? last : Math.max(0, Math.min(scroll.top, last))
}

/** Scroll by `delta` lines, clamped; reaching the bottom returns to follow. */
export function scrollBy(scroll: Scroll, delta: number, g: Geometry): Scroll {
  const last = Math.max(0, g.total - g.rows)
  const top = Math.max(0, Math.min(firstLine(scroll, g.total, g.rows) + delta, last))
  return top >= last ? scrollEnd : { follow: false, top }
}

/** Scroll by pages; a page keeps two lines of context. */
export function pageBy(scroll: Scroll, pages: number, g: Geometry): Scroll {
  return scrollBy(scroll, pages * Math.max(1, g.rows - 2), g)
}
