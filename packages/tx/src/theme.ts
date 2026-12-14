/**
 * The tx theme: every chat-lines role mapped to what a tx 3 text node can
 * carry — a foreground, a background and bold.
 */
import type { Appearance, Theme, ThemeRole } from '@fx-/chat-lines'
import { normalizeColor } from './colors'

/** What a role looks like on a text node. Colours are normalised when read. */
export interface NodeAppearance {
  fg?: string | undefined
  bg?: string | undefined
  bold?: boolean | undefined
}

/** Every chat-lines role mapped to a node appearance. */
export type ChatTheme = Record<ThemeRole, NodeAppearance>

/** The default theme, for a dark background: every role sets `fg`, all colours `#rrggbb`. */
export const darkTheme: ChatTheme = {
  content: { fg: '#d4d4d4' },
  muted: { fg: '#8a8f98' },
  strong: { fg: '#e5e7eb', bold: true },
  marker: { fg: '#6b7280' },
  chrome: { fg: '#4b5563' },
  cursor: { fg: '#0b1220', bg: '#7dd3fc' },
  positive: { fg: '#86efac' },
  caution: { fg: '#fcd34d' },
  danger: { fg: '#fca5a5', bold: true },
  user: { fg: '#e5e7eb', bold: true },
  assistant: { fg: '#7dd3fc' },
  accent: { fg: '#7dd3fc' },
  code: { fg: '#fbbf24' },
  link: { fg: '#93c5fd' },
  selection: { fg: '#0b1220', bg: '#7dd3fc' },
}

const ROLES = Object.keys(darkTheme) as ThemeRole[]

/** A theme naming only some roles; the rest come from `darkTheme`. */
export type PartialTheme = { [R in ThemeRole]?: NodeAppearance | undefined }

/** `darkTheme` with the roles a partial theme names replaced. */
export function effectiveTheme(theme: PartialTheme | undefined): ChatTheme {
  const out = {} as ChatTheme
  for (const role of ROLES) out[role] = theme?.[role] ?? darkTheme[role]
  return out
}

/**
 * The chat-lines theme layout reads (only to resolve accents): each role's
 * normalised `fg` as its colour, and its bold.
 */
export function linesTheme(theme: ChatTheme): Theme {
  const out = {} as Theme
  for (const role of ROLES) {
    const appearance: Appearance = {}
    const color = normalizeColor(theme[role].fg)
    if (color !== undefined) appearance.color = color
    const bold = theme[role].bold
    if (bold !== undefined) appearance.bold = bold
    out[role] = appearance
  }
  return out
}
