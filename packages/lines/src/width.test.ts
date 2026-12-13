// @vitest-environment node
import stringWidth from 'string-width'
import { describe, expect, it } from 'vitest'
import { fallbackGraphemes } from './segment'
import { corpus } from './test-helpers'
import { asciiGlyphs, emojiGlyphs, plainGlyphs } from './theme'
import { defaultWidth } from './width'

const glyphText = [plainGlyphs, asciiGlyphs, emojiGlyphs].flatMap((glyphs) =>
  Object.values(glyphs).flat(),
)

describe('defaultWidth', () => {
  it('agrees with string-width on the fixture corpus, cluster by cluster', () => {
    for (const [kind, text] of Object.entries(corpus)) {
      expect([kind, defaultWidth(text)]).toEqual([kind, stringWidth(text)])
      const clusters = fallbackGraphemes(text)
      const differ = clusters.filter((cluster) => defaultWidth(cluster) !== stringWidth(cluster))
      expect([kind, differ]).toEqual([kind, []])
    }
    for (const glyph of glyphText)
      expect([glyph, defaultWidth(glyph)]).toEqual([glyph, stringWidth(glyph)])
  })

  it('agrees with string-width on every code point of the assigned planes', () => {
    const differ: string[] = []
    for (let codePoint = 0; codePoint <= 0xe0fff; codePoint++) {
      if (codePoint >= 0xd800 && codePoint <= 0xdfff) continue
      // Planes 4 to 13 hold no assigned character.
      if (codePoint === 0x40000) codePoint = 0xe0000
      const char = String.fromCodePoint(codePoint)
      if (defaultWidth(char) !== stringWidth(char)) differ.push(codePoint.toString(16))
    }
    expect(differ).toEqual([])
  })

  it('counts emoji-presentation clusters two cells and the rest by East Asian Width', () => {
    expect(defaultWidth('')).toBe(0)
    expect(defaultWidth('abc')).toBe(3)
    expect(defaultWidth('日本')).toBe(4)
    expect(defaultWidth('e\u0301')).toBe(1)
    expect(defaultWidth('\u0301')).toBe(0)
    expect(defaultWidth('\u200B')).toBe(0)
    expect(defaultWidth('❤\uFE0F')).toBe(2)
    expect(defaultWidth('❤')).toBe(1)
    expect(defaultWidth('1\uFE0F\u20E3')).toBe(2)
    expect(defaultWidth('1\uFE0F')).toBe(1)
    expect(defaultWidth('🇩🇪')).toBe(2)
    expect(defaultWidth('🇩')).toBe(1)
    expect(defaultWidth('☝🏽')).toBe(2)
    expect(defaultWidth('👨\u200D👩\u200D👧')).toBe(2)
    expect(defaultWidth('§')).toBe(1)
    expect(defaultWidth(`a${String.fromCodePoint(0x200d)}`)).toBe(1)
    expect(defaultWidth(`a${'\u0301'.repeat(60)}`)).toBe(1)
  })

  it('shapes Hangul jamo as string-width does', () => {
    for (const text of [
      '\u1100\u1161',
      '\u1100\u1161\u11A8',
      '\u1100\u1100\u1161',
      '\u1100가',
      '\u1161\u11A8',
    ]) {
      expect([text, defaultWidth(text)]).toEqual([text, stringWidth(text)])
    }
  })

  it('measures ESC sequences as nothing', () => {
    expect(defaultWidth('\u001b[31mred\u001b[39m')).toBe(3)
    expect(defaultWidth('\u009b1m日')).toBe(2)
  })
})
