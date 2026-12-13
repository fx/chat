/**
 * Pins `@fx-/chat-ink`'s runtime export names across the `@fx-/chat-lines`
 * extraction (change 0050): every entry keeps exactly the names it exported
 * before the line layer moved, so no host import breaks. The snapshot was
 * recorded from the pre-extraction build; change it deliberately when adding
 * or removing an export.
 */
import * as lines from '@fx-/chat-lines'
import { describe, expect, it } from 'vitest'
import * as builtRoot from '../dist/index.js'
import * as builtKittyJpeg from '../dist/kitty-jpeg.js'
import * as builtKitty from '../dist/kitty.js'
import snapshot from './exports.snapshot.json'
import * as root from './index'
import * as kitty from './kitty'
import * as kittyJpeg from './kitty-jpeg'

const names = (module: object) => Object.keys(module).sort()

describe('public export surface', () => {
  it('keeps the root entry names', () => {
    expect(names(root)).toEqual(snapshot.root)
    expect(names(builtRoot)).toEqual(snapshot.root)
  })

  it('keeps the kitty entry names', () => {
    expect(names(kitty)).toEqual(snapshot.kitty)
    expect(names(builtKitty)).toEqual(snapshot.kitty)
  })

  it('keeps the kitty-jpeg entry names', () => {
    expect(names(kittyJpeg)).toEqual(snapshot.kittyJpeg)
    expect(names(builtKittyJpeg)).toEqual(snapshot.kittyJpeg)
  })

  it('re-exports the line layer from @fx-/chat-lines, wrapping only the measuring defaults', () => {
    const wrapped = [
      'cachedMeasure',
      'defaultMeasure',
      'hardSplit',
      'truncate',
      'wrapLines',
      'wrapText',
    ]
    const shared = Object.keys(lines).filter((name) => name in root)
    const rootExports = root as Record<string, unknown>
    const linesExports = lines as Record<string, unknown>
    expect(shared.filter((name) => wrapped.includes(name)).sort()).toEqual([...wrapped].sort())
    for (const name of shared) {
      if (wrapped.includes(name)) expect(rootExports[name], name).not.toBe(linesExports[name])
      else expect(rootExports[name], name).toBe(linesExports[name])
    }
    expect(shared.length).toBe(Object.keys(lines).length - 4)
  })
})
