/**
 * `@fx-/chat-tx` — renders a `@fx-/chat-core` transcript as tx 3 screen nodes:
 * one row node per laid-out line, holding styled text nodes, with a click id
 * wherever a click changes what is drawn. Layout is `@fx-/chat-lines`, bundled
 * in; the built module has no imports and touches no `Intl` or timer, so a
 * tx 3 plugin can vendor it and import it by relative path.
 */
export type {
  Attachment,
  ChatMessage,
  ContentBlock,
  CustomBlock,
  DetailLevel,
  MessageMetrics,
  MessageOutcome,
  PlanBlock,
  PlanEntry,
  ReasoningBlock,
  RenderableBlock,
  RenderableMessage,
  Role,
  StatusBlock,
  SystemBlock,
  TextBlock,
  ToolApproval,
  ToolCallBlock,
  ToolKind,
  ToolMedia,
  ToolStatus,
} from '@fx-/chat-core'
export type {
  Geometry,
  Glyphs,
  Measure,
  MessageFrame,
  Scroll,
  ThemeRole,
} from '@fx-/chat-lines'
export {
  asciiGlyphs,
  compactFrame,
  emojiGlyphs,
  firstLine,
  pageBy,
  plainGlyphs,
  scrollBy,
  scrollEnd,
  scrollHome,
  threadedFrame,
} from '@fx-/chat-lines'
export type { RowNode, TextNode } from './nodes'
export type { ChatRenderer, RenderOptions, RenderResult } from './renderer'
export { createChatRenderer } from './renderer'
export type { ChatTheme, NodeAppearance, PartialTheme } from './theme'
export { darkTheme } from './theme'
