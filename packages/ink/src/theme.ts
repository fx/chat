/**
 * The injected look of the terminal renderer.
 *
 * Like `@fx-/chat`'s `classNames`, the package decides structure and semantics
 * and the host decides appearance: every piece of text names its ROLE and the
 * theme answers with an appearance. Glyphs (icons, disclosure markers, spinner
 * frames) are injected the same way. The roles, appearances and glyph sets are
 * `@fx-/chat-lines`'; the greyscale theme here is the Ink look, so an
 * un-themed transcript reads correctly on any terminal.
 */
import type { Appearance, Glyphs, Theme, ThemeRole } from '@fx-/chat-lines'

export { asciiGlyphs, emojiGlyphs, plainGlyphs } from '@fx-/chat-lines'

/** Text attributes for one role. An absent attribute is not applied. */
export type InkAppearance = Appearance

/** The semantic roles text is drawn in. */
export type InkThemeRole = ThemeRole

export type InkTheme = Theme

/** Glyphs used by the renderer. */
export type InkGlyphs = Glyphs

/** Greyscale defaults: no hue anywhere. */
export const plainTheme: InkTheme = {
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
