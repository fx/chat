/**
 * Click ids: `chat:` plus the JSON of a line target's kind and keys — never
 * its open state, so an id is stable across toggles. Everything after the
 * prefix is private to this package.
 */
import type { DetailLevel } from '@fx-/chat-core'
import { type LineTarget, ROW_PATH } from '@fx-/chat-lines'

const PREFIX = 'chat:'

/** The open-state member a click toggles. */
export interface Toggle {
  key: string
  path: string
}

/**
 * The click id of a line's target at a detail level, or none when a click on
 * it would change nothing drawn there: rows and tool output toggle only at
 * `collapsed` (they are always open otherwise), JSON members at `collapsed`
 * and `details` (they are all open at `full`).
 */
export function clickId(target: LineTarget | undefined, detail: DetailLevel): string | undefined {
  switch (target?.kind) {
    case 'row-toggle':
      return detail === 'collapsed' ? encode(['row', target.rowKey]) : undefined
    case 'tool-output':
      return detail === 'collapsed' ? encode(['output', target.blockId]) : undefined
    case 'json-toggle':
      return detail === 'full' ? undefined : encode(['json', target.blockId, target.path])
    default:
      return undefined
  }
}

function encode(parts: string[]): string {
  return `${PREFIX}${JSON.stringify(parts)}`
}

/** The member an id of this renderer toggles, or none for any other string. */
export function decodeClick(id: unknown): Toggle | undefined {
  if (typeof id !== 'string' || !id.startsWith(PREFIX)) return undefined
  let parts: unknown
  try {
    parts = JSON.parse(id.slice(PREFIX.length))
  } catch {
    return undefined
  }
  if (!Array.isArray(parts) || !parts.every((part) => typeof part === 'string')) return undefined
  const [kind, key, path] = parts as string[]
  if ((kind === 'row' || kind === 'output') && parts.length === 2) {
    return { key: key as string, path: ROW_PATH }
  }
  if (kind === 'json' && parts.length === 3) return { key: key as string, path: path as string }
  return undefined
}
