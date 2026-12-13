// @vitest-environment node
import { type Measure, cachedMeasure as linesCachedMeasure } from '@fx-/chat-lines'
import stringWidth from 'string-width'
import { describe, expect, it } from 'vitest'
import {
  cachedMeasure,
  defaultMeasure,
  firstGrapheme,
  graphemes,
  hardSplit,
  truncate,
  wrapLines,
  wrapText,
} from './measure'

describe('ink measure', () => {
  it('measures exactly as string-width, the width Ink lays out by', () => {
    for (const text of [
      'abc',
      '日本語',
      '👨\u200D👩\u200D👧 family',
      'e\u0301',
      '1\uFE0F\u20E3 🇩🇪',
      '\u001b[31mred',
    ]) {
      expect([text, defaultMeasure(text)]).toEqual([text, stringWidth(text)])
    }
  })

  it('keeps the ASCII shortcut for string-width and drops it for another width', () => {
    const calls: string[] = []
    const counted: Measure = (text) => {
      calls.push(text)
      return 2 * Array.from(text).length
    }
    expect(cachedMeasure(counted)('ab')).toBe(4)
    expect(calls).toEqual(['a', 'b'])
    expect(cachedMeasure(counted, 4096, true)('ab')).toBe(2)
    expect(cachedMeasure()('ab')).toBe(2)
  })

  it('cuts, splits and wraps with the string-width measure by default', () => {
    const narrow = linesCachedMeasure(() => 1, 4096, false)
    expect(truncate('日本語', 4)).toBe('日…')
    expect(truncate('日本語', 4, narrow)).toBe('日本語')
    expect(hardSplit('日本語', 3)).toEqual(['日', '本', '語'])
    expect(hardSplit('日本語', 3, narrow)).toEqual(['日本語'])
    expect(wrapText('日本 語', 4)).toEqual([{ text: '日本' }, { text: '語', wrap: 'soft' }])
    expect(wrapText('日本 語', 4, narrow)).toEqual([{ text: '日本 語' }])
    expect(wrapLines('日本\n語', 4)).toEqual([{ text: '日本' }, { text: '語' }])
    expect(wrapLines('日本\n語', 4, narrow)).toEqual([{ text: '日本' }, { text: '語' }])
    expect(graphemes('e\u0301x')).toEqual(['e\u0301', 'x'])
    expect(firstGrapheme('e\u0301x')).toBe('e\u0301')
  })
})
