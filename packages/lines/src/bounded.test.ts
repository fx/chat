// @vitest-environment node
/**
 * Bounded work: with a cached measure over the default segmenter, a cut segments
 * and measures only the text that settles it. The cutting is held to the plain
 * whole-text algorithm over tricky and generated inputs, and the work is counted
 * (clusters and code points segmented, widths measured), never timed. Everything
 * runs with the runtime's segmenter and without one.
 */
import type { ChatMessage, ContentBlock } from '@fx-/chat-core'
import stringWidth from 'string-width'
import { beforeEach, describe, expect, it, vi } from 'vitest'
import type { LayoutContext } from './layout'
import type { Measure } from './measure'
import { corpus, plainTheme } from './test-helpers'

// ── the runtime ──────────────────────────────────────────────────────────────

/** Clusters pulled from the runtime's segmenter, and code points iterated. */
let segmented = 0

/** Fresh modules whose default segmenter is a counted `Intl.Segmenter`, or the built-in one. */
async function load(native: boolean) {
  vi.resetModules()
  const runtime = new Intl.Segmenter()
  class Segmenter {
    *segment(text: string) {
      for (const part of runtime.segment(text)) {
        segmented++
        yield part
      }
    }
  }
  vi.stubGlobal('Intl', native ? { Segmenter } : undefined)
  try {
    const measure = await import('./measure')
    const layout = await import('./layout')
    const { compactFrame } = await import('./frames')
    const { plainGlyphs } = await import('./theme')
    const { defaultWidth } = await import('./width')
    // The segmenter is resolved on first use and kept.
    measure.firstGrapheme('x')
    return { ...measure, ...layout, compactFrame, plainGlyphs, defaultWidth }
  } finally {
    vi.unstubAllGlobals()
  }
}
type Modules = Awaited<ReturnType<typeof load>>

/** How much `run` segments, by either segmenter (the built-in one iterates the string). */
function segmenting(run: () => void): number {
  const before = segmented
  const iterate = String.prototype[Symbol.iterator]
  const counted = function* (this: string) {
    const chars = iterate.call(this)
    for (let next = chars.next(); !next.done; next = chars.next()) {
      segmented++
      yield next.value
    }
  }
  const spy = vi
    .spyOn(String.prototype, Symbol.iterator)
    .mockImplementation(counted as unknown as typeof iterate)
  try {
    run()
  } finally {
    spy.mockRestore()
  }
  return segmented - before
}

/** How much text `run` hands to `replace`, which is what collapses whitespace. */
function collapsing(run: () => void): number {
  let length = 0
  const replace = String.prototype.replace
  const counted = function (this: string, ...args: Parameters<typeof replace>) {
    length += this.length
    return replace.apply(this, args)
  }
  const spy = vi.spyOn(String.prototype, 'replace').mockImplementation(counted as typeof replace)
  try {
    run()
  } finally {
    spy.mockRestore()
  }
  return length
}

// ── the reference: measure all of the text, segment all of it, then cut ──────

function wholeTruncate(m: Modules, text: string, cells: number, measure: Measure): string {
  if (measure(text) <= cells) return text
  if (cells <= 0) return ''
  let out = ''
  let width = 0
  for (const g of m.graphemes(text, measure)) {
    const w = measure(g)
    if (width + w > cells - 1) break
    out += g
    width += w
  }
  return `${out}…`
}

function wholeHeader(rawLabel: string, rawDetail: string | undefined) {
  const label = rawLabel.replace(/\s+/g, ' ').trim()
  const detail = rawDetail ? rawDetail.replace(/\s+/g, ' ').trim() : undefined
  return { label, full: detail ? `${label} ${detail}` : label }
}

// ── inputs ───────────────────────────────────────────────────────────────────

const tricky: string[] = [
  ...Object.values(corpus),
  '',
  'plain text that is cut',
  `a${'\u0301'.repeat(200)}bcdefgh`,
  `abcd${'\u0301'.repeat(200)}`,
  `abc${'\u200B'.repeat(200)}`,
  `abc${'\u200B'.repeat(200)}defgh`,
  '\u0301'.repeat(100),
  `x${'\uFE0F'.repeat(80)}yz`,
  `${'👩\u200D'.repeat(40)}👩 and more`,
  '👨\u200D👩\u200D👧'.repeat(12),
  '🇩🇪'.repeat(15),
  `a${'🇩🇪'.repeat(15)}🇯`,
  '🇩'.repeat(31),
  'abc日',
  'ab日本語',
  '日'.repeat(30),
  `❤\uFE0F${'\u0301'.repeat(60)}❤\uFE0Fabc`,
  '\uD83D\uD83D\uDE00\uDE00\uD800x\uDC00yz',
  'a\u0000b\u0007c\u007Fd\u0085e\r\nf\tg',
  'plain then \u001B[31mred\u001B[39m and on',
  `${'long '.repeat(40)}\u001B[1m`,
  `${'\u009B1m'.repeat(8)}abcdefghij`,
  `${'e\u0301'.repeat(30)}\u009B0m`,
  '가'.repeat(9),
  '\u1100\u1161\u11A8'.repeat(9),
  'กำ'.repeat(9),
]

const atoms = [
  ...'abZ1# \n\t\r日本ｶﾞ가각…',
  ...['  ', '\r\n', '\u0301', '\u0300', '\u200D', '\uFE0F', '\uFE0E', '\u20E3', '\u200B'],
  ...['\u00AD', '\u0007', '\u0000', '\u007F', '\u0085', '\u1100', '\u1161', '\u11A8'],
  ...['😀', '👨', '👩', '❤', '🏳', '🌈', '🏻', '🇩', '🇪', '🏴', '\u{E0067}', '\u{E007F}'],
  ...['\u0915', '\u094D', '\u0937', '\u093E', '\u0600', '\u0E33', '\u00A0', '\uFEFF', '\u3000'],
  ...['\u2028', '\u0378', '\u{E0001}', '\uD83D', '\uDE00', '\uD800'],
  ...['x'.repeat(30), '\u0301'.repeat(60), ' '.repeat(80), '🇩🇪'.repeat(9)],
]
const escapes = ['\u001B[31m', '\u001B', '\u009B', '\u009B1m']

/** A seeded generator (mulberry32), so a failure repeats. */
function generator(seed: number) {
  let state = seed
  const random = () => {
    state = (state + 0x6d2b79f5) | 0
    let t = Math.imul(state ^ (state >>> 15), 1 | state)
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296
  }
  const pick = <T>(from: readonly T[]) => from[Math.floor(random() * from.length)] as T
  const text = () => {
    const source = random() < 0.85 ? atoms : [...atoms, ...escapes]
    const few = Array.from({ length: 1 + Math.floor(random() * 6) }, () => pick(source))
    const from = random() < 0.5 ? few : source
    const length = Math.floor(random() * pick([4, 30, 200]))
    return Array.from({ length }, () => pick(from)).join('')
  }
  return { random, pick, text }
}

const pairs = (text: string) => text.match(/.{1,2}/gsu) ?? []
const doubled: Measure = (text) => 2 * Array.from(text).length

/** The ways a measure can come: cached with a true, no or false ASCII claim, opaque, segmenting. */
const measures: Record<string, (m: Modules) => Measure> = {
  default: (m) => m.defaultMeasure,
  'string-width, cached': (m) => m.cachedMeasure(stringWidth, 4096, true),
  'string-width, cached undeclared': (m) => m.cachedMeasure(stringWidth),
  'string-width, raw': () => stringWidth,
  'cached, always starting over': (m) => m.cachedMeasure(m.defaultWidth, 2),
  'declared narrow, measuring double': (m) => m.cachedMeasure(doubled, 4096, true),
  // One cluster's width passes any cut, while the ASCII claim counts it as one cell.
  'declared narrow, measuring huge': (m) =>
    m.cachedMeasure((text) => (text === 'a' ? 100 : stringWidth(text)), 4096, true),
  'cached, wider alone than joined': (m) =>
    m.cachedMeasure((text) => (text === '日' ? 50 : stringWidth(text))),
  'declared narrow, measuring nothing': (m) => m.cachedMeasure(() => 0, 4096, true),
  opaque: () => (text) => text.length,
  'own graphemes, cached': (m) =>
    m.cachedMeasure(Object.assign((text: string) => text.length, { graphemes: pairs })),
  'own graphemes': () =>
    Object.assign((text: string) => Array.from(text).length, { graphemes: pairs }),
  'own graphemes given to a cached measure': (m) =>
    Object.assign(m.cachedMeasure(), { graphemes: pairs }),
}

describe.each([
  ['the runtime’s segmenter', true],
  ['the built-in segmenter', false],
])('with %s', (_name, native) => {
  let m: Modules
  beforeEach(async () => {
    m = await load(native)
  })

  const ctx = (extra: Partial<LayoutContext> = {}): LayoutContext => ({
    width: 60,
    detail: 'collapsed',
    placement: 'inline',
    liveTail: 100,
    isActive: () => true,
    now: 20_000,
    opened: m.NOTHING_OPEN,
    markdown: m.plainMarkdownLayout,
    glyphs: m.plainGlyphs,
    theme: plainTheme,
    hints: {},
    liveFooter: true,
    frame: m.compactFrame,
    measure: m.defaultMeasure,
    ...extra,
  })
  const answer = (blocks: ContentBlock[]): ChatMessage => ({
    id: 'a',
    role: 'assistant',
    createdAt: 10_000,
    blocks,
  })
  const tool = (
    id: string,
    extra: Partial<Extract<ContentBlock, { type: 'tool_call' }>>,
  ): ContentBlock => ({
    type: 'tool_call',
    id,
    name: id,
    arguments: {},
    status: 'success',
    ...extra,
  })

  /** A measure that keeps one width at a time, so nearly every cluster asks for its own. */
  const counting = (asciiNarrow: boolean) => {
    const measured: string[] = []
    const width = (text: string) => {
      measured.push(text)
      return m.defaultWidth(text)
    }
    return { measure: m.cachedMeasure(width, 1, asciiNarrow), measured }
  }

  describe('truncate', () => {
    it.each(Object.entries(measures))('cuts as the whole-text cut does: %s', (_kind, make) => {
      const measure = make(m)
      const wrong: unknown[] = []
      const check = (text: string, cells: number) => {
        const cut = m.truncate(text, cells, measure)
        const whole = wholeTruncate(m, text, cells, measure)
        if (cut !== whole) wrong.push({ text, cells, cut, whole })
      }
      for (const text of tricky) {
        for (const cells of [-1, 0, 0.5, 1, 2, 3, 4, 5, 6, 7, 8, 13, 30, 31, 61, Number.NaN]) {
          check(text, cells)
        }
      }
      const { pick, text } = generator(7)
      for (let i = 0; i < 1500; i++) check(text(), pick([0, 1, 2, 3, 5, 8, 16, 17, 40, 172]))
      expect(wrong.slice(0, 3)).toEqual([])
    })

    it.each([true, false])(
      'segments and measures only up to the cut (ASCII declared narrow: %s)',
      (narrow) => {
        for (const unit of ['日e\u0301x ', 'abcdefgh', '👩\u200D👧🇩🇪-']) {
          const work = [100, 20_000].map((times) => {
            const { measure, measured } = counting(narrow)
            const text = unit.repeat(times)
            const read = segmenting(() => m.truncate(text, 20, measure))
            return { read, measured: measured.length }
          })
          expect(work[1]).toEqual(work[0])
          expect(work[1]?.read).toBeGreaterThan(0)
        }
      },
    )

    it.each([true, false])('reads a long text that fits only once (ASCII narrow: %s)', (narrow) => {
      for (const text of [`a${'\u200B'.repeat(5000)}`, `日${'e\u0301'.repeat(15)}`]) {
        const [cut, whole] = [counting(narrow), counting(narrow)]
        let [kept, cells] = ['', 0]
        const cutReads = segmenting(() => {
          kept = m.truncate(text, 20, cut.measure)
        })
        const wholeReads = segmenting(() => {
          cells = whole.measure(text)
        })
        expect([kept, cells <= 20]).toEqual([text, true])
        expect(cutReads).toBeLessThanOrEqual(wholeReads)
        expect(cut.measured).toEqual(whole.measured)
      }
    })
  })

  describe('header rows', () => {
    it.each(Object.entries(measures))('read enough of a label and detail: %s', (_kind, make) => {
      const measure = make(m)
      const { random, pick, text } = generator(11)
      const wrong: unknown[] = []
      const check = (label: string, detail: string | undefined, cells: number) => {
        const head = m.headerText(label, detail, cells, measure)
        const whole = wholeHeader(label, detail)
        const row = (parts: typeof whole, budget: number) => {
          const cut = wholeTruncate(m, parts.full, budget, measure)
          return [cut, cut.slice(0, parts.label.length), Math.min(16, measure(parts.label))]
        }
        for (const budget of [1, 2, Math.floor(cells / 2), cells - 1, cells]) {
          const [got, want] = [row(head, budget), row(whole, budget)]
          if (got.join('|') !== want.join('|')) wrong.push({ label, detail, budget, got, want })
        }
      }
      const spaced = `  read${' \n\t '.repeat(200)}the file${' '.repeat(900)}now  `
      const picked: Array<[string, string | undefined]> = [
        [spaced, spaced],
        ['read', spaced],
        ['read', `\u0301${'mark '.repeat(60)}`],
        ['read', `  \u0301${'\u0301'.repeat(400)}x`],
        ['', spaced],
        ['', `\u0301${'mark '.repeat(100)}`],
        [' \n ', `  \u0301${'\u0301'.repeat(400)}x${'y'.repeat(80)}`],
        [' \n ', `${' \n '.repeat(300)}late ${'日本 '.repeat(80)}`],
        ['', `${'日本 '.repeat(80)}\u001B[31m`],
        [' \n ', 'only a detail'],
        ['read', ' \n '],
        [' \n ', ' \n '],
        [`a${'😀'.repeat(200)}`, 'after an emoji run'],
        ['read', `${'日本 '.repeat(80)}\u001B[31m`],
        [`${'日本 '.repeat(80)}\u009B1m`, 'x'],
        // The first 64 code units, read first for 16 cells, end between 日 and what joins it.
        [`a${'\u200B'.repeat(62)}日\u0301 and more`, 'x'],
        [`a${'\u200B'.repeat(61)}日🏻 and more`, 'x'],
        [`a${'\u0301'.repeat(500)}`, `b${'\u200B'.repeat(500)}c${'d'.repeat(80)}`],
      ]
      for (const [label, detail] of picked)
        for (const cells of [16, 60]) check(label, detail, cells)
      for (let i = 0; i < 500; i++) {
        const label = random() < 0.8 ? text() : pick(['', ' \n '])
        check(label, random() < 0.7 ? text() : undefined, pick([16, 17, 24, 60]))
      }
      expect(wrong.slice(0, 3)).toEqual([])
    })

    it.each([
      ['a blank label', () => ' \n '],
      ['a short label', () => 'read'],
      ['a long label', (long: string) => long],
    ])('collapse, segment and measure only a head of a long detail: %s', (_kind, label) => {
      const work = [100, 10_000].map((times) => {
        const long = 'find  every\n 日本 e\u0301 file '.repeat(times)
        const { measure, measured } = counting(true)
        let collapsed = 0
        const read = segmenting(() => {
          collapsed = collapsing(() => m.headerText(label(long), long, 20, measure))
        })
        return { collapsed, read, measured: measured.length }
      })
      expect(work[1]).toEqual(work[0])
      expect(work[1]?.collapsed).toBeGreaterThan(0)
    })

    it('draw what a measure of the whole text draws, timers and counts dropped alike', () => {
      // A measure the package knows nothing about takes the whole-text way through every header.
      const whole: Measure = (text) => m.defaultMeasure(text)
      const { random, pick, text } = generator(23)
      const titles = [...tricky, `  spaced${' \n '.repeat(300)}out  `, '\u0301'.repeat(400)]
      const title = () => (random() < 0.5 ? pick(titles) : text())
      const wrong: unknown[] = []
      for (let i = 0; i < 400; i++) {
        const live = random() < 0.5
        const blocks = Array.from({ length: 1 + Math.floor(random() * 3) }, (_, n) =>
          tool(`t${n}`, {
            title: title(),
            arguments: { command: title() },
            status: pick(['success', 'error', 'running']),
            startedAt: 11_000,
            ...(random() < 0.5 ? { durationMs: 1234 } : {}),
            ...(random() < 0.3 ? { approval: { state: 'denied' } } : {}),
          }),
        )
        const at = { width: pick([4, 8, 14, 20, 26, 33, 60]), isActive: () => live }
        const got = JSON.stringify(m.layoutMessage(answer(blocks), ctx(at)))
        const want = JSON.stringify(m.layoutMessage(answer(blocks), ctx({ ...at, measure: whole })))
        if (got !== want) wrong.push({ blocks, width: at.width, got, want })
      }
      expect(wrong.slice(0, 2)).toEqual([])
    })

    it('lay out a live message without segmenting its long titles through', () => {
      const work = [100, 10_000].map((times) => {
        const long = 'find  every\n 日本 e\u0301 file '.repeat(times)
        const { measure, measured } = counting(true)
        const message = answer([
          tool('a', { title: long, status: 'success', durationMs: 5 }),
          tool('b', { title: 'grep', arguments: { command: long }, status: 'error' }),
          tool('c', { title: long, arguments: { command: long }, status: 'running' }),
        ])
        const read = segmenting(() => m.layoutMessage(message, ctx({ measure })))
        return { read, measured: measured.length }
      })
      expect(work[1]).toEqual(work[0])
      expect(work[1]?.read).toBeGreaterThan(0)
    })
  })

  it('measures no reasoning it does not draw', () => {
    const thought: ContentBlock = { type: 'reasoning', id: 'r', text: 'жжж '.repeat(50) }
    const reads = (extra: Partial<LayoutContext>) => {
      const { measure, measured } = counting(true)
      const blocks: ContentBlock[] = [thought, { type: 'text', id: 'x', text: 'Done.' }]
      m.layoutBody(answer(blocks), 40, ctx({ measure, isActive: () => false, ...extra }))
      return measured.some((text) => text.includes('ж'))
    }
    expect(reads({})).toBe(false)
    expect(reads({ detail: 'details' })).toBe(true)
    // Live, the last three rows of it are drawn.
    const live = m.layoutBody(answer([thought]), 40, ctx())
    expect(live).toHaveLength(4)
  })
})
