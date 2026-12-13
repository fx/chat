// @vitest-environment node
import type { ChatMessage, ContentBlock } from '@fx-/chat-core'
import { span } from '@fx-/chat-lines'
import { Text, renderToString } from 'ink'
import { describe, expect, it } from 'vitest'
import { InkChatProvider } from '../registry'
import { useFakeClock } from '../test-helpers'
import { plainTheme } from '../theme'
import { Lines } from './Lines'
import { StatusLine } from './Status'
import { TranscriptViewport, scrollEnd, useOpenState, viewportKeyAction } from './Viewport'

// A frozen clock: live rows measure elapsed time against it, not the wall clock.
useFakeClock()

const tool = (extra: Partial<Extract<ContentBlock, { type: 'tool_call' }>> = {}): ContentBlock => ({
  type: 'tool_call',
  id: 't',
  name: 'run',
  arguments: {},
  status: 'success',
  ...extra,
})

describe('viewportKeyAction', () => {
  const g = { total: 50, first: 40, rows: 10, below: 0 }
  const k = (extra: Record<string, boolean>) => ({
    pageUp: false,
    pageDown: false,
    shift: false,
    upArrow: false,
    downArrow: false,
    home: false,
    end: false,
    ctrl: false,
    ...extra,
  })
  it('maps keys to scroll and detail actions', () => {
    expect(viewportKeyAction('', k({ pageUp: true }), {}, scrollEnd, g, 'collapsed')).toEqual({
      scroll: { follow: false, top: 32 },
    })
    expect(viewportKeyAction('', k({ pageDown: true }), {}, scrollEnd, g, 'collapsed')).toEqual({
      scroll: scrollEnd,
    })
    expect(
      viewportKeyAction('', k({ shift: true, upArrow: true }), {}, scrollEnd, g, 'collapsed'),
    ).toEqual({ scroll: { follow: false, top: 37 } })
    expect(
      viewportKeyAction('', k({ shift: true, downArrow: true }), {}, scrollEnd, g, 'collapsed'),
    ).toEqual({ scroll: scrollEnd })
    expect(
      viewportKeyAction('', k({ home: true }), { homeEnd: true }, scrollEnd, g, 'collapsed'),
    ).toEqual({ scroll: { follow: false, top: 0 } })
    expect(
      viewportKeyAction('', k({ end: true }), { homeEnd: true }, scrollEnd, g, 'collapsed'),
    ).toEqual({ scroll: scrollEnd })
    expect(viewportKeyAction('t', k({ ctrl: true }), {}, scrollEnd, g, 'details')).toEqual({
      detail: 'full',
    })
    expect(
      viewportKeyAction('t', k({ ctrl: true }), { detail: false }, scrollEnd, g, 'details'),
    ).toBeUndefined()
    expect(
      viewportKeyAction('', k({ pageUp: true }), { page: false }, scrollEnd, g, 'collapsed'),
    ).toBeUndefined()
    expect(
      viewportKeyAction(
        '',
        k({ shift: true, upArrow: true }),
        { lines: false },
        scrollEnd,
        g,
        'collapsed',
      ),
    ).toBeUndefined()
    expect(viewportKeyAction('', k({ home: true }), {}, scrollEnd, g, 'collapsed')).toBeUndefined()
    expect(viewportKeyAction('[<0;1;1M', k({}), {}, scrollEnd, g, 'collapsed')).toBeUndefined()
    expect(
      viewportKeyAction('', k({ pageUp: true }), false, scrollEnd, g, 'collapsed'),
    ).toBeUndefined()
  })
})

describe('component branches', () => {
  const str = (node: React.ReactElement, width = 40) =>
    renderToString(<InkChatProvider>{node}</InkChatProvider>, { columns: width })

  it('draws dim spans and status line variants', () => {
    expect(
      str(
        <Lines
          lines={[{ spans: [span('dim', { dim: true })], owner: { messageId: 'm' } }]}
          theme={plainTheme}
        />,
      ),
    ).toBe('dim')
    const live: ChatMessage = {
      id: 'l',
      role: 'assistant',
      blocks: [tool({ id: 'a' }), tool({ id: 'b' })],
    }
    expect(
      str(<StatusLine width={60} live={{ message: live, startedAt: Date.now() }} />, 60),
    ).toContain('waiting')
    expect(
      str(<StatusLine width={60} live={{ message: live, startedAt: Date.now() }} />, 60),
    ).toContain('2 tools')
    const pulseless = renderToString(
      <InkChatProvider components={{ glyphs: { pulse: [] } }}>
        <StatusLine width={40} live={{ message: { ...live, blocks: [] }, startedAt: Date.now() }} />
      </InkChatProvider>,
      { columns: 40 },
    )
    expect(pulseless).toContain('waiting')
  })

  it('passes block layouts and overrides through the viewport, and toggles open state', () => {
    const custom = { id: 'c', role: 'assistant', blocks: [{ type: 'card', id: 'k' }] } as never
    const out = str(
      <TranscriptViewport
        messages={[custom]}
        width={30}
        height={3}
        scroll={scrollEnd}
        onScroll={() => {}}
        blockLayouts={{ card: () => [{ spans: [span('custom card')] }] }}
        override={(_line, i, absolute) => (i === 0 ? <Text>{`row ${absolute}`}</Text> : undefined)}
      />,
      30,
    )
    expect(out).toContain('row 0')
    let api: ReturnType<typeof useOpenState> | undefined
    function Probe() {
      api = useOpenState()
      return null
    }
    renderToString(<Probe />)
    expect(api?.[0].isOpen('b', 'p')).toBe(false)
  })
})

describe('useOpenState', () => {
  it('toggles members open and closed, bumping the version', async () => {
    const { render } = await import('ink-testing-library')
    const { act, useEffect } = await import('react')
    const seen: Array<[number, boolean]> = []
    function Probe() {
      const [opened, toggle] = useOpenState()
      seen.push([opened.version, opened.isOpen('b', '$[0]')])
      useEffect(() => {
        if (opened.version === 0) toggle('b', '$[0]')
        else if (opened.version === 1) toggle('b', '$[0]')
      }, [opened.version, toggle])
      return null
    }
    const env = globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }
    env.IS_REACT_ACT_ENVIRONMENT = true
    await act(async () => {
      render(<Probe />)
    })
    env.IS_REACT_ACT_ENVIRONMENT = false
    expect(seen.at(-1)).toEqual([2, false])
    expect(seen).toContainEqual([1, true])
  })
})
