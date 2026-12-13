// @vitest-environment node
import { describe, expect, it } from 'vitest'
import { defaultSegmenter, fallbackGraphemes, segmenterFor } from './segment'
import { corpus } from './test-helpers'
import { asciiGlyphs, emojiGlyphs, plainGlyphs } from './theme'

const native = new Intl.Segmenter()
const intl = (text: string) => Array.from(native.segment(text), (s) => s.segment)
const glyphText = [plainGlyphs, asciiGlyphs, emojiGlyphs]
  .flatMap((glyphs) => Object.values(glyphs).flat())
  .join(' ')

describe('fallback segmenter', () => {
  it('agrees with Intl.Segmenter on the fixture corpus and the shipped glyph sets', () => {
    for (const [kind, text] of Object.entries({ ...corpus, glyphs: glyphText })) {
      expect([kind, fallbackGraphemes(text)]).toEqual([kind, intl(text)])
    }
  })

  it('keeps CR LF together and breaks around other controls', () => {
    expect(fallbackGraphemes('a\r\nb\rc\nd')).toEqual(['a', '\r\n', 'b', '\r', 'c', '\n', 'd'])
    expect(fallbackGraphemes('a\u0301\u0007\u0301')).toEqual(['a\u0301', '\u0007', '\u0301'])
    expect(fallbackGraphemes('กำ क\u093E')).toEqual(intl('กำ क\u093E'))
  })

  it('pairs regional indicators, joins only pictographs across a ZWJ, and stops at a limit', () => {
    expect(fallbackGraphemes('🇩🇪🇯')).toEqual(['🇩🇪', '🇯'])
    expect(fallbackGraphemes('a\u200D😀')).toEqual(['a\u200D', '😀'])
    expect(fallbackGraphemes('😀\u200D\u0301😀')).toEqual(['😀\u200D\u0301', '😀'])
    expect(fallbackGraphemes('abc', 2)).toEqual(['a', 'b'])
    expect(fallbackGraphemes('')).toEqual([])
  })
})

describe('segmenterFor', () => {
  it('uses the runtime grapheme segmenter when there is one', () => {
    const segmenter = segmenterFor(Intl)
    expect(segmenter.all('e\u0301x')).toEqual(['e\u0301', 'x'])
    expect(segmenter.first('e\u0301x')).toBe('e\u0301')
    expect(segmenter.first('')).toBe('')
  })

  it('falls back to the built-in rules without Intl or without a segmenter', () => {
    for (const segmenter of [segmenterFor(undefined), segmenterFor({})]) {
      expect(segmenter.all('👨\u200D👩\u200D👧x')).toEqual(['👨\u200D👩\u200D👧', 'x'])
      expect(segmenter.first('👨\u200D👩\u200D👧x')).toBe('👨\u200D👩\u200D👧')
      expect(segmenter.first('')).toBe('')
    }
  })

  it('resolves the default once and keeps it', () => {
    expect(defaultSegmenter()).toBe(defaultSegmenter())
    expect(defaultSegmenter().all('ab')).toEqual(['a', 'b'])
  })
})
