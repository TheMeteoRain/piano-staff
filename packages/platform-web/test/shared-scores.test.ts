import { deflateSync } from 'fflate'
import { afterEach, describe, expect, it, vi } from 'vitest'
import { httpSharedScores } from '../src/shared-scores'

const text = (s: string) => new TextEncoder().encode(s)
const opening = deflateSync(text('<score/>'))
const openings = new Uint8Array([9, 9, ...opening])
const scores = text('..score one..')
const catalogue = {
  version: 1,
  files: { openings: 'o.bin', scores: 's.bin' },
  pieces: [['Für Elise', 'Beethoven', 'Classical', 'A minor', '3/8', [], [['k:1', 1, 24, 'pdmx', 2, opening.length, 2, 9, '', 'abc123', 1_798_974_000]]]],
}
function serve(ranges: boolean) {
  const calls: string[] = []
  vi.stubGlobal('fetch', async (url: string, init?: RequestInit) => {
    calls.push(url)
    if (url.endsWith('.json')) return Response.json(catalogue)
    const bytes = url.endsWith('o.bin') ? openings : scores
    const [from, to] = new Headers(init?.headers).get('range')!.match(/\d+/g)!.map(Number)
    return ranges
      ? new Response(bytes.slice(from, to! + 1), { status: 206 })
      : new Response(bytes.slice())
  })
  return calls
}
afterEach(() => vi.unstubAllGlobals())

describe.each([['a server that sends slices', true], ['one that sends whole files', false]])('Shared from %s', (_, ranges) => {
  it('lists the pieces and reads their scores', async () => {
    const calls = serve(ranges)
    const shared = httpSharedScores('/shared')
    const [piece] = await shared.pieces()
    expect(piece).toMatchObject({ title: 'Für Elise', keys: ['A minor'], versions: [{ id: 'k:1', level: 1, bars: 24, hash: 'abc123', updated: '2027-01-03T11:00:00.000Z' }] })
    const read = async (file: Promise<ArrayBuffer>) => new TextDecoder().decode(await file)
    expect(await read(shared.opening(piece!.versions[0]!))).toBe('<score/>')
    expect(await read(shared.file(piece!.versions[0]!))).toBe('score one')
    expect(await read(shared.file(piece!.versions[0]!))).toBe('score one')
    expect(calls.filter((c) => c.endsWith('s.bin'))).toHaveLength(ranges ? 2 : 1)
  })
})

it('asks for the list again after it failed', async () => {
  vi.stubGlobal('fetch', async () => new Response('', { status: 503 }))
  const shared = httpSharedScores('/shared')
  await expect(shared.pieces()).rejects.toThrow('503')
  serve(true)
  expect(await shared.pieces()).toHaveLength(1)
})
