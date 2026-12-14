/**
 * Colour normalisation. The tx 3 host accepts a foreground or background only
 * as `#rrggbb` and rejects the whole screen for anything else, so every colour
 * the renderer reads passes through {@link normalizeColor} before it can reach
 * a node.
 */

/** The sixteen terminal colour names (lower-cased), as xterm's default palette. */
const NAMED = new Map<string, string>([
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
  ['blackbright', '#7f7f7f'],
  ['redbright', '#ff0000'],
  ['greenbright', '#00ff00'],
  ['yellowbright', '#ffff00'],
  ['bluebright', '#5c5cff'],
  ['magentabright', '#ff00ff'],
  ['cyanbright', '#00ffff'],
  ['whitebright', '#ffffff'],
])

const LONG = /^#[0-9a-f]{6}$/i
const SHORT = /^#([0-9a-f])([0-9a-f])([0-9a-f])$/i

/**
 * A colour as the host accepts it: `#rrggbb` as written, `#rgb` with each
 * digit doubled, a terminal colour name (any case) as its fixed value, and
 * anything else — or a value that is not a string — absent.
 */
export function normalizeColor(value: unknown): string | undefined {
  if (typeof value !== 'string') return undefined
  if (LONG.test(value)) return value
  const short = SHORT.exec(value)
  if (short) return `#${short[1]}${short[1]}${short[2]}${short[2]}${short[3]}${short[3]}`
  return NAMED.get(value.toLowerCase())
}
