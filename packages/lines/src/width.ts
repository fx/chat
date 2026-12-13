import { stripControls } from './sanitize'
/**
 * The dependency-free default cell width: what `string-width` (the measure Ink
 * lays out by) returns, without `Intl` or `v`-flag regular expressions, so it
 * loads in a plain isolate. Per grapheme cluster: 0 when nothing in it prints
 * (controls, combining and enclosing marks, format characters, other
 * default-ignorables); 2 for an emoji-presentation cluster (default emoji
 * presentation, VS16, a keycap, a ZWJ sequence of pictographs, a flag, a skin
 * tone); Hangul jamo shaping as `string-width` shapes it; otherwise the East
 * Asian Width of the first printing character (Wide and Fullwidth 2, all else
 * — Ambiguous included — 1) plus that of trailing spacing marks and
 * halfwidth/fullwidth forms.
 */
import { defaultSegmenter } from './segment'

/**
 * East Asian Wide (W) and Fullwidth (F) code points, as inclusive
 * `start, end` pairs in ascending order, generated from the East Asian Width
 * data `string-width` 8.3.0 uses (`get-east-asian-width` 1.7.0). A newer
 * Unicode release can move a code point until this table is regenerated; the
 * agreement test against `string-width` finds where.
 */
// biome-ignore format: a range table reads best packed
const WIDE: readonly number[] = [
  0x1100, 0x115f, 0x231a, 0x231b, 0x2329, 0x232a, 0x23e9, 0x23ec, 0x23f0, 0x23f0, 0x23f3, 0x23f3,
  0x25fd, 0x25fe, 0x2614, 0x2615, 0x2630, 0x2637, 0x2648, 0x2653, 0x267f, 0x267f, 0x268a, 0x268f,
  0x2693, 0x2693, 0x26a1, 0x26a1, 0x26aa, 0x26ab, 0x26bd, 0x26be, 0x26c4, 0x26c5, 0x26ce, 0x26ce,
  0x26d4, 0x26d4, 0x26ea, 0x26ea, 0x26f2, 0x26f3, 0x26f5, 0x26f5, 0x26fa, 0x26fa, 0x26fd, 0x26fd,
  0x2705, 0x2705, 0x270a, 0x270b, 0x2728, 0x2728, 0x274c, 0x274c, 0x274e, 0x274e, 0x2753, 0x2755,
  0x2757, 0x2757, 0x2795, 0x2797, 0x27b0, 0x27b0, 0x27bf, 0x27bf, 0x2b1b, 0x2b1c, 0x2b50, 0x2b50,
  0x2b55, 0x2b55, 0x2e80, 0x2e99, 0x2e9b, 0x2ef3, 0x2f00, 0x2fd5, 0x2ff0, 0x303e, 0x3041, 0x3096,
  0x3099, 0x30ff, 0x3105, 0x312f, 0x3131, 0x318e, 0x3190, 0x31e5, 0x31ef, 0x321e, 0x3220, 0x3247,
  0x3250, 0xa48c, 0xa490, 0xa4c6, 0xa960, 0xa97c, 0xac00, 0xd7a3, 0xf900, 0xfaff, 0xfe10, 0xfe19,
  0xfe30, 0xfe52, 0xfe54, 0xfe66, 0xfe68, 0xfe6b, 0xff01, 0xff60, 0xffe0, 0xffe6, 0x16fe0,
  0x16fe4, 0x16ff0, 0x16ff6, 0x17000, 0x18cda, 0x18cff, 0x18d20, 0x18d80, 0x18df2, 0x18e00,
  0x19191, 0x191a0, 0x191d2, 0x1aff0, 0x1aff3, 0x1aff5, 0x1affb, 0x1affd, 0x1affe, 0x1b000,
  0x1b128, 0x1b132, 0x1b132, 0x1b150, 0x1b152, 0x1b155, 0x1b155, 0x1b164, 0x1b168, 0x1b170,
  0x1b2fb, 0x1d300, 0x1d356, 0x1d360, 0x1d376, 0x1f004, 0x1f004, 0x1f0cf, 0x1f0cf, 0x1f18e,
  0x1f18e, 0x1f191, 0x1f19a, 0x1f1ae, 0x1f1ae, 0x1f200, 0x1f202, 0x1f210, 0x1f23b, 0x1f240,
  0x1f248, 0x1f250, 0x1f251, 0x1f260, 0x1f265, 0x1f300, 0x1f320, 0x1f32d, 0x1f335, 0x1f337,
  0x1f37c, 0x1f37e, 0x1f393, 0x1f3a0, 0x1f3ca, 0x1f3cf, 0x1f3d3, 0x1f3e0, 0x1f3f0, 0x1f3f4,
  0x1f3f4, 0x1f3f8, 0x1f43e, 0x1f440, 0x1f440, 0x1f442, 0x1f4fc, 0x1f4ff, 0x1f53d, 0x1f54b,
  0x1f54e, 0x1f550, 0x1f567, 0x1f57a, 0x1f57a, 0x1f595, 0x1f596, 0x1f5a4, 0x1f5a4, 0x1f5fb,
  0x1f64f, 0x1f680, 0x1f6c5, 0x1f6cc, 0x1f6cc, 0x1f6d0, 0x1f6d2, 0x1f6d5, 0x1f6d9, 0x1f6dc,
  0x1f6df, 0x1f6eb, 0x1f6ec, 0x1f6f4, 0x1f6fc, 0x1f7da, 0x1f7da, 0x1f7e0, 0x1f7eb, 0x1f7f0,
  0x1f7f0, 0x1f90c, 0x1f93a, 0x1f93c, 0x1f945, 0x1f947, 0x1f9ff, 0x1fa70, 0x1fa7c, 0x1fa80,
  0x1fac6, 0x1fac8, 0x1fac8, 0x1facc, 0x1fadd, 0x1fadf, 0x1faeb, 0x1faef, 0x1fafa, 0x20000,
  0x2fffd, 0x30000, 0x3fffd,
]

function isWide(cp: number): boolean {
  let low = 0
  let high = WIDE.length / 2 - 1
  while (low <= high) {
    const mid = (low + high) >> 1
    if (cp < (WIDE[mid * 2] as number)) high = mid - 1
    else if (cp > (WIDE[mid * 2 + 1] as number)) low = mid + 1
    else return true
  }
  return false
}

const eastAsianWidth = (cp: number) => (isWide(cp) ? 2 : 1)

const VISIBLE = /[^\p{Default_Ignorable_Code_Point}\p{Cc}\p{Cf}\p{Mn}\p{Me}\p{Cs}]/u
const SPACING_MARK = /\p{Mc}/u
const PICTOGRAPHIC = /\p{Extended_Pictographic}/gu
const EMOJI = /\p{Emoji}/u
const PRESENTATION = /\p{Emoji_Presentation}/u
const MODIFIER_BASE = /\p{Emoji_Modifier_Base}/u
const MODIFIER = /\p{Emoji_Modifier}/u
const REGIONAL = /\p{Regional_Indicator}/gu
const KEYCAP_BASE = /^[0-9#*]$/
const KEYCAP = /^[0-9#*]\uFE0F?\u20E3$/

/** Whether a cluster draws as a two-cell emoji. */
function isEmoji(cluster: string): boolean {
  if (cluster.length > 50) return false
  if (KEYCAP.test(cluster)) return true
  const chars = Array.from(cluster)
  const first = chars[0] as string
  const regional = cluster.match(REGIONAL)?.length ?? 0
  if (regional > 0) return regional === 2 && chars.length === 2
  if (cluster.includes('\u200D') && (cluster.match(PICTOGRAPHIC)?.length ?? 0) >= 2) return true
  if (PRESENTATION.test(first)) return true
  if (chars[1] === '\uFE0F' && EMOJI.test(first) && !KEYCAP_BASE.test(first)) return true
  return MODIFIER_BASE.test(first) && chars[1] !== undefined && MODIFIER.test(chars[1])
}

const isLeadingJamo = (cp: number | undefined) =>
  cp !== undefined && ((cp >= 0x1100 && cp <= 0x115f) || (cp >= 0xa960 && cp <= 0xa97c))
const isVowelJamo = (cp: number | undefined) =>
  cp !== undefined && ((cp >= 0x1160 && cp <= 0x11a7) || (cp >= 0xd7b0 && cp <= 0xd7c6))
const isTrailingJamo = (cp: number | undefined) =>
  cp !== undefined && ((cp >= 0x11a8 && cp <= 0x11ff) || (cp >= 0xd7cb && cp <= 0xd7fb))
const isJamo = (cp: number) => isLeadingJamo(cp) || isVowelJamo(cp) || isTrailingJamo(cp)

/** A cluster starting with Hangul jamo, shaped as `string-width` shapes it; else undefined. */
function hangulWidth(visible: string): number | undefined {
  const cps = Array.from(visible)
    .filter((char) => VISIBLE.test(char))
    .map((char) => char.codePointAt(0) as number)
  let width = 0
  for (let i = 0; i < cps.length; i++) {
    const cp = cps[i] as number
    if (!isJamo(cp)) {
      if (width === 0) return undefined
      for (const rest of cps.slice(i)) width += eastAsianWidth(rest)
      return width
    }
    if (isLeadingJamo(cp) && isVowelJamo(cps[i + 1])) {
      width += 2
      i += isTrailingJamo(cps[i + 2]) ? 2 : 1
      continue
    }
    width += eastAsianWidth(cp)
  }
  return width
}

function clusterWidth(cluster: string): number {
  const start = cluster.search(VISIBLE)
  if (start === -1) return 0
  if (isEmoji(cluster)) return 2
  const visible = cluster.slice(start)
  const hangul = hangulWidth(visible)
  if (hangul !== undefined) return hangul
  const [first, ...rest] = Array.from(visible)
  let width = eastAsianWidth((first as string).codePointAt(0) as number)
  for (const char of rest) {
    if (SPACING_MARK.test(char) || (char >= '\uFF00' && char <= '\uFFEF')) {
      width += eastAsianWidth(char.codePointAt(0) as number)
    }
  }
  return width
}

/** Cells `text` takes in a terminal (ESC sequences and controls take none). */
export function defaultWidth(text: string): number {
  const clean = text.includes('\u001B') || text.includes('\u009B') ? stripControls(text) : text
  if (/^[ -~]*$/.test(clean)) return clean.length
  let width = 0
  for (const cluster of defaultSegmenter().all(clean)) width += clusterWidth(cluster)
  return width
}
