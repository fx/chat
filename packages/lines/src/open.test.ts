// @vitest-environment node
import { describe, expect, it } from 'vitest'
import { ROW_PATH } from './layout'
import { createOpenStore } from './open'

describe('createOpenStore', () => {
  it('toggles members per block and path, bumping the version', () => {
    const store = createOpenStore()
    const empty = store.snapshot()
    expect(empty.version).toBe(0)
    expect(empty.isOpen('t', ROW_PATH)).toBe(false)
    store.toggle('t', ROW_PATH)
    store.toggle('t', '$.a')
    const open = store.snapshot()
    expect(open.version).toBe(2)
    expect(open.isOpen('t', ROW_PATH)).toBe(true)
    expect(open.isOpen('t', '$.a')).toBe(true)
    expect(open.isOpen('u', ROW_PATH)).toBe(false)
    store.toggle('t', ROW_PATH)
    const closed = store.snapshot()
    expect(closed.version).toBe(3)
    expect(closed.isOpen('t', ROW_PATH)).toBe(false)
    expect(closed.isOpen('t', '$.a')).toBe(true)
  })

  it('hands out snapshots that never change', () => {
    const store = createOpenStore()
    const before = store.snapshot()
    expect(store.snapshot()).toBe(before)
    store.toggle('t', ROW_PATH)
    expect(before.version).toBe(0)
    expect(before.isOpen('t', ROW_PATH)).toBe(false)
    expect(store.snapshot()).not.toBe(before)
  })

  it('keeps stores apart', () => {
    const a = createOpenStore()
    const b = createOpenStore()
    a.toggle('t', ROW_PATH)
    expect(b.snapshot().isOpen('t', ROW_PATH)).toBe(false)
  })
})
