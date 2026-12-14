/**
 * Lines to tx 3 screen nodes: one `row` per line, holding `text` nodes in span
 * order with equal neighbours merged. Every colour written to a node comes
 * through `normalizeColor`.
 */
import type { Line, Span } from '@fx-/chat-lines'
import { normalizeColor } from './colors'
import type { ChatTheme, NodeAppearance } from './theme'

/** A run of styled text. Colours are always `#rrggbb`. */
export interface TextNode {
  type: 'text'
  text: string
  fg?: string
  bg?: string
  bold?: boolean
}

/** One laid-out line: text nodes left to right, and a click id when a click on it changes something. */
export interface RowNode {
  type: 'row'
  children: TextNode[]
  click?: string
}

/** The appearance a span is drawn in under `theme` (see the tx-renderer spec's Theme section). */
export function resolveSpan(item: Span, theme: ChatTheme): NodeAppearance {
  const role = item.role === undefined ? undefined : theme[item.role]
  const literal = normalizeColor(item.color)
  const explicit = normalizeColor(item.style?.color)
  const dim = (item.dim ?? item.style?.dim) === true
  const plain = item.role === undefined || item.role === 'content'
  const muted = dim && plain ? normalizeColor(theme.muted.fg) : undefined
  let fg =
    literal ?? explicit ?? muted ?? normalizeColor(role?.fg) ?? normalizeColor(theme.content.fg)
  let bg = normalizeColor(role?.bg)
  if ((item.inverse ?? item.style?.inverse) === true) {
    fg = normalizeColor(theme.selection.fg)
    bg = normalizeColor(theme.selection.bg)
  }
  const bold = item.bold ?? item.style?.bold ?? role?.bold
  return { fg, bg, bold }
}

function textNode(text: string, appearance: NodeAppearance): TextNode {
  const node: TextNode = { type: 'text', text }
  if (appearance.fg !== undefined) node.fg = appearance.fg
  if (appearance.bg !== undefined) node.bg = appearance.bg
  if (appearance.bold === true) node.bold = true
  return node
}

/**
 * A line as a row: spans resolved and merged where neighbours look the same;
 * a line with no text becomes one space, so a host sizing rows by content
 * still draws it.
 */
export function lineToRow(line: Line, theme: ChatTheme, click?: string): RowNode {
  const children: TextNode[] = []
  for (const item of line.spans) {
    if (item.text === '') continue
    const node = textNode(item.text, resolveSpan(item, theme))
    const last = children[children.length - 1]
    if (last && last.fg === node.fg && last.bg === node.bg && last.bold === node.bold) {
      last.text += node.text
    } else {
      children.push(node)
    }
  }
  if (children.length === 0) children.push({ type: 'text', text: ' ' })
  const row: RowNode = { type: 'row', children }
  if (click !== undefined) row.click = click
  return row
}
