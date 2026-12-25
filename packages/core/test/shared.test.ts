import { expect, it } from 'vitest'
import { facetChoices, find, findable, loopWithin, newPiece, scoresOf, updateOf, type PieceSource, type SharedPiece } from '../src'

const [before, later] = ['2027-01-03T12:00:00.000Z', '2027-02-03T12:00:00.000Z']
const inShared = (hash: string, updated: string) =>
  scoresOf([
    {
      id: 'k:1', title: 'Gymnopédie No. 1', composer: 'Erik Satie', style: 'Impressionist',
      versions: [{ id: 'k:1', level: 1, bars: 78, from: 'pdmx', hash, updated }],
    } satisfies SharedPiece,
  ])
const added = (source: PieceSource, scoreHash = 'abcdef0123') =>
  newPiece({ title: 'Mine', composer: '', scoreHash, source, bars: '1' })
const from = (shared: string, updated = before) => ({ shared, level: 1, style: 'Impressionist', updated })

it('a piece from Shared has an update when its score there is another file and a later one', () => {
  expect(updateOf(added(from('k:1')), inShared('1234', later))?.version.bars).toBe(78)
  // published again with the same music
  expect(updateOf(added(from('k:1')), inShared('abcdef', later))).toBeUndefined()
})

it('a list read before another device updated the piece does not offer the older score', () => {
  expect(updateOf(added(from('k:1', later)), inShared('1234', before))).toBeUndefined()
})

it('nothing is known of a score no longer there, or of a piece from elsewhere', () => {
  const now = inShared('1234', later)
  expect(updateOf(added(from('k:1')), scoresOf([]))).toBeUndefined()
  expect(updateOf(added(from('k:9')), now)).toBeUndefined()
  expect(updateOf(added('file'), now)).toBeUndefined()
})

it('a loop keeps the bars a shorter score still has', () => {
  expect(loopWithin({ from: 3, to: 8 }, 5)).toEqual({ from: 3, to: 5 })
  expect(loopWithin({ from: 6, to: 8 }, 5)).toBeUndefined()
  expect(loopWithin(null, 5)).toBeUndefined()
})

it('the Visibility filter tells the learner’s own pieces from those of Shared', () => {
  const pieces = [added(from('k:1')), added('file'), added({ maestro: 8 }), added('new')]
    .map((p) => findable(p))
  expect(facetChoices(pieces, '', {}, 'visibility').map((c) => [c.label, c.count])).toEqual([
    ['Private', 3], ['Public', 1],
  ])
  expect(find(pieces, '', { visibility: ['Private'] })).toHaveLength(3)
})
