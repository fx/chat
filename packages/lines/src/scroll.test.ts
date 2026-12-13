// @vitest-environment node
import { describe, expect, it } from 'vitest'
import {
  type Geometry,
  type Scroll,
  firstLine,
  pageBy,
  scrollBy,
  scrollEnd,
  scrollHome,
} from './scroll'

describe('scroll helpers', () => {
  const g: Geometry = { total: 100, first: 90, rows: 10, below: 0 }
  it('clamps, pages with context, and returns to follow at the bottom', () => {
    expect(firstLine(scrollEnd, 100, 10)).toBe(90)
    expect(firstLine({ follow: false, top: 500 }, 100, 10)).toBe(90)
    expect(firstLine({ follow: false, top: -5 }, 100, 10)).toBe(0)
    expect(scrollBy(scrollEnd, -3, g)).toEqual({ follow: false, top: 87 })
    expect(scrollBy({ follow: false, top: 88 }, 5, g)).toEqual(scrollEnd)
    expect(pageBy(scrollEnd, -1, g)).toEqual({ follow: false, top: 82 })
    expect(pageBy(scrollHome, 1, { ...g, rows: 1 })).toEqual({ follow: false, top: 1 })
  })

  it('keeps a pinned window in place while content arrives below', () => {
    const rows = 10
    const geometry = (scroll: Scroll, total: number): Geometry => {
      const first = firstLine(scroll, total, rows)
      return { total, first, rows, below: Math.max(0, total - first - rows) }
    }
    const pinned = scrollBy(scrollEnd, -40, geometry(scrollEnd, 200))
    const before = geometry(pinned, 200)
    const after = geometry(pinned, 210)
    expect(after.first).toBe(before.first)
    expect(after.below).toBe(before.below + 10)
    expect(geometry(scrollEnd, 210).below).toBe(0)
  })
})
