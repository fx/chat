import type { RenderableMessage } from '@fx-/chat-core'
import {
  type Measure,
  type MessageFrame,
  asciiGlyphs,
  defaultMeasure,
  emojiGlyphs,
  scrollBy,
  scrollHome,
  span,
  threadedFrame,
} from '@fx-/chat-lines'
import { afterEach, describe, expect, it, vi } from 'vitest'
import type { RowNode } from './nodes'
import { type RenderOptions, createChatRenderer } from './renderer'
import { HEX, LIVE_ID, colours, fixtures, rowText, toolAnswer } from './test-helpers'
import { type ChatTheme, darkTheme } from './theme'

const base: RenderOptions = { width: 60, height: 200, now: 10_000 }

const clickable = (rows: readonly RowNode[]) => rows.filter((row) => row.click !== undefined)
const findRow = (rows: readonly RowNode[], text: string) => {
  const index = rows.findIndex((row) => rowText(row).includes(text))
  if (index < 0) throw new Error(`no row with ${JSON.stringify(text)}`)
  return { index, row: rows[index] as RowNode }
}
const findNode = (rows: readonly RowNode[], text: string) => {
  const node = rows.flatMap((row) => row.children).find((child) => child.text.includes(text))
  if (!node) throw new Error(`no node with ${JSON.stringify(text)}`)
  return node
}

/** A measure that records what layout measured with it (stable for the test's lifetime). */
function countingMeasure() {
  const seen: string[] = []
  const measure: Measure = (text) => {
    seen.push(text)
    return defaultMeasure(text)
  }
  return { measure, seen }
}

/** A single finished tool call, so its row sits outside any group. */
const singleTool: RenderableMessage[] = [
  { id: 'u', role: 'user', createdAt: 1_000, blocks: [{ type: 'text', id: 'q', text: 'Read it' }] },
  {
    id: 'a',
    role: 'assistant',
    createdAt: 2_000,
    blocks: [
      {
        type: 'tool_call',
        id: 'tool',
        name: 'read',
        arguments: { path: 'notes.txt' },
        status: 'success',
        durationMs: 10,
        result: 'out one\nout two',
      },
      { type: 'text', id: 'x', text: 'Done.' },
    ],
  },
]

afterEach(() => {
  vi.useRealTimers()
})

describe('createChatRenderer: options and window', () => {
  it('follows the bottom by default and returns at most height rows', () => {
    const renderer = createChatRenderer()
    const all = renderer.render(fixtures.markdown as RenderableMessage[], base)
    const view = renderer.render(fixtures.markdown as RenderableMessage[], { ...base, height: 5 })
    expect(view.rows).toHaveLength(5)
    expect(view.geometry).toEqual({
      total: all.geometry.total,
      first: all.geometry.total - 5,
      rows: 5,
      below: 0,
    })
    expect(view.rows).toEqual(all.rows.slice(-5))
  })

  it('does not pad a short transcript to the height', () => {
    const view = createChatRenderer().render(singleTool, base)
    expect(view.rows).toHaveLength(view.geometry.total)
    expect(view.geometry).toMatchObject({ first: 0, rows: 200, below: 0 })
  })

  it('returns no rows for a height of 0 or less', () => {
    const renderer = createChatRenderer()
    expect(renderer.render(singleTool, { ...base, height: 0 }).rows).toEqual([])
    expect(renderer.render(singleTool, { ...base, height: -3 }).geometry.rows).toBe(0)
  })

  it('lays out a width below 1 at 1', () => {
    const renderer = createChatRenderer()
    const one = renderer.render(singleTool, { ...base, width: 1 }).rows
    expect(renderer.render(singleTool, { ...base, width: 0 }).rows).toEqual(one)
    expect(renderer.render(singleTool, { ...base, width: -4 }).rows).toEqual(one)
  })

  it('places the window by the scroll state, which the re-exported helpers move', () => {
    const renderer = createChatRenderer()
    const options = { ...base, height: 4 }
    const home = renderer.render(fixtures.markdown as RenderableMessage[], {
      ...options,
      scroll: scrollHome,
    })
    expect(home.geometry.first).toBe(0)
    expect(home.geometry.below).toBe(home.geometry.total - 4)
    const down = renderer.render(fixtures.markdown as RenderableMessage[], {
      ...options,
      scroll: scrollBy(scrollHome, 3, home.geometry),
    })
    expect(down.geometry.first).toBe(3)
  })

  it('defaults to collapsed, darkTheme, plainGlyphs and compactFrame', () => {
    const renderer = createChatRenderer()
    const plain = renderer.render(toolAnswer, base)
    expect(
      renderer.render(toolAnswer, { ...base, detail: 'collapsed', theme: darkTheme }).rows,
    ).toEqual(plain.rows)
    expect(renderer.render(toolAnswer, { ...base, detail: 'details' }).rows).not.toEqual(plain.rows)
    expect(renderer.render(toolAnswer, { ...base, glyphs: asciiGlyphs }).rows).not.toEqual(
      plain.rows,
    )
    expect(renderer.render(toolAnswer, { ...base, frame: threadedFrame }).rows).not.toEqual(
      plain.rows,
    )
    expect(rowText(plain.rows[0] as RowNode)).toBe('› List the files')
  })

  it('replaces only the theme roles a partial theme names', () => {
    const view = createChatRenderer().render(toolAnswer, {
      ...base,
      theme: { content: { fg: '#010203' } },
    })
    expect(findNode(view.rows, 'There are').fg).toBe('#010203')
    expect(findNode(view.rows, 'List the files').fg).toBe(darkTheme.user.fg)
  })

  it('lays out with an injected measure', () => {
    const { measure, seen } = countingMeasure()
    createChatRenderer().render(singleTool, { ...base, measure })
    expect(seen.length).toBeGreaterThan(0)
  })

  it('reads the clock when no now is given, and starts no timer', () => {
    vi.useFakeTimers()
    vi.setSystemTime(10_000)
    const live = { ...base, streamingId: LIVE_ID }
    const implicit = createChatRenderer().render(fixtures.live as RenderableMessage[], {
      width: live.width,
      height: live.height,
      streamingId: LIVE_ID,
    })
    expect(implicit.rows).toEqual(
      createChatRenderer().render(fixtures.live as RenderableMessage[], live).rows,
    )
    expect(vi.getTimerCount()).toBe(0)
  })

  it('animates a live message only when rendered with a later now', () => {
    const renderer = createChatRenderer()
    const live = { ...base, streamingId: LIVE_ID }
    const first = renderer.render(fixtures.live as RenderableMessage[], live).rows
    expect(renderer.render(fixtures.live as RenderableMessage[], live).rows).toEqual(first)
    expect(
      renderer.render(fixtures.live as RenderableMessage[], { ...live, now: 11_000 }).rows,
    ).not.toEqual(first)
  })

  it('treats no message as live without a streamingId', () => {
    const view = createChatRenderer().render(fixtures.live as RenderableMessage[], base)
    expect(view.rows.map(rowText).join('\n')).not.toContain('⠋')
  })

  it('draws an image as its text fallback, with no click id', () => {
    const view = createChatRenderer().render(fixtures.markdown as RenderableMessage[], base)
    const { row } = findRow(view.rows, 'a cat')
    expect(rowText(row)).toContain('https://example.com/cat.png')
    expect(row.click).toBeUndefined()
  })
})

describe('createChatRenderer: layout cache', () => {
  const finished: RenderableMessage[] = [
    {
      id: 'u',
      role: 'user',
      createdAt: 1_000,
      blocks: [{ type: 'text', id: 'q', text: 'жжж жж' }],
    },
    {
      id: 'a',
      role: 'assistant',
      createdAt: 2_000,
      metrics: { durationMs: 500 },
      blocks: [
        {
          type: 'tool_call',
          id: 'tj',
          name: 'жtool',
          arguments: {},
          status: 'success',
          result: 'жout',
        },
        { type: 'text', id: 'x', text: 'ж answer ж' },
      ],
    },
  ]
  const live = (text: string): RenderableMessage => ({
    id: 'live',
    role: 'assistant',
    createdAt: 3_000,
    blocks: [
      {
        type: 'tool_call',
        id: 'lt',
        name: 'фtool',
        arguments: {},
        status: 'running',
        startedAt: 3_000,
      },
      { type: 'text', id: 'lx', text },
    ],
  })
  const setup = () => {
    const { measure, seen } = countingMeasure()
    const renderer = createChatRenderer()
    const options: RenderOptions = { ...base, measure, streamingId: 'live', now: 10_000 }
    const messages = [...finished, live('ффф')]
    renderer.render(messages, options)
    const measured = () => seen.splice(0).join('')
    measured()
    return { renderer, options, messages, measured }
  }

  it('lays nothing out again for an identical render with a fixed now', () => {
    const { renderer, options, messages, measured } = setup()
    renderer.render(messages, options)
    renderer.render(messages, { ...options })
    expect(measured()).toBe('')
  })

  it('lays out only the live message when it changed', () => {
    const { renderer, options, messages, measured } = setup()
    renderer.render([...messages.slice(0, -1), live('ффф фф')], options)
    const text = measured()
    expect(text).toContain('ф')
    expect(text).not.toContain('ж')
  })

  it('lays out only the live message when now moves to another second', () => {
    const { renderer, options, messages, measured } = setup()
    renderer.render(messages, { ...options, now: 10_900 })
    expect(measured()).toBe('')
    renderer.render(messages, { ...options, now: 11_000 })
    const text = measured()
    expect(text).toContain('ф')
    expect(text).not.toContain('ж')
  })

  it('lays every message out again after a click that returned true, and none after one that returned false', () => {
    const { renderer, options, messages, measured } = setup()
    expect(renderer.click('send')).toBe(false)
    renderer.render(messages, options)
    expect(measured()).toBe('')
    const id = clickable(renderer.render(messages, options).rows)[0]?.click as string
    expect(renderer.click(id)).toBe(true)
    renderer.render(messages, options)
    const text = measured()
    expect(text).toContain('ж')
    expect(text).toContain('ф')
  })
})

describe('createChatRenderer: scroll', () => {
  it('stays on the same lines while the live message grows below a pinned window (pinned while it streams)', () => {
    const lines = (n: number) => Array.from({ length: n }, (_, i) => `code line ${i}`).join('\n')
    const transcript = (n: number): RenderableMessage[] => [
      ...(fixtures.markdown as RenderableMessage[]),
      {
        id: 'l',
        role: 'assistant',
        createdAt: 9_000,
        blocks: [{ type: 'text', id: 'lt', text: `\`\`\`\n${lines(n)}` }],
      },
    ]
    const renderer = createChatRenderer()
    const options = { ...base, height: 8, streamingId: 'l' }
    const total = renderer.render(transcript(20), options).geometry.total
    const pinned = { follow: false as const, top: total - 8 - 10 }
    const before = renderer.render(transcript(20), { ...options, scroll: pinned })
    expect(before.geometry.below).toBe(10)
    const after = renderer.render(transcript(25), { ...options, scroll: pinned })
    expect(after.geometry.total).toBe(total + 5)
    expect(after.rows).toEqual(before.rows)
    expect(after.geometry.below).toBe(before.geometry.below + 5)
  })
})

describe('createChatRenderer: clicks', () => {
  it('opens a tool’s output (opening a tool’s output)', () => {
    const renderer = createChatRenderer()
    const collapsed = renderer.render(singleTool, base)
    const tool = findRow(collapsed.rows, 'read')
    expect(tool.row.click).toMatch(/^chat:/)
    expect(collapsed.rows.map(rowText).join('\n')).not.toContain('out one')
    expect(renderer.click(tool.row.click as string)).toBe(true)
    const open = renderer.render(singleTool, base)
    const output = open.rows.slice(tool.index + 1, tool.index + 3)
    expect(output.map(rowText)).toEqual(['    ┊ out one', '    ┊ out two'])
    for (const row of output) expect(row.click).toMatch(/^chat:/)
    expect(open.rows[tool.index]?.click).toBe(tool.row.click)
  })

  it('closes the output when a line of it is clicked at collapsed', () => {
    const renderer = createChatRenderer()
    renderer.click(findRow(renderer.render(singleTool, base).rows, 'read').row.click as string)
    const output = findRow(renderer.render(singleTool, base).rows, 'out two').row
    expect(renderer.click(output.click as string)).toBe(true)
    expect(renderer.render(singleTool, base).rows.map(rowText).join('\n')).not.toContain('out')
  })

  it('carries ids only where a click changes something (only clicks that change something carry ids)', () => {
    const renderer = createChatRenderer()
    const details = clickable(renderer.render(toolAnswer, { ...base, detail: 'details' }).rows)
    expect(details.map(rowText)).toEqual(['      ┊   ▸ {"id": 1, "tags": […]} · 2 keys'])
    expect(clickable(renderer.render(toolAnswer, { ...base, detail: 'full' }).rows)).toEqual([])
  })

  it('opens and closes a JSON member at details, keeping its id', () => {
    const renderer = createChatRenderer()
    const options = { ...base, detail: 'details' as const }
    const folded = renderer.render(toolAnswer, options)
    const member = clickable(folded.rows)[0] as RowNode
    expect(renderer.click(member.click as string)).toBe(true)
    const open = renderer.render(toolAnswer, options)
    expect(open.geometry.total).toBeGreaterThan(folded.geometry.total)
    expect(clickable(open.rows).map((row) => row.click)).toEqual([member.click])
    expect(rowText(clickable(open.rows)[0] as RowNode)).toContain('▾')
    expect(renderer.click(member.click as string)).toBe(true)
    expect(renderer.render(toolAnswer, options).rows).toEqual(folded.rows)
  })

  it('opens rows and JSON members at collapsed', () => {
    const renderer = createChatRenderer()
    const group = clickable(renderer.render(toolAnswer, base).rows)
    expect(group.map(rowText)).toEqual(['• ▸ ƒ list . · 0.0s'])
    expect(renderer.click(group[0]?.click as string)).toBe(true)
    const opened = renderer.render(toolAnswer, base)
    const rows = clickable(opened.rows).map(rowText)
    expect(rows).toEqual(['• ▾ ƒ list . · 0.0s', '    ▸ ✻ Thought for 0.9s', '    ✓ list . 0.0s'])
    renderer.click(findRow(opened.rows, '✓ list').row.click as string)
    const output = renderer.render(toolAnswer, base)
    const member = findRow(output.rows, '{"id": 1').row
    expect(member.click).toMatch(/^chat:/)
    expect(findRow(output.rows, '"a.ts"').row.click).not.toBe(member.click)
    expect(renderer.click(member.click as string)).toBe(true)
    expect(renderer.render(toolAnswer, base).rows.map(rowText).join('\n')).toContain('"tags": [')
  })

  it('keeps an opened member open across a change of detail level and back', () => {
    const renderer = createChatRenderer()
    const options = { ...base, detail: 'details' as const }
    renderer.click(clickable(renderer.render(toolAnswer, options).rows)[0]?.click as string)
    const open = renderer.render(toolAnswer, options).rows
    renderer.render(toolAnswer, { ...base, detail: 'full' })
    renderer.render(toolAnswer, base)
    expect(renderer.render(toolAnswer, options).rows).toEqual(open)
  })

  it('toggles state for an id from another detail level or a block that is gone', () => {
    const renderer = createChatRenderer()
    const member = clickable(renderer.render(toolAnswer, { ...base, detail: 'details' }).rows)[0]
      ?.click as string
    renderer.render(toolAnswer, { ...base, detail: 'full' })
    expect(renderer.click(member)).toBe(true)
    const opened = renderer.render(toolAnswer, { ...base, detail: 'details' }).rows
    expect(rowText(clickable(opened)[0] as RowNode)).toContain('▾')

    const tool = findRow(renderer.render(singleTool, base).rows, 'read').row.click as string
    expect(renderer.click(tool)).toBe(true)
    expect(renderer.render(toolAnswer, base).rows).toBeDefined()
    expect(renderer.click(tool)).toBe(true)
  })

  it('leaves foreign and malformed ids to the host (foreign ids are the host’s)', () => {
    const renderer = createChatRenderer()
    const before = renderer.render(toolAnswer, base)
    for (const id of [
      'send',
      'chat:',
      'chat:not json',
      'chat:["image","x"]',
      'x:chat:["row","t1"]',
    ]) {
      expect(renderer.click(id)).toBe(false)
    }
    expect(renderer.render(toolAnswer, base)).toEqual(before)
  })

  it('keeps open state per renderer', () => {
    const one = createChatRenderer()
    const two = createChatRenderer()
    one.click(findRow(one.render(singleTool, base).rows, 'read').row.click as string)
    expect(one.render(singleTool, base).rows.map(rowText).join('\n')).toContain('out one')
    expect(two.render(singleTool, base).rows.map(rowText).join('\n')).not.toContain('out one')
  })
})

describe('createChatRenderer: colours', () => {
  it('normalises theme and frame colours (a colour the host would reject never reaches it)', () => {
    const frame: MessageFrame = {
      id: 'host-gutter',
      innerWidth: (_message, width) => Math.max(1, width - 2),
      layout: ({ body }) =>
        body.map((line) => ({
          ...line,
          spans: [
            span('| ', { role: 'chrome', color: 'ansi256(42)', chrome: true }),
            ...line.spans,
          ],
        })),
    }
    const messages: RenderableMessage[] = [
      {
        id: 'a',
        role: 'assistant',
        blocks: [{ type: 'text', id: 'x', text: 'See [docs](https://example.com) and `snippet`.' }],
      },
    ]
    const view = createChatRenderer().render(messages, {
      ...base,
      frame,
      theme: { link: { fg: 'blue' }, code: { fg: '#fa0' } },
    })
    expect(findNode(view.rows, 'docs').fg).toBe('#0000ee')
    expect(findNode(view.rows, 'snippet').fg).toBe('#ffaa00')
    expect(view.rows[0]?.children[0]).toEqual({ type: 'text', text: '| ', fg: darkTheme.chrome.fg })
    for (const colour of colours(view.rows)) expect(colour).toMatch(HEX)
  })

  it('draws open tool output muted and the success glyph positive (dimmed tool output reads as muted)', () => {
    const renderer = createChatRenderer()
    renderer.click(findRow(renderer.render(singleTool, base).rows, 'read').row.click as string)
    const view = renderer.render(singleTool, base)
    expect(findNode(view.rows, 'out one').fg).toBe(darkTheme.muted.fg)
    expect(findNode(view.rows, 'out two').fg).toBe(darkTheme.muted.fg)
    expect(findNode(view.rows, '✓').fg).toBe(darkTheme.positive.fg)
  })

  it('accents the answer’s frame with the assistant role', () => {
    const view = createChatRenderer().render(singleTool, {
      ...base,
      theme: { assistant: { fg: '#0a0', bold: true } },
    })
    expect(findNode(view.rows, '•')).toMatchObject({ fg: '#00aa00', bold: true })
  })

  const odd = [
    'red',
    '#abc',
    'ansi256(42)',
    'rgb(1, 2, 3)',
    'garbage',
    '#ABCDEF',
    'whiteBright',
    '',
    '#abcd',
    'navy',
  ]
  const oddTheme = Object.fromEntries(
    Object.keys(darkTheme).map((role, i) => [
      role,
      { fg: odd[i % odd.length], bg: odd[(i + 3) % odd.length], bold: i % 2 === 0 },
    ]),
  ) as ChatTheme

  it.each([
    ['darkTheme', darkTheme],
    ['a theme of non-hex values', oddTheme],
  ])('emits only #rrggbb for every fixture at every detail level under %s', (_name, theme) => {
    for (const messages of Object.values(fixtures)) {
      for (const detail of ['collapsed', 'details', 'full'] as const) {
        for (const extra of [{}, { frame: threadedFrame, glyphs: emojiGlyphs }]) {
          const renderer = createChatRenderer()
          const options: RenderOptions = { ...base, ...extra, detail, theme, streamingId: LIVE_ID }
          let rows = renderer.render(messages, options).rows
          for (const row of clickable(rows)) renderer.click(row.click as string)
          rows = [...rows, ...renderer.render(messages, options).rows]
          expect(rows.length).toBeGreaterThan(0)
          for (const colour of colours(rows)) expect(colour).toMatch(HEX)
        }
      }
    }
  })
})
