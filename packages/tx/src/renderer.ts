/**
 * The renderer: lays a transcript out with chat-lines, takes the window the
 * scroll state places, and maps each line to a row node. It keeps its own open
 * state and layout cache, and starts no timer.
 */
import type { DetailLevel, RenderableMessage } from '@fx-/chat-core'
import {
  type Geometry,
  type Glyphs,
  type LayoutContext,
  type Measure,
  type MessageFrame,
  type Scroll,
  compactFrame,
  createLayoutCache,
  createOpenStore,
  defaultMeasure,
  firstLine,
  layoutTranscript,
  plainGlyphs,
  scrollEnd,
  terminalMarkdown,
} from '@fx-/chat-lines'
import { clickId, decodeClick } from './clicks'
import { type RowNode, lineToRow } from './nodes'
import { type PartialTheme, effectiveTheme, linesTheme } from './theme'

/** What to render and how. */
export interface RenderOptions {
  /** Cells available across; below 1 lays out at 1. */
  width: number
  /** Rows available; the window is at most this many rows (not padded). */
  height: number
  /** Where the window sits (default: follow the bottom). */
  scroll?: Scroll | undefined
  /** The live message's id. */
  streamingId?: string | undefined
  /** Clock for live facts, timers and the spinner frame (default: the current time). */
  now?: number | undefined
  /** Detail level (default `collapsed`). */
  detail?: DetailLevel | undefined
  /** Role appearances; a partial theme replaces only the roles it names (default `darkTheme`). */
  theme?: PartialTheme | undefined
  /** Glyph set (default `plainGlyphs`). */
  glyphs?: Glyphs | undefined
  /** Message frame (default `compactFrame`). */
  frame?: MessageFrame | undefined
  /** Cell measure (default: chat-lines' default measure). */
  measure?: Measure | undefined
}

/** One render: the window's rows and its geometry. */
export interface RenderResult {
  rows: RowNode[]
  geometry: Geometry
}

/** Renders one conversation; a new conversation gets a new renderer. */
export interface ChatRenderer {
  render(messages: readonly RenderableMessage[], options: RenderOptions): RenderResult
  /**
   * Act on a click id this renderer emitted: toggle what it names and return
   * `true`. Any other string changes nothing and returns `false`.
   */
  click(id: string): boolean
}

/** A renderer with its own open state and layout cache. */
export function createChatRenderer(): ChatRenderer {
  const open = createOpenStore()
  const cache = createLayoutCache()
  return {
    render(messages, options) {
      const theme = effectiveTheme(options.theme)
      const detail = options.detail ?? 'collapsed'
      const ctx: LayoutContext = {
        width: Math.max(1, options.width),
        detail,
        placement: 'inline',
        liveTail: 3,
        isActive: (message) => message.id === options.streamingId,
        now: options.now ?? Date.now(),
        opened: open.snapshot(),
        markdown: terminalMarkdown,
        glyphs: options.glyphs ?? plainGlyphs,
        theme: linesTheme(theme),
        hints: {},
        liveFooter: true,
        frame: options.frame ?? compactFrame,
        measure: options.measure ?? defaultMeasure,
      }
      const { lines } = layoutTranscript(messages, ctx, cache)
      const rows = Math.max(0, options.height)
      const first = firstLine(options.scroll ?? scrollEnd, lines.length, rows)
      return {
        rows: lines
          .slice(first, first + rows)
          .map((line) => lineToRow(line, theme, clickId(line.target, detail))),
        geometry: {
          total: lines.length,
          first,
          rows,
          below: Math.max(0, lines.length - first - rows),
        },
      }
    },
    click(id) {
      const toggle = decodeClick(id)
      if (!toggle) return false
      open.toggle(toggle.key, toggle.path)
      return true
    },
  }
}
