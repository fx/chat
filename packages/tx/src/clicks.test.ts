import { ROW_PATH } from '@fx-/chat-lines'
import { describe, expect, it } from 'vitest'
import { clickId, decodeClick } from './clicks'

const row = { kind: 'row-toggle', rowKey: 'k' } as const
const json = { kind: 'json-toggle', blockId: 'b', path: '0.1', open: false } as const
const output = { kind: 'tool-output', blockId: 'b' } as const
const image = { kind: 'image', src: 'https://example.com/a.png' } as const

describe('clickId', () => {
  it.each([
    ['row toggle', row, ['id', undefined, undefined]],
    ['JSON member toggle', json, ['id', 'id', undefined]],
    ['tool output', output, ['id', undefined, undefined]],
    ['image', image, [undefined, undefined, undefined]],
    ['no target', undefined, [undefined, undefined, undefined]],
  ] as const)('gives a %s an id per the spec’s table', (_name, target, expected) => {
    const levels = ['collapsed', 'details', 'full'] as const
    expect(
      levels.map((level) => (clickId(target, level) === undefined ? undefined : 'id')),
    ).toEqual(expected)
  })

  it('begins every id with chat:', () => {
    for (const target of [row, json, output]) expect(clickId(target, 'collapsed')).toMatch(/^chat:/)
  })

  it('leaves the open state out, so an id is stable across toggles', () => {
    expect(clickId({ ...json, open: true }, 'collapsed')).toBe(clickId(json, 'collapsed'))
    expect(clickId(json, 'details')).toBe(clickId(json, 'collapsed'))
  })

  it('gives each target its own id', () => {
    const ids = [row, json, output, { ...row, rowKey: 'b' }, { ...json, path: '0.2' }].map((t) =>
      clickId(t, 'collapsed'),
    )
    expect(new Set(ids).size).toBe(ids.length)
  })

  it('carries arbitrary block ids', () => {
    const odd = { kind: 'json-toggle', blockId: 'a"b\\c:␟', path: '1', open: false } as const
    expect(decodeClick(clickId(odd, 'collapsed'))).toEqual({ key: 'a"b\\c:␟', path: '1' })
  })
})

describe('decodeClick', () => {
  it('decodes the member each target toggles', () => {
    expect(decodeClick(clickId(row, 'collapsed'))).toEqual({ key: 'k', path: ROW_PATH })
    expect(decodeClick(clickId(output, 'collapsed'))).toEqual({ key: 'b', path: ROW_PATH })
    expect(decodeClick(clickId(json, 'collapsed'))).toEqual({ key: 'b', path: '0.1' })
  })

  it.each([
    'send',
    '',
    'chat',
    'chat:',
    'chat:{',
    'chat:"row"',
    'chat:{"kind":"row"}',
    'chat:["row"]',
    'chat:["row","k","extra"]',
    'chat:["output"]',
    'chat:["json","b"]',
    'chat:["json","b","p","q"]',
    'chat:["image","b"]',
    'chat:["row",1]',
    'chat:[null,"k"]',
    'Chat:["row","k"]',
  ])('rejects %j', (id) => {
    expect(decodeClick(id)).toBeUndefined()
  })

  it('rejects values that are not strings', () => {
    expect(decodeClick(undefined)).toBeUndefined()
    expect(decodeClick(42)).toBeUndefined()
  })
})
