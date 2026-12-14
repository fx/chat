import { span } from '@fx-/chat-lines'
import { describe, expect, it } from 'vitest'
import { lineToRow, resolveSpan } from './nodes'
import { line } from './test-helpers'
import { type ChatTheme, darkTheme, effectiveTheme } from './theme'

const theme: ChatTheme = effectiveTheme({
  content: { fg: '#111111' },
  muted: { fg: '#222222' },
  link: { fg: '#333333', bg: '#444444', bold: true },
  code: { fg: '#555555' },
  positive: { fg: '#666666' },
  selection: { fg: '#777777', bg: '#888888' },
})

describe('resolveSpan', () => {
  describe('fg', () => {
    it('takes the literal colour first', () => {
      expect(
        resolveSpan(
          span('x', { color: '#abcdef', style: { color: '#000000' }, role: 'link' }),
          theme,
        ).fg,
      ).toBe('#abcdef')
    })

    it('then the explicit appearance’s colour', () => {
      expect(resolveSpan(span('x', { style: { color: '#000000' }, role: 'link' }), theme).fg).toBe(
        '#000000',
      )
    })

    it('then the role’s fg', () => {
      expect(resolveSpan(span('x', { role: 'link' }), theme).fg).toBe('#333333')
    })

    it('then the content role’s fg, for a span with no role or a role with none', () => {
      expect(resolveSpan(span('x'), theme).fg).toBe('#111111')
      expect(resolveSpan(span('x', { role: 'link' }), { ...theme, link: {} }).fg).toBe('#111111')
    })

    it('else none', () => {
      expect(resolveSpan(span('x'), { ...theme, content: {} }).fg).toBeUndefined()
    })

    it('falls through every colour that does not normalise', () => {
      const odd = { ...theme, link: { fg: 'ansi256(3)' } }
      expect(
        resolveSpan(span('x', { color: 'rgb(1,2,3)', style: { color: 'pink' }, role: 'link' }), odd)
          .fg,
      ).toBe('#111111')
      expect(resolveSpan(span('x', { color: 'red' }), theme).fg).toBe('#cd0000')
    })
  })

  describe('dim', () => {
    it('draws a dim content or role-less span in the muted fg', () => {
      expect(resolveSpan(span('x', { dim: true }), theme).fg).toBe('#222222')
      expect(resolveSpan(span('x', { role: 'content', dim: true }), theme).fg).toBe('#222222')
      expect(resolveSpan(span('x', { style: { dim: true } }), theme).fg).toBe('#222222')
    })

    it('keeps the colour of a dim span in another role', () => {
      expect(resolveSpan(span('x', { role: 'positive', dim: true }), theme).fg).toBe('#666666')
    })

    it('yields to a literal or explicit colour', () => {
      expect(resolveSpan(span('x', { dim: true, color: '#abcdef' }), theme).fg).toBe('#abcdef')
      expect(resolveSpan(span('x', { dim: true, style: { color: '#abcdef' } }), theme).fg).toBe(
        '#abcdef',
      )
    })

    it('falls through to the content fg when muted has none', () => {
      expect(resolveSpan(span('x', { dim: true }), { ...theme, muted: {} }).fg).toBe('#111111')
    })

    it('is off when the span says so', () => {
      expect(resolveSpan(span('x', { dim: false, style: { dim: true } }), theme).fg).toBe('#111111')
    })
  })

  it('takes bg from the role only', () => {
    expect(resolveSpan(span('x', { role: 'link' }), theme).bg).toBe('#444444')
    expect(resolveSpan(span('x'), theme).bg).toBeUndefined()
    expect(
      resolveSpan(span('x', { role: 'link' }), { ...theme, link: { bg: '#12' } }).bg,
    ).toBeUndefined()
  })

  describe('bold', () => {
    it('takes the span’s own bold first, including false', () => {
      expect(resolveSpan(span('x', { bold: true }), theme).bold).toBe(true)
      expect(resolveSpan(span('x', { bold: false, role: 'link' }), theme).bold).toBe(false)
    })

    it('then the explicit appearance’s, then the role’s', () => {
      expect(resolveSpan(span('x', { style: { bold: false }, role: 'link' }), theme).bold).toBe(
        false,
      )
      expect(resolveSpan(span('x', { role: 'link' }), theme).bold).toBe(true)
      expect(resolveSpan(span('x'), theme).bold).toBeUndefined()
    })
  })

  it('replaces fg and bg with the selection role when inverse', () => {
    expect(
      resolveSpan(span('x', { inverse: true, role: 'link', color: '#abcdef' }), theme),
    ).toEqual({ fg: '#777777', bg: '#888888', bold: true })
    expect(resolveSpan(span('x', { style: { inverse: true } }), theme)).toMatchObject({
      fg: '#777777',
      bg: '#888888',
    })
    expect(
      resolveSpan(span('x', { inverse: true }), { ...theme, selection: { fg: 'navy' } }),
    ).toEqual({ fg: undefined, bg: undefined, bold: undefined })
  })
})

describe('lineToRow', () => {
  it('makes one text node per span, in order, carrying only type, text, fg, bg and bold', () => {
    const row = lineToRow(
      line([
        span('a', { role: 'link', italic: true, underline: true, strike: true, chrome: true }),
        span('b', { role: 'code', copyEach: ' ' }),
      ]),
      theme,
    )
    expect(row).toEqual({
      type: 'row',
      children: [
        { type: 'text', text: 'a', fg: '#333333', bg: '#444444', bold: true },
        { type: 'text', text: 'b', fg: '#555555' },
      ],
    })
  })

  it('merges consecutive spans that resolve to the same appearance', () => {
    const row = lineToRow(
      line([
        span('a', { role: 'code' }),
        span('b', { color: '#555555' }),
        span('c', { role: 'content' }),
        span('', { role: 'link' }),
        span('d'),
        span('e', { bold: true }),
      ]),
      theme,
    )
    expect(row.children).toEqual([
      { type: 'text', text: 'ab', fg: '#555555' },
      { type: 'text', text: 'cd', fg: '#111111' },
      { type: 'text', text: 'e', fg: '#111111', bold: true },
    ])
  })

  it('does not write bold: false', () => {
    expect(lineToRow(line([span('a', { bold: false })]), theme).children[0]).toEqual({
      type: 'text',
      text: 'a',
      fg: '#111111',
    })
  })

  it('draws a line with no text as a single space', () => {
    expect(lineToRow(line([]), theme).children).toEqual([{ type: 'text', text: ' ' }])
    expect(lineToRow(line([span('', { role: 'link' })]), theme).children).toEqual([
      { type: 'text', text: ' ' },
    ])
  })

  it('keeps whitespace text as it is', () => {
    expect(lineToRow(line([span('  ', { chrome: true })]), darkTheme).children).toEqual([
      { type: 'text', text: '  ', fg: darkTheme.content.fg },
    ])
  })

  it('carries a click id only when given one', () => {
    expect(lineToRow(line([span('a')]), theme, 'chat:x').click).toBe('chat:x')
    expect('click' in lineToRow(line([span('a')]), theme)).toBe(false)
  })
})
