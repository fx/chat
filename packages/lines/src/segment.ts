/**
 * Grapheme segmentation. The default uses the runtime's `Intl.Segmenter`,
 * reached on first use rather than at load, and falls back to a built-in
 * segmenter where the runtime has none (a plain QuickJS isolate). The fallback
 * implements the extended grapheme cluster rules of UAX #29 that transcripts
 * exercise — CR LF, controls, Hangul syllables, extend and spacing marks,
 * emoji modifier and ZWJ sequences, regional-indicator pairs — but not the
 * prepend or Indic conjunct rules.
 */

/** Splits text into grapheme clusters. */
export type Segment = (text: string) => string[]

/** A segmenter: every cluster, or only the first (so a long text is not segmented whole). */
export interface Segmenter {
  all: Segment
  first(text: string): string
}

// Every pattern here uses only `u`-flag property escapes a plain ES2018+
// regex engine (QuickJS included) supports; nothing needs the `v` flag.
const EXTEND = /[\p{Grapheme_Extend}\p{Emoji_Modifier}]/u
const SPACING_MARK = /\p{Mc}/u
const PICTOGRAPHIC = /\p{Extended_Pictographic}/u
const REGIONAL = /\p{Regional_Indicator}/u
const CONTROL = /[\p{Cc}\p{Cf}\p{Zl}\p{Zp}\p{Cs}]/u
const IGNORABLE_UNASSIGNED = /(?=\p{Cn})\p{Default_Ignorable_Code_Point}/u

const ZWJ = 0x200d
const ZWNJ = 0x200c

type Kind =
  | 'cr'
  | 'lf'
  | 'control'
  | 'extend'
  | 'zwj'
  | 'spacing'
  | 'regional'
  | 'l'
  | 'v'
  | 't'
  | 'lv'
  | 'lvt'
  | 'other'

const inRange = (cp: number, ranges: readonly number[]) => {
  for (let i = 0; i < ranges.length; i += 2) {
    if (cp >= (ranges[i] as number) && cp <= (ranges[i + 1] as number)) return true
  }
  return false
}

const LEADING = [0x1100, 0x115f, 0xa960, 0xa97c]
const VOWEL = [0x1160, 0x11a7, 0xd7b0, 0xd7c6]
const TRAILING = [0x11a8, 0x11ff, 0xd7cb, 0xd7fb]

function kindOf(char: string): Kind {
  const cp = char.codePointAt(0) as number
  if (cp === 0x0d) return 'cr'
  if (cp === 0x0a) return 'lf'
  if (cp === ZWJ) return 'zwj'
  if (cp === ZWNJ || EXTEND.test(char)) return 'extend'
  if (CONTROL.test(char) || IGNORABLE_UNASSIGNED.test(char)) return 'control'
  if (cp === 0x0e33 || cp === 0x0eb3 || SPACING_MARK.test(char)) return 'spacing'
  if (REGIONAL.test(char)) return 'regional'
  if (cp >= 0xac00 && cp <= 0xd7a3) return (cp - 0xac00) % 28 === 0 ? 'lv' : 'lvt'
  if (inRange(cp, LEADING)) return 'l'
  if (inRange(cp, VOWEL)) return 'v'
  if (inRange(cp, TRAILING)) return 't'
  return 'other'
}

/** What the rules need to know about the cluster so far. */
interface State {
  prev: Kind
  /** The cluster is an Extended_Pictographic followed by extends (and maybe a ZWJ). */
  pictographic: boolean
  /** Regional indicators in the current run. */
  regional: number
}

const HANGUL_NEXT: Partial<Record<Kind, readonly Kind[]>> = {
  l: ['l', 'v', 'lv', 'lvt'],
  v: ['v', 't'],
  lv: ['v', 't'],
  t: ['t'],
  lvt: ['t'],
}

/** Whether a cluster boundary falls between the state's last character and `next`. */
function breaksBefore(state: State, next: Kind, nextChar: string): boolean {
  const { prev } = state
  if (prev === 'cr' && next === 'lf') return false
  if (prev === 'cr' || prev === 'lf' || prev === 'control') return true
  if (next === 'cr' || next === 'lf' || next === 'control') return true
  if (HANGUL_NEXT[prev]?.includes(next)) return false
  if (next === 'extend' || next === 'zwj' || next === 'spacing') return false
  if (prev === 'zwj' && state.pictographic && PICTOGRAPHIC.test(nextChar)) return false
  if (prev === 'regional' && next === 'regional') return state.regional % 2 === 0
  return true
}

function advance(state: State, kind: Kind, char: string, boundary: boolean): State {
  const continues =
    !boundary &&
    state.pictographic &&
    (kind === 'zwj' || (kind === 'extend' && state.prev !== 'zwj'))
  const pictographic = continues || PICTOGRAPHIC.test(char)
  const regional = kind === 'regional' ? (boundary ? 1 : state.regional + 1) : 0
  return { prev: kind, pictographic, regional }
}

/** Grapheme clusters of `text` by the built-in rules (no `Intl` needed). */
export function fallbackGraphemes(text: string, limit = Number.POSITIVE_INFINITY): string[] {
  const clusters: string[] = []
  let current = ''
  let state: State | undefined
  for (const char of text) {
    const kind = kindOf(char)
    const boundary = state === undefined || breaksBefore(state, kind, char)
    if (boundary && current) {
      clusters.push(current)
      if (clusters.length >= limit) return clusters
      current = ''
    }
    current += char
    state = advance(
      state ?? { prev: 'other', pictographic: false, regional: 0 },
      kind,
      char,
      boundary,
    )
  }
  if (current) clusters.push(current)
  return clusters
}

const builtIn: Segmenter = {
  all: (text) => fallbackGraphemes(text),
  first: (text) => fallbackGraphemes(text, 1)[0] ?? '',
}

interface IntlLike {
  Segmenter?: new () => { segment(text: string): Iterable<{ segment: string }> }
}

/** The segmenter for a runtime's `Intl`: its grapheme segmenter, or the built-in one without it. */
export function segmenterFor(intl: IntlLike | undefined): Segmenter {
  const Native = intl?.Segmenter
  if (typeof Native !== 'function') return builtIn
  const native = new Native()
  return {
    all: (text) => Array.from(native.segment(text), (s) => s.segment),
    first: (text) => {
      for (const { segment } of native.segment(text)) return segment
      return ''
    },
  }
}

let resolved: Segmenter | undefined

/** The default segmenter, resolved on first use (never at load) and kept. */
export function defaultSegmenter(): Segmenter {
  resolved ??= segmenterFor((globalThis as { Intl?: IntlLike }).Intl)
  return resolved
}
