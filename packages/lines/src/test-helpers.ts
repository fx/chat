import type { Theme } from './theme'

/** A greyscale theme for tests (the same roles as `@fx-/chat-ink`'s `plainTheme`). */
export const plainTheme: Theme = {
  content: {},
  muted: { dim: true },
  strong: { bold: true },
  marker: { dim: true },
  chrome: { dim: true },
  cursor: { inverse: true },
  positive: {},
  caution: {},
  danger: { bold: true },
  user: { bold: true },
  assistant: { dim: true },
  accent: {},
  code: {},
  link: { underline: true },
  selection: { inverse: true },
}

/**
 * The fixture corpus the built-in segmenter and width are held to: what
 * transcripts carry, one string per kind.
 */
export const corpus: Record<string, string> = {
  ascii: 'The quick brown fox — no, plain: jumps over 13 lazy dogs! ~`{}|',
  latinMarks:
    'cafe\u0301 re\u0301sume\u0301 a\u0300\u0301b n\u0303o\u0308 Z\u0335\u0321a\u0337l\u0336g\u0338o',
  precomposed: 'café résumé Ångström naïve',
  hangul:
    '한국어 텍스트 각 \u1100\u1161\u11A8 \u1100\u1161 \u1100\u1100\u1161 \u1161 \u11A8 가\u11A8',
  cjk: '日本語のテキスト 中文文本 漢字かなカナ',
  fullwidth: 'ＡＢＣ１２３！？ ｶﾞｷﾞ ｰ ￥￦',
  emojiPresentation: '😀 🚀 ⌚ 🧠 🔧 📜 📋 📷 📎 ⏳',
  emojiVs16: '❤\uFE0F ☺\uFE0F ✔\uFE0F ©\uFE0F ™\uFE0F ↔\uFE0F ☝\uFE0F',
  emojiText: '❤ ☺ ✔ © ™ ↔ ☝ ⌚\uFE0E',
  zwjFamilies:
    '👨\u200D👩\u200D👧 👨\u200D👩\u200D👧\u200D👦 👩\u200D❤\uFE0F\u200D👨 🏳\uFE0F\u200D🌈 👁\uFE0F\u200D🗨\uFE0F 🧑\u200D💻',
  flags: '🇩🇪 🇯🇵 🇺🇸 🇬🇧 🏴\u{E0067}\u{E0062}\u{E0065}\u{E006E}\u{E0067}\u{E007F}',
  keycaps: '1\uFE0F\u20E3 #\uFE0F\u20E3 *\uFE0F\u20E3 0\u20E3',
  skinTones: '👍🏻 👍🏿 ☝🏽 🧑🏾\u200D💻 👋🏼',
  controls: 'a\tb\u200Bc\u00ADd\u2060e',
  boxDrawing: '╭──── 21:06 ─╮ │ ▸ ▾ ┊ ┼ ╰',
}
