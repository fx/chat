// @vitest-environment node
import type { ChatMessage } from '@fx-/chat-core'
import {
  type LayoutContext,
  type Line,
  NOTHING_OPEN,
  layoutTranscript,
  span,
  terminalMarkdown,
  threadedFrame,
} from '@fx-/chat-lines'
import { Box, type DOMElement, Text } from 'ink'
import { cleanup, render } from 'ink-testing-library'
import { act, useRef, useState } from 'react'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { plainGlyphs, plainTheme } from '../theme'
import { defaultMeasure } from './measure'
import {
  MOUSE_OFF,
  MOUSE_ON,
  copyText,
  createReportReader,
  highlightLine,
  ordered,
  osc52,
  parseMouse,
  screenOrigin,
  useMouseReporting,
  useTerminalData,
} from './mouse'

const actEnv = globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }
beforeEach(() => {
  vi.useFakeTimers()
  actEnv.IS_REACT_ACT_ENVIRONMENT = true
})
afterEach(() => {
  cleanup()
  vi.useRealTimers()
  actEnv.IS_REACT_ACT_ENVIRONMENT = false
})

const line = (spans: Line['spans'], extra: Partial<Line> = {}): Line => ({
  spans,
  owner: { messageId: 'm' },
  ...extra,
})

describe('parseMouse', () => {
  it('parses presses, drags, releases, wheels and modifiers, zero-based', () => {
    expect(parseMouse('\u001b[<0;3;4M\u001b[<32;5;4M\u001b[<0;5;4m')).toEqual([
      { kind: 'press', button: 'left', x: 2, y: 3, ctrl: false, shift: false, meta: false },
      { kind: 'drag', button: 'left', x: 4, y: 3, ctrl: false, shift: false, meta: false },
      { kind: 'release', button: 'left', x: 4, y: 3, ctrl: false, shift: false, meta: false },
    ])
    expect(parseMouse('\u001b[<64;1;1M\u001b[<65;1;1M').map((e) => [e.kind, e.button])).toEqual([
      ['wheel-up', 'none'],
      ['wheel-down', 'none'],
    ])
    expect(parseMouse('\u001b[<30;1;1M')[0]).toMatchObject({
      button: 'right',
      ctrl: true,
      shift: true,
      meta: true,
    })
    expect(parseMouse('\u001b[<1;1;1M\u001b[<3;1;1m').map((e) => e.button)).toEqual([
      'middle',
      'none',
    ])
    expect(parseMouse('plain')).toEqual([])
  })

  it('drops horizontal wheel reports, with or without modifiers', () => {
    const events = parseMouse('\u001b[<66;1;1M\u001b[<67;1;1M\u001b[<82;1;1M\u001b[<68;1;1M')
    expect(events.map((e) => [e.kind, e.shift])).toEqual([['wheel-up', true]])
  })
})

describe('createReportReader', () => {
  const mouse = '\u001b[<0;10;5M'
  const reply = '\u001b[6;18;9t'

  it('joins a report split at every position, between other input', () => {
    for (const report of [mouse, reply]) {
      for (let at = 0; at <= report.length; at++) {
        const read = createReportReader()
        const got = [...read(`x${report.slice(0, at)}`), ...read(`${report.slice(at)}y`)]
        expect(got).toEqual([report])
      }
    }
  })

  it('joins a report split across three chunks, next to whole ones', () => {
    const read = createReportReader()
    expect(read(`${mouse}\u001b`)).toEqual([mouse])
    expect(read('[6;1')).toEqual([])
    expect(read(`8;9t${mouse}`)).toEqual([reply, mouse])
  })

  it('drops a pending tail that grows past its bound, and plain input', () => {
    const read = createReportReader()
    expect(read(`\u001b[${'1;'.repeat(40)}`)).toEqual([])
    expect(read('t')).toEqual([])
    expect(read('plain')).toEqual([])
    expect(read(mouse)).toEqual([mouse])
  })
})

describe('osc52 and ordering', () => {
  it('encodes the clipboard write and orders points', () => {
    expect(osc52('hé')).toBe('\u001b]52;c;aMOp\u0007')
    const a = { line: 2, col: 5 }
    const b = { line: 1, col: 9 }
    expect(ordered(a, b)).toEqual([b, a])
    expect(ordered(b, a)).toEqual([b, a])
    expect(ordered({ line: 1, col: 3 }, { line: 1, col: 1 })).toEqual([
      { line: 1, col: 1 },
      { line: 1, col: 3 },
    ])
  })
})

describe('copyText', () => {
  const lines = [
    line([span('│ ', { chrome: true }), span('one two', { role: 'content' })]),
    line([span('│ ', { chrome: true }), span('three  ')], { wrap: 'soft' }),
    line([span('──', { role: 'chrome' })], { frame: true }),
    line([span('│ ', { chrome: true }), span('ab')]),
    line([span('cd')], { wrap: 'hard' }),
    line([span('▸ ', { chrome: true, copyEach: ' ' }), span('x')]),
  ]

  it('copies content only, skipping decoration, joining soft and hard wraps', () => {
    expect(copyText(lines, { line: 0, col: 0 }, { line: 5, col: 99 }, defaultMeasure)).toBe(
      'one two three\nabcd\n  x',
    )
  })

  it('honours partial columns and either drag direction', () => {
    expect(copyText(lines, { line: 0, col: 6 }, { line: 0, col: 2 }, defaultMeasure)).toBe('one t')
    expect(copyText(lines, { line: 1, col: 99 }, { line: 0, col: 6 }, defaultMeasure)).toBe(
      'two three',
    )
    expect(copyText(lines, { line: 9, col: 0 }, { line: 9, col: 3 }, defaultMeasure)).toBe('')
  })
})

describe('wide graphemes at the selection ends', () => {
  // '你' and '🙂' take two cells each: 'a' 0, '你' 1-2, 'b' 3, '🙂' 4-5, 'c' 6.
  const wide = [line([span('a你b🙂c')]), line([span('你x')])]
  const sel = plainTheme.selection

  it('copies a wide grapheme whose second cell is the start, the end, or both', () => {
    expect(copyText(wide, { line: 0, col: 2 }, { line: 0, col: 3 }, defaultMeasure)).toBe('你b')
    expect(copyText(wide, { line: 0, col: 3 }, { line: 0, col: 5 }, defaultMeasure)).toBe('b🙂')
    expect(copyText(wide, { line: 0, col: 2 }, { line: 0, col: 5 }, defaultMeasure)).toBe('你b🙂')
    expect(copyText(wide, { line: 0, col: 5 }, { line: 0, col: 5 }, defaultMeasure)).toBe('🙂')
    expect(copyText(wide, { line: 0, col: 4 }, { line: 1, col: 1 }, defaultMeasure)).toBe('🙂c\n你')
    // Drag direction does not matter.
    expect(copyText(wide, { line: 0, col: 5 }, { line: 0, col: 2 }, defaultMeasure)).toBe('你b🙂')
  })

  it('highlights exactly what it copies', () => {
    const at = (start: number, end: number) =>
      highlightLine(wide[0] as Line, start, end, sel, defaultMeasure)
        .spans.filter((s) => s.style !== undefined)
        .map((s) => s.text)
        .join('')
    expect(at(2, 3)).toBe('你b')
    expect(at(3, 5)).toBe('b🙂')
    expect(at(2, 5)).toBe('你b🙂')
    expect(at(5, 5)).toBe('🙂')
    expect(at(7, 7)).toBe(' ')
  })

  it('selects a zero-width grapheme at the start column', () => {
    const zero = [line([span('a\u200bb')])]
    const measure = (g: string) => (g === '\u200b' ? 0 : defaultMeasure(g))
    expect(copyText(zero, { line: 0, col: 1 }, { line: 0, col: 1 }, measure)).toBe('\u200bb')
  })
})

describe('highlightLine', () => {
  const sel = plainTheme.selection
  it('highlights content cells in range, never chrome', () => {
    const out = highlightLine(
      line([span('│ ', { chrome: true }), span('abcd', { role: 'content' })]),
      0,
      3,
      sel,
      defaultMeasure,
    )
    expect(out.spans).toEqual([
      { text: '│ ', chrome: true },
      { text: 'ab', role: 'content', style: sel },
      { text: 'cd', role: 'content' },
    ])
  })

  it('highlights one cell past the end, and leaves decoration alone', () => {
    const plain = line([span('ab')])
    expect(highlightLine(plain, 1, Number.POSITIVE_INFINITY, sel, defaultMeasure).spans).toEqual([
      { text: 'a' },
      { text: 'b', style: sel },
      { text: ' ', style: sel },
    ])
    expect(highlightLine(plain, 5, 9, sel, defaultMeasure).spans).toEqual([{ text: 'ab' }])
    const frame = line([span('──')], { frame: true })
    expect(highlightLine(frame, 0, 9, sel, defaultMeasure)).toBe(frame)
  })
})

describe('screenOrigin', () => {
  it('sums layout offsets up the tree', async () => {
    let found = { x: -1, y: -1 }
    function Probe() {
      const ref = useRef<DOMElement>(null)
      const [, set] = useState(0)
      return (
        <Box flexDirection="column" paddingTop={2}>
          <Text>head</Text>
          <Box paddingLeft={3} marginLeft={1}>
            <Box
              ref={(node) => {
                ref.current = node
                if (node && found.x === -1) {
                  queueMicrotask(() => {
                    found = screenOrigin(ref.current)
                    set(1)
                  })
                }
              }}
            >
              <Text>x</Text>
            </Box>
          </Box>
        </Box>
      )
    }
    await act(async () => {
      render(<Probe />)
      await vi.advanceTimersByTimeAsync(10)
    })
    expect(found).toEqual({ x: 4, y: 3 })
    expect(screenOrigin(null)).toEqual({ x: 0, y: 0 })
    // Nodes without a layout node add nothing.
    expect(screenOrigin({ parentNode: undefined } as unknown as DOMElement)).toEqual({ x: 0, y: 0 })
  })
})

describe('terminal hooks', () => {
  it('taps raw input while active and toggles mouse reporting with its lifecycle', async () => {
    const seen: string[] = []
    const write = vi.fn()
    function Probe({ active }: { active: boolean }) {
      useTerminalData((data) => seen.push(data), active)
      useMouseReporting(active, write)
      return <Text>x</Text>
    }
    const once = vi.spyOn(process, 'once')
    let view = render(<Probe active={false} />)
    view.stdin.write('a')
    expect(seen).toEqual([])
    expect(write).not.toHaveBeenCalled()
    await act(async () => {
      view.rerender(<Probe active />)
    })
    view.stdin.write('\u001b[<0;1;1M')
    expect(seen).toEqual(['\u001b[<0;1;1M'])
    expect(write).toHaveBeenLastCalledWith(MOUSE_ON)
    const onExit = once.mock.calls.find(([event]) => event === 'exit')?.[1] as () => void
    onExit()
    expect(write).toHaveBeenLastCalledWith(MOUSE_OFF)
    once.mockRestore()
    await act(async () => {
      view.rerender(<Probe active={false} />)
    })
    expect(write).toHaveBeenCalledTimes(3)
    view.stdin.write('b')
    expect(seen).toHaveLength(1)
    await act(async () => {
      view.rerender(<Probe active />)
    })
    view.unmount()
    expect(write).toHaveBeenLastCalledWith(MOUSE_OFF)
    view = render(<Probe active={false} />)
    view.unmount()
  })
})

const copyCtx: LayoutContext = {
  width: 60,
  detail: 'collapsed',
  placement: 'inline',
  liveTail: 3,
  isActive: () => false,
  now: 20_000,
  opened: NOTHING_OPEN,
  markdown: terminalMarkdown,
  glyphs: plainGlyphs,
  theme: plainTheme,
  hints: {},
  liveFooter: true,
  frame: threadedFrame,
  measure: defaultMeasure,
}

describe('copy scenario', () => {
  it('copies a threaded answer with code and a table without decoration', () => {
    const source =
      'Intro text.\n\n```py\ndef f():\n    return 1\n```\n\n| a | b |\n|---|---|\n| 1 | 2 |'
    const message: ChatMessage = {
      id: 'm',
      role: 'assistant',
      blocks: [{ type: 'text', id: 't', text: source }],
      metrics: { durationMs: 1200 },
    }
    const { lines } = layoutTranscript([message], copyCtx)
    const copied = copyText(
      lines,
      { line: 0, col: 0 },
      { line: lines.length - 1, col: 99 },
      defaultMeasure,
    )
    expect(copied).toBe('Intro text.\n\ndef f():\n    return 1\n\na\tb\n1\t2')
    expect(copied).not.toMatch(/[│─┼╰]/)
  })
})
