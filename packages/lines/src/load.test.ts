// @vitest-environment node
/**
 * Loads the BUILT entry (`dist/index.js`, with the `@fx-/chat-core` build it
 * imports, resolved as an installed package would be) in a child Node process
 * whose realm has been locked down first: `Intl` and the timers deleted, every
 * standard built-in frozen through its prototypes, and the global object
 * frozen. Then it runs the chat-lines spec scenario there. Source modules under
 * the test runner prove nothing about the published output, so this runs on
 * what ships.
 */
import { spawnSync } from 'node:child_process'
import { mkdtempSync, rmSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { fileURLToPath, pathToFileURL } from 'node:url'
import { describe, expect, it } from 'vitest'

const ENTRY = pathToFileURL(fileURLToPath(new URL('../dist/index.js', import.meta.url))).href

const HOST = String.raw`
const [scenario] = process.argv.slice(2)
const write = process.stdout.write.bind(process.stdout)
const fail = (error) => {
  write(JSON.stringify({ error: String(error && error.stack || error) }))
  process.exitCode = 1
}

const BUILT_INS = [
  'Object', 'Function', 'Array', 'String', 'Number', 'Boolean', 'Symbol', 'BigInt', 'Math',
  'JSON', 'Reflect', 'Proxy', 'Promise', 'RegExp', 'Date', 'Map', 'Set', 'WeakMap', 'WeakSet',
  'WeakRef', 'FinalizationRegistry', 'Error', 'TypeError', 'RangeError', 'SyntaxError',
  'ReferenceError', 'EvalError', 'URIError', 'AggregateError', 'ArrayBuffer', 'SharedArrayBuffer',
  'DataView', 'Atomics', 'Int8Array', 'Uint8Array', 'Uint8ClampedArray', 'Int16Array',
  'Uint16Array', 'Int32Array', 'Uint32Array', 'Float32Array', 'Float64Array', 'BigInt64Array',
  'BigUint64Array', 'globalThis', 'parseInt', 'parseFloat', 'isNaN', 'isFinite', 'encodeURI',
  'encodeURIComponent', 'decodeURI', 'decodeURIComponent',
]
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

delete globalThis.Intl
for (const timer of ['setTimeout', 'setInterval', 'setImmediate', 'clearTimeout', 'clearInterval', 'clearImmediate']) {
  delete globalThis[timer]
}
// The realm's intrinsics, also reachable without a global name.
freeze(Object.getPrototypeOf(function* () {}))
freeze(Object.getPrototypeOf(async function () {}))
freeze(Object.getPrototypeOf(async function* () {}))
freeze(Object.getPrototypeOf([][Symbol.iterator]()))
freeze(Object.getPrototypeOf(''[Symbol.iterator]()))
freeze(Object.getPrototypeOf(new Map()[Symbol.iterator]()))
freeze(Object.getPrototypeOf(new Set()[Symbol.iterator]()))
freeze(Object.getPrototypeOf(/x/[Symbol.matchAll]('')))
for (const name of BUILT_INS) {
  if (name !== 'globalThis') freeze(globalThis[name])
}
Object.freeze(globalThis)
const before = Reflect.ownKeys(globalThis).map(String).sort().join()
const writable = () => {
  try {
    globalThis.__written = true
    return true
  } catch {
    return false
  }
}

try {
  const { result } = await import(scenario)
  write(
    JSON.stringify({
      ...result,
      intl: typeof Intl,
      timers: typeof setTimeout + typeof setInterval,
      frozen: !writable() && Object.isFrozen(Array.prototype) && Object.isFrozen(String.prototype),
      globalsUnchanged: before === Reflect.ownKeys(globalThis).map(String).sort().join(),
    }),
  )
} catch (error) {
  fail(error)
}
`

const SCENARIO = String.raw`
import {
  NOTHING_OPEN,
  compactFrame,
  defaultMeasure,
  layoutTranscript,
  lineText,
  plainGlyphs,
  terminalMarkdown,
  threadedFrame,
} from 'CHAT_LINES'

const theme = Object.fromEntries(
  ['content', 'muted', 'strong', 'marker', 'chrome', 'cursor', 'positive', 'caution', 'danger',
   'user', 'assistant', 'accent', 'code', 'link', 'selection'].map((role) => [role, {}]),
)
const messages = [
  { id: 'u', role: 'user', createdAt: 1000, blocks: [{ type: 'text', id: 'q', text: '日本語で説明して 👨\u200D👩\u200D👧' }] },
  {
    id: 'a',
    role: 'assistant',
    createdAt: 2000,
    metrics: { durationMs: 1200 },
    blocks: [
      {
        type: 'tool_call',
        id: 't',
        name: 'lookup',
        arguments: { query: '漢字' },
        result: JSON.stringify({ items: [{ name: '日本', flag: '🇯🇵', family: '👨\u200D👩\u200D👧\u200D👦' }], count: 1 }),
        status: 'success',
      },
      {
        type: 'text',
        id: 'x',
        text: [
          '# 見出し heading',
          '',
          'A paragraph with **bold**, \`code\`, 中文文本 and a family 👨\u200D👩\u200D👧 that wraps across lines.',
          '',
          '- 項目 one',
          '- [x] done ✔\uFE0F',
          '',
          '| 名前 | value |',
          '| --- | ---: |',
          '| 한국어 | 1\uFE0F\u20E3 |',
          '',
          '\`\`\`ts',
          'const greeting = "こんにちは世界"',
          '\`\`\`',
        ].join('\n'),
      },
    ],
  },
]
const results = []
for (const frame of [compactFrame, threadedFrame]) {
  for (const detail of ['collapsed', 'details', 'full']) {
    for (const width of [24, 40, 80]) {
      const { lines } = layoutTranscript(messages, {
        width,
        detail,
        placement: 'inline',
        liveTail: 3,
        isActive: () => false,
        now: 20000,
        opened: NOTHING_OPEN,
        markdown: terminalMarkdown,
        glyphs: plainGlyphs,
        theme,
        hints: {},
        liveFooter: true,
        frame,
        measure: defaultMeasure,
      })
      const widest = Math.max(...lines.map((line) => defaultMeasure(lineText(line))))
      results.push({ width, widest, lines: lines.length, text: lines.map(lineText).join('\n') })
    }
  }
}
export const result = {
  overflowing: results.filter((r) => r.widest > r.width).map((r) => r.width + ':' + r.widest),
  layouts: results.length,
  everyLayoutHasLines: results.every((r) => r.lines > 0),
  text: results.at(-1).text,
}
`

describe('built entry in a bare realm', () => {
  it('loads and lays out a transcript without Intl, timers or writable globals', () => {
    const dir = mkdtempSync(join(tmpdir(), 'chat-lines-load-'))
    try {
      writeFileSync(join(dir, 'host.mjs'), HOST)
      writeFileSync(join(dir, 'scenario.mjs'), SCENARIO.replace('CHAT_LINES', ENTRY))
      const run = spawnSync(
        process.execPath,
        [join(dir, 'host.mjs'), pathToFileURL(join(dir, 'scenario.mjs')).href],
        { encoding: 'utf8' },
      )
      expect(run.stderr).toBe('')
      const result = JSON.parse(run.stdout)
      expect(result.error).toBeUndefined()
      expect(run.status).toBe(0)
      expect(result).toMatchObject({
        intl: 'undefined',
        timers: 'undefinedundefined',
        frozen: true,
        globalsUnchanged: true,
        overflowing: [],
        layouts: 18,
        everyLayoutHasLines: true,
      })
      expect(result.text).toContain('見出し heading')
      expect(result.text).toContain('🇯🇵')
      expect(result.text).toContain('こんにちは世界')
    } finally {
      rmSync(dir, { recursive: true, force: true })
    }
  })
})
