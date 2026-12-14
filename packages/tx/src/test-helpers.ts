import type { RenderableMessage } from '@fx-/chat-core'
import type { Line } from '@fx-/chat-lines'
import type { RowNode } from './nodes'

/** A row's text as drawn. */
export const rowText = (row: RowNode): string => row.children.map((node) => node.text).join('')

/** A line with the given spans, owned by a test message. */
export const line = (spans: Line['spans'], extra: Partial<Line> = {}): Line => ({
  spans,
  owner: { messageId: 'm' },
  ...extra,
})

export const HEX = /^#[0-9A-Fa-f]{6}$/

/** Every `fg` and `bg` a set of rows carries. */
export const colours = (rows: readonly RowNode[]): string[] =>
  rows.flatMap((row) =>
    row.children.flatMap((node) => [node.fg, node.bg].filter((c) => c !== undefined)),
  )

const JSON_RESULT = JSON.stringify({
  files: ['a.ts', 'b.ts', 'c.ts'],
  stats: { lines: 120, words: 800 },
  nested: [{ id: 1, tags: ['x', 'y'] }],
})

/** An answer with reasoning and a tool call whose JSON output has foldable array members. */
export const toolAnswer: RenderableMessage[] = [
  {
    id: 'u1',
    role: 'user',
    createdAt: 1_000,
    blocks: [{ type: 'text', id: 'q1', text: 'List the files' }],
  },
  {
    id: 'a1',
    role: 'assistant',
    createdAt: 2_000,
    metrics: { durationMs: 3_000 },
    blocks: [
      { type: 'reasoning', id: 'r1', text: 'Looking at the tree first.', durationMs: 900 },
      {
        type: 'tool_call',
        id: 't1',
        name: 'list',
        arguments: { path: '.' },
        status: 'success',
        durationMs: 40,
        result: JSON_RESULT,
      },
      { type: 'text', id: 'x1', text: 'There are **three** files.' },
    ],
  },
]

/** Fixture transcripts covering every block kind the layout draws. */
export const fixtures: Record<string, RenderableMessage[]> = {
  toolAnswer,
  markdown: [
    {
      id: 'u2',
      role: 'user',
      createdAt: 1_000,
      attachments: [{ url: 'file:///a.png', mediaType: 'image/png', kind: 'image', name: 'a.png' }],
      blocks: [{ type: 'text', id: 'q2', text: '日本語で説明して 👨‍👩‍👧' }],
    },
    {
      id: 'a2',
      role: 'assistant',
      createdAt: 2_000,
      metrics: { durationMs: 1_200, tokensPerSecond: 42 },
      blocks: [
        {
          type: 'text',
          id: 'x2',
          text: [
            '# Heading',
            '',
            'Some *emphasis*, `code`, a [link](https://example.com) and ~~gone~~.',
            '',
            '> a quote',
            '',
            '- one',
            '- [x] done',
            '1. first',
            '',
            '```ts',
            'const x = 1',
            '```',
            '',
            '| a | b |',
            '|---|--:|',
            '| 1 | 2 |',
            '',
            '---',
            '',
            '![a cat](https://example.com/cat.png)',
          ].join('\n'),
        },
      ],
    },
  ],
  activity: [
    {
      id: 'u3',
      role: 'user',
      createdAt: 1_000,
      blocks: [{ type: 'text', id: 'q3', text: 'Fix it' }],
    },
    {
      id: 'a3',
      role: 'assistant',
      createdAt: 2_000,
      outcome: { kind: 'error', message: 'The model stopped.' },
      blocks: [
        { type: 'system', id: 's3', text: 'You are terse.' },
        {
          type: 'plan',
          id: 'p3',
          entries: [
            { content: 'Read', status: 'completed' },
            { content: 'Edit', status: 'in_progress' },
            { content: 'Test', status: 'pending' },
          ],
        },
        {
          type: 'tool_call',
          id: 't3a',
          name: 'read',
          arguments: { path: 'a.ts' },
          status: 'success',
          result: 'line one\nline two',
        },
        {
          type: 'tool_call',
          id: 't3b',
          name: 'edit',
          arguments: { path: 'a.ts' },
          status: 'error',
          result: 'permission denied',
        },
        {
          type: 'tool_call',
          id: 't3c',
          name: 'shell',
          arguments: { cmd: 'rm' },
          status: 'pending',
          approval: { state: 'pending' },
        },
        { type: 'custom-thing', id: 'c3', label: 'A custom block' },
        { type: 'text', id: 'x3', text: 'Partly done.' },
      ],
    },
  ],
  live: [
    { id: 'u4', role: 'user', createdAt: 1_000, blocks: [{ type: 'text', id: 'q4', text: 'Go' }] },
    {
      id: 'a4',
      role: 'assistant',
      createdAt: 2_000,
      blocks: [
        { type: 'reasoning', id: 'r4', text: 'Thinking…\nmore\nand more', startedAt: 2_000 },
        {
          type: 'tool_call',
          id: 't4',
          name: 'fetch',
          arguments: {},
          status: 'running',
          startedAt: 3_000,
        },
        { type: 'status', id: 'st4', phase: 'streaming' },
      ],
    },
  ],
}

/** The live message in {@link fixtures}. */
export const LIVE_ID = 'a4'
