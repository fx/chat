// @vitest-environment node
import stringWidth from 'string-width'
import { describe, expect, it } from 'vitest'
import {
  type Measure,
  cachedMeasure,
  defaultMeasure,
  firstGrapheme,
  graphemes,
  hardSplit,
  truncate,
  wrapLines,
  wrapText,
} from './measure'
import { lineText, prefix, span, suffix } from './model'
import { defaultWidth } from './width'

describe('measure', () => {
  it('measures terminal cells', () => {
    expect(defaultMeasure('abc')).toBe(3)
    expect(defaultMeasure('日本')).toBe(4)
    expect(graphemes('éx')).toEqual(['é', 'x'])
  })

  it('truncates and hard-splits by cells', () => {
    expect(truncate('hello', 10)).toBe('hello')
    expect(truncate('hello world', 6)).toBe('hello…')
    expect(truncate('日本語', 4)).toBe('日…')
    expect(truncate('abc', 0)).toBe('')
    expect(hardSplit('abcdef', 4)).toEqual(['abcd', 'ef'])
    expect(hardSplit('日本語', 3)).toEqual(['日', '本', '語'])
    expect(hardSplit('', 3)).toEqual([''])
  })

  it('wraps words softly and splits long words hard', () => {
    expect(wrapText('the quick brown fox', 9)).toEqual([
      { text: 'the quick' },
      { text: 'brown fox', wrap: 'soft' },
    ])
    expect(wrapText('a supercalifragilistic word', 8)).toEqual([
      { text: 'a' },
      { text: 'supercal', wrap: 'soft' },
      { text: 'ifragili', wrap: 'hard' },
      { text: 'stic', wrap: 'hard' },
      { text: 'word', wrap: 'soft' },
    ])
    expect(wrapText('', 5)).toEqual([{ text: '' }])
    expect(wrapLines('one\ntwo', 10)).toEqual([{ text: 'one' }, { text: 'two' }])
    expect(wrapText('xy', 0)).toEqual([{ text: 'x' }, { text: 'y', wrap: 'hard' }])
  })
})

describe('line model', () => {
  it('prefixes and suffixes keeping metadata', () => {
    const line = {
      spans: [span('b')],
      wrap: 'soft' as const,
      frame: true,
      owner: { messageId: 'm' },
      target: { kind: 'image' as const, src: 's' },
    }
    const out = suffix(prefix(line, [span('a')]), [span('c', { role: 'muted' })])
    expect(lineText(out)).toBe('abc')
    expect(out).toMatchObject({
      wrap: 'soft',
      frame: true,
      owner: { messageId: 'm' },
      target: { src: 's' },
    })
  })
})

describe('cachedMeasure', () => {
  it('returns exactly string-width’s widths, measuring each cluster once', () => {
    const texts: string[] = []
    for (let codePoint = 0; codePoint <= 0x1ffff; codePoint += 3) {
      if (codePoint < 0xd800 || codePoint > 0xdfff) texts.push(String.fromCodePoint(codePoint))
    }
    texts.push(
      '가각 jamo',
      '👨‍👩‍👧 family',
      '1️⃣ 🇩🇪',
      'à́b​­',
      '╭──── 21:06 ─╮ │ ▸',
      '\u001b[31mred\u001b[39m',
      '日本語 x',
    )
    const measure = cachedMeasure()
    expect(texts.filter((text) => measure(text) !== stringWidth(text))).toEqual([])
    // Twice, so cached clusters are read back too.
    expect(texts.filter((text) => measure(text) !== stringWidth(text))).toEqual([])
  })

  it('asks the width function once per cluster, starting over when full', () => {
    const calls: string[] = []
    const measure = cachedMeasure(
      (text) => {
        calls.push(text)
        return 2
      },
      2,
      true,
    )
    expect(measure('日本日本')).toBe(8)
    expect(calls).toEqual(['日', '本'])
    expect(measure('語')).toBe(2)
    expect(measure('日')).toBe(2)
    expect(calls).toEqual(['日', '本', '語', '日'])
    expect(measure('plain')).toBe(5)
    expect(measure('\u001b[1m日')).toBe(2)
    expect(calls.at(-1)).toBe('\u001b[1m日')
  })

  it('honours an injected width for ASCII unless it declares one cell per character', () => {
    const double: Measure = (text) => 2 * Array.from(text).length
    expect(cachedMeasure(double)('abc')).toBe(6)
    expect(cachedMeasure(double, 4096, false)('abc')).toBe(6)
    expect(cachedMeasure(double, 4096, true)('abc')).toBe(3)
    expect(cachedMeasure()('abc')).toBe(3)
    expect(cachedMeasure(defaultWidth)('abc')).toBe(3)
  })
})

describe('injected segmentation', () => {
  const pairs = (text: string) => text.match(/.{1,2}/gsu) ?? []
  const measure: Measure = Object.assign((text: string) => Array.from(text).length, {
    graphemes: pairs,
  })

  it('cuts, splits and wraps by the measure’s own graphemes', () => {
    expect(graphemes('abcde', measure)).toEqual(['ab', 'cd', 'e'])
    expect(graphemes('abcde')).toEqual(['a', 'b', 'c', 'd', 'e'])
    expect(firstGrapheme('abcde', measure)).toBe('ab')
    expect(firstGrapheme('', measure)).toBe('')
    expect(firstGrapheme('e\u0301x')).toBe('e\u0301')
    expect(hardSplit('abcde', 3, measure)).toEqual(['ab', 'cde'])
    expect(truncate('abcdefg', 4, measure)).toBe('ab…')
    expect(wrapText('abcdefg h', 3, measure)).toEqual([
      { text: 'ab' },
      { text: 'cd', wrap: 'hard' },
      { text: 'efg', wrap: 'hard' },
      { text: 'h', wrap: 'soft' },
    ])
  })

  it('segments a cached measure’s clusters with it and carries it on', () => {
    const calls: string[] = []
    const cached = cachedMeasure(
      Object.assign(
        (text: string) => {
          calls.push(text)
          return text.length
        },
        { graphemes: pairs },
      ),
    )
    expect(cached('日本語x')).toBe(4)
    expect(calls).toEqual(['日本', '語x'])
    expect(cached.graphemes).toBe(pairs)
    expect(cachedMeasure().graphemes).toBeUndefined()
  })
})
