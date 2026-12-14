import { describe, expect, it } from 'vitest'
import { normalizeColor } from './colors'

describe('normalizeColor', () => {
  it('keeps #rrggbb as written, in either case', () => {
    expect(normalizeColor('#a1b2c3')).toBe('#a1b2c3')
    expect(normalizeColor('#A1B2C3')).toBe('#A1B2C3')
  })

  it('doubles each digit of #rgb', () => {
    expect(normalizeColor('#abc')).toBe('#aabbcc')
    expect(normalizeColor('#fA0')).toBe('#ffAA00')
  })

  it.each([
    ['black', '#000000'],
    ['red', '#cd0000'],
    ['green', '#00cd00'],
    ['yellow', '#cdcd00'],
    ['blue', '#0000ee'],
    ['magenta', '#cd00cd'],
    ['cyan', '#00cdcd'],
    ['white', '#e5e5e5'],
    ['gray', '#7f7f7f'],
    ['grey', '#7f7f7f'],
    ['blackBright', '#7f7f7f'],
    ['redBright', '#ff0000'],
    ['greenBright', '#00ff00'],
    ['yellowBright', '#ffff00'],
    ['blueBright', '#5c5cff'],
    ['magentaBright', '#ff00ff'],
    ['cyanBright', '#00ffff'],
    ['whiteBright', '#ffffff'],
  ])('maps the terminal name %s to %s', (name, value) => {
    expect(normalizeColor(name)).toBe(value)
    expect(normalizeColor(name.toUpperCase())).toBe(value)
  })

  it.each([
    'ansi256(42)',
    'rgb(1, 2, 3)',
    'orange',
    '#abcd',
    '#abcdef12',
    '#ab',
    'abcdef',
    '#ggg',
    ' #abcdef',
    '',
    'constructor',
    'toString',
  ])('drops %j', (value) => {
    expect(normalizeColor(value)).toBeUndefined()
  })

  it('drops values that are not strings', () => {
    expect(normalizeColor(undefined)).toBeUndefined()
    expect(normalizeColor(0x112233)).toBeUndefined()
    expect(normalizeColor(null)).toBeUndefined()
  })
})
