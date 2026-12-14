import { describe, expect, it } from 'vitest'
import { HEX } from './test-helpers'
import { darkTheme, effectiveTheme, linesTheme } from './theme'

const ROLES = [
  'content',
  'muted',
  'strong',
  'marker',
  'chrome',
  'cursor',
  'positive',
  'caution',
  'danger',
  'user',
  'assistant',
  'accent',
  'code',
  'link',
  'selection',
] as const

describe('darkTheme', () => {
  it('maps every role, each setting fg and any bg as #rrggbb', () => {
    expect(Object.keys(darkTheme).sort()).toEqual([...ROLES].sort())
    for (const role of ROLES) {
      const appearance = darkTheme[role]
      expect(appearance.fg).toMatch(HEX)
      if (appearance.bg !== undefined) expect(appearance.bg).toMatch(HEX)
    }
  })
})

describe('effectiveTheme', () => {
  it('is darkTheme without a theme', () => {
    expect(effectiveTheme(undefined)).toEqual(darkTheme)
  })

  it('replaces only the roles a partial theme names', () => {
    const theme = effectiveTheme({ link: { fg: '#000000' }, code: undefined })
    expect(theme.link).toEqual({ fg: '#000000' })
    expect(theme.code).toBe(darkTheme.code)
    expect(theme.content).toBe(darkTheme.content)
  })
})

describe('linesTheme', () => {
  it('carries each role’s normalised fg as its colour, and its bold', () => {
    const theme = linesTheme(
      effectiveTheme({
        link: { fg: 'blue' },
        code: { fg: '#fa0', bold: false },
        muted: { fg: 'ansi256(8)' },
        caution: {},
      }),
    )
    expect(theme.link).toEqual({ color: '#0000ee' })
    expect(theme.code).toEqual({ color: '#ffaa00', bold: false })
    expect(theme.muted).toEqual({})
    expect(theme.caution).toEqual({})
    expect(theme.strong).toEqual({ color: darkTheme.strong.fg, bold: true })
    expect(theme.selection).toEqual({ color: darkTheme.selection.fg })
  })
})
