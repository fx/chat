/**
 * `@fx-/chat-lines` — lays a `@fx-/chat-core` transcript out as lines for a
 * cell grid: styled spans with an owner, a copy join and an optional click
 * target, measured in terminal cells. It draws nothing; a renderer turns
 * lines into its own output. Nothing here needs React, a DOM, Node or `Intl`,
 * and loading it has no side effects, so it runs in a plain JS isolate.
 */
export { compactFrame, threadedFrame } from './frames'
export type { CellBox, ImageLayoutOptions, ImageProvider, ImageState } from './images'
export { THUMBNAIL, layoutImage } from './images'
export type {
  BlockLayoutContext,
  FooterHints,
  FrameInput,
  LayoutContext,
  LineDraft,
  MarkdownLayout,
  MessageFrame,
  OpenState,
} from './layout'
export {
  NOTHING_OPEN,
  ROW_PATH,
  footerSpans,
  layoutBody,
  layoutMessage,
  plainMarkdownLayout,
  resolveAccent,
  showsSomething,
} from './layout'
export * from './markdown'
export type { Measure, WrappedRow } from './measure'
export {
  cachedMeasure,
  defaultMeasure,
  firstGrapheme,
  graphemes,
  hardSplit,
  truncate,
  wrapLines,
  wrapText,
} from './measure'
export type { Line, LineTarget, Span } from './model'
export { lineText, prefix, span, suffix } from './model'
export type { OpenStore } from './open'
export { createOpenStore } from './open'
export { stripControls, stripControlsDeep } from './sanitize'
export type { Geometry, Scroll } from './scroll'
export { firstLine, pageBy, scrollBy, scrollEnd, scrollHome } from './scroll'
export type { Segment } from './segment'
export { fallbackGraphemes } from './segment'
export type { Appearance, Glyphs, Theme, ThemeRole } from './theme'
export { asciiGlyphs, emojiGlyphs, plainGlyphs } from './theme'
export type { LayoutCache } from './transcript'
export { createLayoutCache, layoutSignature, layoutTranscript } from './transcript'
export { defaultWidth } from './width'
