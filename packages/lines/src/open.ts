/**
 * Open state for foldable rows and JSON members, kept outside any renderer:
 * a store toggles members and hands out immutable snapshots, so every
 * renderer keys rows (under {@link ROW_PATH}) and JSON members the same way.
 */
import type { OpenState } from './layout'

/** Toggles open members and hands out snapshots of them. */
export interface OpenStore {
  /** Open a closed member, or close an open one. */
  toggle(blockId: string, path: string): void
  /**
   * The current state. A snapshot never changes: it is the same object until
   * the next toggle, which bumps the version a new snapshot carries.
   */
  snapshot(): OpenState
}

const key = (blockId: string, path: string) => `${blockId}␟${path}`

/** A new open-state store with nothing open. */
export function createOpenStore(): OpenStore {
  let open = new Set<string>()
  let version = 0
  const capture = (members: ReadonlySet<string>, at: number): OpenState => ({
    version: at,
    isOpen: (blockId, path) => members.has(key(blockId, path)),
  })
  let current = capture(open, version)
  return {
    toggle(blockId, path) {
      const next = new Set(open)
      const member = key(blockId, path)
      if (next.has(member)) next.delete(member)
      else next.add(member)
      open = next
      version += 1
      current = capture(open, version)
    },
    snapshot: () => current,
  }
}
