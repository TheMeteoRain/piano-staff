import { expect, it } from 'vitest'
import { guestOf, guestPiece, newPiece, scoresOf, sha256, sourceOf, takeUpdate, type SharedPiece } from '../src'

const file = new TextEncoder().encode('new score').slice().buffer
const known = async (hash?: string) => {
  const piece: SharedPiece = {
    id: 'k:1', title: 'Gymnopédie No. 1', composer: 'Erik Satie', style: 'Impressionist',
    versions: [{
      id: 'k:1', level: 1, bars: 78, from: 'pdmx',
      hash: hash ?? (await sha256(file)).slice(0, 10), updated: '2027-02-03T12:00:00.000Z',
    }],
  }
  return scoresOf([piece])
}
const mine = {
  ...newPiece({
    title: 'Mine', composer: '', scoreHash: 'abcdef', bars: '1',
    source: { shared: 'k:1', level: 1, style: '', updated: '2027-01-03T12:00:00.000Z' },
  }),
  id: 'p1',
}
const stores = (edits = 0) => {
  const replaced: unknown[] = []
  return {
    replaced,
    scores: {
      get: async () => ({ ...mine, edits }),
      draft: async () => undefined,
      replaceScore: async (_: string, score: never) => {
        replaced.push(score)
        return { piece: mine, was: score }
      },
    },
    shared: { file: async () => file },
  }
}

it('a newer score replaces the piece’s own', async () => {
  const s = stores()
  expect(await takeUpdate('p1', await known(), s)).toMatchObject({ piece: mine })
  expect(s.replaced).toMatchObject([{ file, patches: [], bars: '78', source: { shared: 'k:1' } }])
})

it('a piece with edits is only replaced when asked again', async () => {
  const s = stores(2)
  expect(await takeUpdate('p1', await known(), s)).toMatchObject({ edited: { id: 'p1' } })
  expect(s.replaced).toEqual([])
  await takeUpdate('p1', await known(), s, { anyway: true })
  expect(s.replaced).toHaveLength(1)
})

it('a file that isn’t the one listed changes nothing', async () => {
  const s = stores()
  await expect(takeUpdate('p1', await known('0000000000'), s)).rejects.toThrowErrorMatchingInlineSnapshot(`[Error: Shared sent another file than its list says]`)
  expect(s.replaced).toEqual([])
})

it('a score of Shared stands in as a piece, told apart by its id', async () => {
  const score = (await known()).get('k:1')!
  const guest = guestPiece(score)
  expect(guest).toMatchObject({ title: 'Gymnopédie No. 1', bars: '78', source: sourceOf(score) })
  expect(guestOf(guest.id)).toBe('k:1')
  expect(guestOf(mine.id)).toBeUndefined()
})
