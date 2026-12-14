import * as lines from '@fx-/chat-lines'
import { describe, expect, it } from 'vitest'
import * as tx from './index'

describe('@fx-/chat-tx entry', () => {
  it('exports the renderer, the default theme, and chat-lines’ scroll helpers, frames and glyph sets', () => {
    expect(Object.keys(tx).sort()).toEqual([
      'asciiGlyphs',
      'compactFrame',
      'createChatRenderer',
      'darkTheme',
      'emojiGlyphs',
      'firstLine',
      'pageBy',
      'plainGlyphs',
      'scrollBy',
      'scrollEnd',
      'scrollHome',
      'threadedFrame',
    ])
    for (const name of [
      'asciiGlyphs',
      'compactFrame',
      'emojiGlyphs',
      'firstLine',
      'pageBy',
      'plainGlyphs',
      'scrollBy',
      'scrollEnd',
      'scrollHome',
      'threadedFrame',
    ] as const) {
      expect(tx[name]).toBe(lines[name])
    }
  })
})
