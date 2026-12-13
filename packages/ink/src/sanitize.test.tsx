// @vitest-environment node
import type { ChatMessage } from '@fx-/chat-core'
import { renderToString } from 'ink'
import type { ReactElement } from 'react'
import { describe, expect, it } from 'vitest'
import { Composer } from './Composer'
import { MessageView } from './MessageView'
import { Row } from './Row'
import { Lines } from './lines/Lines'
import { EmptyState, PendingRows, StatusLine } from './lines/Status'
import { InkChatProvider, PlainMarkdown, Styled } from './registry'
import { React } from './runtime'
import { renderInk, tick, useFakeClock } from './test-helpers'

useFakeClock()
import { Text } from './text'
import { plainTheme } from './theme'

const ESC = '\u001b'
const OSC52 = `${ESC}]52;c;cHduZWQ=\u0007`
const OSC8 = `${ESC}]8;;https://evil.example${ESC}\\link${ESC}]8;;${ESC}\\`
const SGR = `${ESC}[31mred${ESC}[0m`
const CURSOR = `${ESC}[2J${ESC}[H${ESC}[3A`
const C1_CSI = '\u009b31mc1\u009b0m'
const BEL = '\u0007'
/** Every hostile form, with the visible text it leaves: `link`, `red`, `c1`. */
const HOSTILE = `a${OSC52}${OSC8}${SGR}${CURSOR}${C1_CSI}${BEL}b`

/** Any control a terminal would act on (C0 bar \n and \t, DEL, C1). */
const hasControl = (text: string) =>
  Array.from(text).some((ch) => {
    const code = ch.codePointAt(0) as number
    return (code < 0x20 && ch !== '\n' && ch !== '\t') || (code >= 0x7f && code <= 0x9f)
  })

const hostile: ChatMessage = {
  id: 'a',
  role: 'assistant',
  createdAt: 1000,
  outcome: { kind: 'error', message: `failed ${OSC52}` },
  attachments: [{ id: 'f', name: `file${SGR}.png`, mediaType: 'image/png', url: 'u' }],
  blocks: [
    { type: 'reasoning', id: 'r', text: `think ${HOSTILE}`, durationMs: 5 },
    {
      type: 'tool_call',
      id: 't',
      name: `tool${CURSOR}`,
      arguments: { [`q${BEL}`]: HOSTILE },
      result: `out ${HOSTILE}`,
      status: 'success',
    },
    {
      type: 'text',
      id: 'x',
      text: [
        `text ${HOSTILE}`,
        '',
        '```',
        `code ${HOSTILE}`,
        '```',
        '',
        '| h |',
        '| - |',
        `| ${SGR} |`,
        '',
        `[link ${OSC8}](https://x/${C1_CSI}) ![alt ${SGR}](https://x/i${BEL}.png)`,
      ].join('\n'),
    },
  ],
}

const str = (node: ReactElement) =>
  renderToString(<InkChatProvider>{node}</InkChatProvider>, { columns: 80 })

/** No hostile sequence survives in a frame (the renderer's own styling is not content). */
function expectSafe(frame: string) {
  expect(frame).not.toContain(']52;')
  expect(frame).not.toContain(']8;')
  expect(frame).not.toContain('[2J')
  expect(frame).not.toContain('[3A')
  expect(frame).not.toContain('\u0007')
  expect(Array.from(frame).some((ch) => ch >= '\u0080' && ch <= '\u009f')).toBe(false)
}

describe('every sink', () => {
  it('draws inline messages clean, through the Markdown slot too', () => {
    const seen: string[] = []
    const Markdown = ({ content }: { content: string }) => {
      seen.push(content)
      return <PlainMarkdown content={content} />
    }
    for (const expanded of [false, true]) {
      const frame = renderToString(
        <InkChatProvider components={{ Markdown }}>
          <MessageView message={hostile} expanded={expanded} retryHint={`^R${OSC52}`} />
        </InkChatProvider>,
        { columns: 80 },
      )
      expectSafe(frame)
      expect(frame).toContain('alinkredc1b')
    }
    expect(hasControl(seen.join(''))).toBe(false)
    const user = { ...hostile, role: 'user' as const }
    expectSafe(str(<MessageView message={user} />))
  })

  it('draws host-given strings clean: rows, status, pending rows, empty state, lines', () => {
    expectSafe(str(<Row label={`row ${HOSTILE}`} detail={OSC8} qualifier={SGR} />))
    expectSafe(str(<StatusLine width={60} notice={{ text: HOSTILE, tone: 'danger' }} />))
    expectSafe(str(<StatusLine width={60} idle={HOSTILE} />))
    expectSafe(
      str(
        <StatusLine
          width={80}
          live={{ message: hostile, startedAt: 0 }}
          extras={[OSC52]}
          phaseLabel={() => `phase ${CURSOR}`}
        />,
      ),
    )
    expectSafe(str(<PendingRows width={60} items={[{ text: HOSTILE }]} />))
    expectSafe(str(<EmptyState title={HOSTILE} subtitle={OSC8} notes={[SGR]} />))
    expectSafe(str(<Styled tone="content">{HOSTILE}</Styled>))
    const line = { spans: [{ text: HOSTILE }], owner: { messageId: 'm' } }
    expectSafe(str(<Lines lines={[line]} theme={plainTheme} />))
  })

  it('cleans string children in arrays and fragments, leaving elements alone', () => {
    const frame = str(
      <Text>
        {[`a${BEL}`, 'b']}
        <>
          {`c${SGR}`}
          <Text>{OSC52}d</Text>
        </>
        <React.Fragment>{`e${CURSOR}`}</React.Fragment>
        {3}
      </Text>,
    )
    expectSafe(frame)
    expect(frame).toContain('abcredde3')
    expect(str(<Text />)).toBe('')
  })

  it('echoes typed and pasted text clean in the composer', async () => {
    const sent: string[] = []
    const send = (text: string) => {
      sent.push(text)
    }
    const view = renderInk(<Composer onSubmit={send} />)
    await tick()
    view.stdin.write(`\u001b[200~paste ${OSC52}${SGR}\u001b[201~`)
    await tick()
    view.stdin.write(`typed${BEL}`)
    await tick()
    expectSafe(view.lastFrame() ?? '')
    expect(view.lastFrame()).toContain('paste redtyped')
    view.stdin.write('\r')
    await tick()
    expect(sent).toEqual(['paste redtyped'])
    view.unmount()
  })
})
