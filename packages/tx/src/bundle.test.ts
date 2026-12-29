// @vitest-environment node
/**
 * Tests on what ships: `dist/chat-tx.js` and `dist/chat-tx.d.ts`, built before
 * the tests run. The module is evaluated alone in real QuickJS engines (the
 * QuickJS-ng build the tx 3 host's engine family uses, and QuickJS), with
 * `Intl` deleted and every reachable object frozen first; the declaration file
 * is type-checked as a plugin vendoring it would use it, by relative import,
 * with every `node_modules` path refused.
 */
import { mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { dirname, join } from 'node:path'
import { fileURLToPath } from 'node:url'
import quickjsNg from '@jitl/quickjs-ng-wasmfile-release-sync'
import {
  type QuickJSContext,
  type QuickJSHandle,
  newQuickJSWASMModuleFromVariant,
  RELEASE_SYNC as quickjs,
} from 'quickjs-emscripten'
import ts from 'typescript'
import { describe, expect, it } from 'vitest'

const dist = (file: string) => fileURLToPath(new URL(`../dist/${file}`, import.meta.url))
const MODULE = readFileSync(dist('chat-tx.js'), 'utf8')
const DECLARATIONS = readFileSync(dist('chat-tx.d.ts'), 'utf8')

const LOCK_DOWN = String.raw`
(() => {
  delete globalThis.Intl
  const seen = new Set()
  const freeze = (value) => {
    if ((typeof value !== 'object' && typeof value !== 'function') || value === null) return
    if (seen.has(value)) return
    seen.add(value)
    Object.freeze(value)
    for (const key of Reflect.ownKeys(value)) {
      const descriptor = Object.getOwnPropertyDescriptor(value, key)
      if ('value' in descriptor) freeze(descriptor.value)
      else {
        freeze(descriptor.get)
        freeze(descriptor.set)
      }
    }
    freeze(Object.getPrototypeOf(value))
  }
  freeze(Object.getPrototypeOf(function* () {}))
  freeze(Object.getPrototypeOf(async function () {}))
  freeze(Object.getPrototypeOf(async function* () {}))
  freeze(Object.getPrototypeOf([][Symbol.iterator]()))
  freeze(Object.getPrototypeOf(''[Symbol.iterator]()))
  freeze(Object.getPrototypeOf(new Map()[Symbol.iterator]()))
  freeze(Object.getPrototypeOf(new Set()[Symbol.iterator]()))
  freeze(Object.getPrototypeOf(/x/[Symbol.matchAll]('')))
  freeze(globalThis)
})()
`

const GLOBALS = 'Reflect.ownKeys(globalThis).map(String).sort().join()'

const SCENARIO = String.raw`
import { createChatRenderer } from './chat-tx.js'

const messages = [
  { id: 'u', role: 'user', createdAt: 1000, blocks: [{ type: 'text', id: 'q', text: '日本語で説明して 👨‍👩‍👧 🇯🇵' }] },
  {
    id: 'a',
    role: 'assistant',
    createdAt: 2000,
    metrics: { durationMs: 1200 },
    blocks: [
      { type: 'reasoning', id: 'r', text: 'Considering the request.', durationMs: 300 },
      {
        type: 'tool_call',
        id: 't',
        name: 'list',
        arguments: { path: '.' },
        status: 'success',
        durationMs: 40,
        result: JSON.stringify({ files: ['a.ts', 'b.ts'], nested: [{ id: 1, tags: ['x'] }] }),
      },
      {
        type: 'text',
        id: 'x',
        text: '# 説明\n\nSome **bold**, \x60code\x60 and a [link](https://example.com) 🚀.\n\n- one\n- 二\n\n\x60\x60\x60ts\nconst x = 1\n\x60\x60\x60\n\n| a | b |\n|---|---|\n| 中 | 👍🏽 |',
      },
    ],
  },
  { id: 'l', role: 'assistant', createdAt: 3000, blocks: [{ type: 'text', id: 'lx', text: 'Streaming 中…' }] },
]

const renderer = createChatRenderer()
const collapsed = renderer.render(messages, { width: 40, height: 80, now: 5000, streamingId: 'l' })
const ids = collapsed.rows.filter((row) => row.click).map((row) => row.click)
const clicked = ids.map((id) => renderer.click(id))
const details = renderer.render(messages, { width: 40, height: 80, detail: 'details', streamingId: 'l' })
const full = renderer.render(messages, { width: 40, height: 80, detail: 'full', now: 6000 })

export const result = JSON.stringify({
  intl: typeof Intl,
  timers: typeof setTimeout + typeof setInterval,
  collapsed,
  details: details.rows.length,
  full: full.rows,
  ids,
  clicked,
  foreign: renderer.click('send'),
})
`

/**
 * Evaluates code, throwing a plain error for an exception: the engine's own
 * error carries the whole context, which a test reporter cannot serialise.
 */
function evaluate(vm: QuickJSContext, code: string, name: string, module = false): QuickJSHandle {
  const result = vm.evalCode(code, name, module ? { type: 'module' } : undefined)
  if (result.error) {
    const error = JSON.stringify(vm.dump(result.error))
    result.error.dispose()
    throw new Error(`${name} threw in QuickJS: ${error}`)
  }
  return result.value
}

interface Outcome {
  intl: string
  timers: string
  collapsed: { rows: Array<{ children: Array<{ text: string; fg?: string; bg?: string }> }> }
  details: number
  full: Array<{ children: Array<{ text: string; fg?: string; bg?: string }> }>
  ids: string[]
  clicked: boolean[]
  foreign: boolean
}

describe('dist/chat-tx.js', () => {
  it('has no import, re-export or dynamic import', () => {
    expect(MODULE).not.toMatch(/^\s*import[\s{*'"]/m)
    expect(MODULE).not.toMatch(/\bexport\s*(\*|\{[^}]*\})\s*from\s*['"]/)
    expect(MODULE).not.toMatch(/\bimport\s*\(/)
  })

  it.each([
    ['QuickJS-ng', quickjsNg],
    ['QuickJS', quickjs],
  ])('runs in a bare %s isolate (runs in a bare isolate)', async (_engine, variant) => {
    const engine = await newQuickJSWASMModuleFromVariant(variant)
    const runtime = engine.newRuntime()
    const requested: string[] = []
    runtime.setModuleLoader((name) => {
      requested.push(name)
      if (name.endsWith('chat-tx.js')) return MODULE
      throw new Error(`no module ${name}`)
    })
    const vm = runtime.newContext()
    try {
      evaluate(vm, LOCK_DOWN, 'lock-down.js').dispose()
      const keys = () => {
        const handle = evaluate(vm, GLOBALS, 'globals.js')
        const value = vm.getString(handle)
        handle.dispose()
        return value
      }
      const before = keys()
      const frozen = evaluate(
        vm,
        'Object.isFrozen(globalThis) && Object.isFrozen(Array.prototype)',
        'frozen.js',
      )
      expect(vm.dump(frozen)).toBe(true)
      frozen.dispose()

      const namespace = evaluate(vm, SCENARIO, 'scenario.js', true)
      const handle = vm.getProp(namespace, 'result')
      const outcome = JSON.parse(vm.getString(handle)) as Outcome
      handle.dispose()
      namespace.dispose()

      expect(requested).toHaveLength(1)
      expect(runtime.hasPendingJob()).toBe(false)
      expect(keys()).toBe(before)
      expect(outcome.intl).toBe('undefined')
      expect(outcome.timers).toBe('undefinedundefined')
      expect(outcome.collapsed.rows.length).toBeGreaterThan(0)
      expect(outcome.ids.length).toBeGreaterThan(0)
      expect(outcome.clicked.every(Boolean)).toBe(true)
      expect(outcome.foreign).toBe(false)
      expect(outcome.details).toBeGreaterThan(outcome.collapsed.rows.length)
      const text = outcome.full.map((row) => row.children.map((node) => node.text).join(''))
      expect(text.join('\n')).toContain('日本語で説明して')
      expect(text.join('\n')).toContain('"tags": [')
      for (const row of [...outcome.collapsed.rows, ...outcome.full]) {
        for (const node of row.children) {
          for (const colour of [node.fg, node.bg]) {
            if (colour !== undefined) expect(colour).toMatch(/^#[0-9A-Fa-f]{6}$/)
          }
        }
      }
    } finally {
      vm.dispose()
      runtime.dispose()
    }
  })
})

/**
 * A live message replaced on every token: finished tool calls are kept, the text is a new block
 * (of a text seen before, since markdown layouts are cached by text), and so are two
 * custom blocks that refer to themselves, one through a Map.
 */
const STREAM = String.raw`
import { createChatRenderer } from './chat-tx.js'

const renderer = createChatRenderer()
const tools = Array.from({ length: 5 }, (_, i) => ({
  type: 'tool_call', id: 't' + i, name: 'read', arguments: { path: 'f' + i }, status: 'success',
}))
globalThis.stream = (tokens) => {
  for (let i = 0; i < tokens; i++) {
    const text = { type: 'text', id: 'x', text: i % 2 ? 'odd\x07' : 'even' }
    const note = { type: 'note', id: 'n', label: 'note\x07' }
    note.self = note
    const keyed = { type: 'note', id: 'k', label: 'keyed\x07' }
    keyed.index = new Map([['self', keyed]])
    const blocks = [...tools, text, note, keyed]
    const message = { id: 'a', role: 'assistant', createdAt: 1000, blocks }
    renderer.render([message], { width: 40, height: 10, now: 2000, streamingId: 'a' })
  }
  // Enough allocation to make the engine collect the cycles rendering left, so
  // what stays counted is what cannot be freed.
  Array.from({ length: 50000 }, () => ({}))
}
`

describe('memory of a streaming host', () => {
  // QuickJS counts references: a WeakMap entry that reaches its own key is never freed.
  it('frees the blocks of replaced messages in QuickJS', async () => {
    const engine = await newQuickJSWASMModuleFromVariant(quickjs)
    const objectsAfter = (tokens: number): number => {
      const runtime = engine.newRuntime()
      runtime.setModuleLoader(() => MODULE)
      const vm = runtime.newContext()
      try {
        evaluate(vm, STREAM, 'stream.js', true).dispose()
        evaluate(vm, `stream(${tokens})`, 'tokens.js').dispose()
        const usage = runtime.computeMemoryUsage()
        const { obj_count } = vm.dump(usage) as { obj_count: number }
        usage.dispose()
        return obj_count
      } finally {
        vm.dispose()
        runtime.dispose()
      }
    }
    expect(objectsAfter(500) - objectsAfter(100)).toBeLessThan(50)
  })
})

const CONSUMER = String.raw`
import {
  type ChatRenderer,
  type ChatTheme,
  type DetailLevel,
  type Geometry,
  type Glyphs,
  type Measure,
  type MessageFrame,
  type PartialTheme,
  type RenderOptions,
  type RenderResult,
  type RenderableMessage,
  type RowNode,
  type Scroll,
  type TextNode,
  type ToolCallBlock,
  asciiGlyphs,
  compactFrame,
  createChatRenderer,
  darkTheme,
  emojiGlyphs,
  firstLine,
  pageBy,
  plainGlyphs,
  scrollBy,
  scrollEnd,
  scrollHome,
  threadedFrame,
} from './vendor/chat-tx.js'

const tool: ToolCallBlock = {
  type: 'tool_call',
  id: 'c',
  name: 'read',
  arguments: {},
  status: 'success',
  result: '{}',
}
const messages: RenderableMessage[] = [
  { id: 'u', role: 'user', blocks: [{ type: 'text', id: 't', text: 'hi' }] },
  { id: 'a', role: 'assistant', blocks: [tool, { type: 'custom', id: 'k', label: 'x' }] },
]
const theme: PartialTheme = { link: { fg: '#0000ee', bold: true }, code: undefined }
const full: ChatTheme = darkTheme
const frame: MessageFrame = threadedFrame
const glyphs: Glyphs = emojiGlyphs
const measure: Measure = (text) => text.length
const detail: DetailLevel = 'details'
const renderer: ChatRenderer = createChatRenderer()
const options: RenderOptions = {
  width: 80,
  height: 24,
  scroll: scrollEnd,
  streamingId: 'a',
  now: 0,
  detail,
  theme,
  glyphs,
  frame,
  measure,
}
const result: RenderResult = renderer.render(messages, options)
const geometry: Geometry = result.geometry
const rows: RowNode[] = result.rows
const texts: TextNode[] = rows.flatMap((row) => row.children)
const fg: string | undefined = texts[0]?.fg
const handled: boolean = renderer.click(rows[0]?.click ?? 'send')
const next: Scroll = pageBy(scrollBy(scrollHome, 1, geometry), -1, geometry)
const top: number = firstLine(next, geometry.total, geometry.rows)
const others = [asciiGlyphs, plainGlyphs, compactFrame, darkTheme.content.fg]

// @ts-expect-error width is required
renderer.render(messages, { height: 1 })
// @ts-expect-error not a detail level
renderer.render(messages, { width: 1, height: 1, detail: 'everything' })
// @ts-expect-error a row is not a string
const wrong: string = rows[0]

export { fg, full, handled, others, top, wrong }
`

describe('dist/chat-tx.d.ts', () => {
  it('imports and references nothing', () => {
    expect(DECLARATIONS).not.toMatch(/^\s*import[\s{*'"]/m)
    expect(DECLARATIONS).not.toMatch(/\bfrom\s*['"]/)
    expect(DECLARATIONS).not.toMatch(/\/\/\/\s*<reference/)
    expect(DECLARATIONS).not.toMatch(/\bimport\s*\(/)
  })

  it('type-checks a consumer that imports it by relative path, with no node_modules in reach', () => {
    const dir = mkdtempSync(join(tmpdir(), 'chat-tx-consumer-'))
    try {
      const vendor = join(dir, 'vendor')
      const consumer = join(dir, 'consumer.ts')
      ts.sys.createDirectory(vendor)
      writeFileSync(join(vendor, 'chat-tx.js'), MODULE)
      writeFileSync(join(vendor, 'chat-tx.d.ts'), DECLARATIONS)
      writeFileSync(consumer, CONSUMER)
      const options: ts.CompilerOptions = {
        strict: true,
        exactOptionalPropertyTypes: true,
        noUncheckedIndexedAccess: true,
        noEmit: true,
        skipLibCheck: false,
        target: ts.ScriptTarget.ES2022,
        module: ts.ModuleKind.ESNext,
        moduleResolution: ts.ModuleResolutionKind.Bundler,
        lib: ['lib.es2022.d.ts'],
        types: [],
        typeRoots: [],
      }
      const host = ts.createCompilerHost(options)
      const libraries = dirname(ts.getDefaultLibFilePath(options))
      const outside = (path: string) =>
        !path.startsWith(libraries) && path.split(/[\\/]/).includes('node_modules')
      const fileExists = host.fileExists.bind(host)
      const directoryExists = host.directoryExists?.bind(host)
      host.fileExists = (path) => !outside(path) && fileExists(path)
      host.directoryExists = (path) => !outside(path) && (directoryExists?.(path) ?? true)
      const program = ts.createProgram([consumer], options, host)
      const diagnostics = ts
        .getPreEmitDiagnostics(program)
        .map((d) => ts.flattenDiagnosticMessageText(d.messageText, '\n'))
      expect(diagnostics).toEqual([])
      const ours = program
        .getSourceFiles()
        .map((file) => file.fileName)
        .filter(
          (name) =>
            !program.isSourceFileDefaultLibrary(program.getSourceFile(name) as ts.SourceFile),
        )
      expect(ours.sort()).toEqual([consumer, join(vendor, 'chat-tx.d.ts')].sort())
    } finally {
      rmSync(dir, { recursive: true, force: true })
    }
  })
})
