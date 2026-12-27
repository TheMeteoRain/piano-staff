import { describe, expect, it } from 'vitest'
import {
  addingLines,
  collectionMark,
  collectionNames,
  collectionsValue,
  collectionNamed,
  collectionPieces,
  collectionSummary,
  collectionsSummary,
  scoreCount,
  starredCollections,
  holds,
  changedCollection,
  newCollection,
  newPiece,
  stageCounts,
  withPieces,
} from '../src'

const piece = (title: string) => newPiece({ title, composer: '', scoreHash: title, source: 'new', bars: '1' })
const elise = piece('Für Elise')
const prelude = { ...piece('Prelude'), stage: 'done' as const }
const minuet = { ...piece('Minuet'), stage: 'backlog' as const }
const library = [elise, prelude, minuet]

describe('newCollection', () => {
  it('trims the name and keeps each piece once', () => {
    expect(newCollection(' Duets ', ['a', 'a', 'b'])).toMatchObject({
      name: 'Duets',
      pieceIds: ['a', 'b'],
      deleted: false,
    })
  })
})

describe('changedCollection', () => {
  it('keeps when each piece was put in; one put back counts from then', () => {
    const [mon, tue, wed] = [1, 2, 3].map((d) => new Date(`2026-06-0${d}T10:00:00Z`)) as [Date, Date, Date]
    const made = newCollection('Duets', ['a', 'b'], mon)
    const more = changedCollection(made, { pieceIds: ['c', 'b', 'a'] }, tue)
    expect(more.addedAt).toEqual({ a: mon.toISOString(), b: mon.toISOString(), c: tue.toISOString() })
    const less = changedCollection(more, { pieceIds: ['b'] }, tue)
    expect(less.addedAt).toEqual({ b: mon.toISOString() })
    expect(changedCollection(less, { pieceIds: ['b', 'a'] }, wed).addedAt.a).toBe(wed.toISOString())
    expect(changedCollection(more, { name: ' Trios ' }, wed)).toMatchObject({ name: 'Trios', addedAt: more.addedAt })
  })
})

describe('collectionNamed', () => {
  const recital = newCollection('Recital in May')
  const exams = newCollection('Exam scores')
  it('finds a name in use, ignoring case and the spaces around it', () => {
    expect(collectionNamed([recital, exams], ' recital IN MAY ')).toBe(recital)
    expect(collectionNamed([recital, exams], 'Duets')).toBeUndefined()
  })
  it('leaves out the collection being renamed', () => {
    expect(collectionNamed([recital], 'RECITAL in may', recital.id)).toBeUndefined()
  })
})

describe('the pieces in a collection', () => {
  const recital = newCollection('Recital in May', [minuet.id, elise.id, 'deleted-piece'])

  it('are the library’s pieces in it, in the collection’s order', () => {
    expect(collectionPieces(recital, library)).toEqual([minuet, elise])
  })

  it('are counted per stage inside the collection', () => {
    expect(stageCounts(collectionPieces(recital, library))).toEqual({
      all: 2,
      learning: 1,
      backlog: 1,
      done: 0,
    })
  })

  it('are added once and taken out', () => {
    expect(withPieces(recital, [prelude.id, elise.id], true)).toEqual([
      minuet.id,
      elise.id,
      'deleted-piece',
      prelude.id,
    ])
    expect(withPieces(recital, [elise.id, 'deleted-piece'], false)).toEqual([minuet.id])
  })

  it('say whether chosen pieces are in it: all, none or some', () => {
    expect(holds(recital, [elise.id, minuet.id])).toBe(true)
    expect(holds(recital, [prelude.id])).toBe(false)
    expect(holds(recital, [elise.id, prelude.id])).toBe('mixed')
  })
})

describe('collection lines', () => {
  it('sums up a collection', () => {
    expect(collectionSummary(3)).toBe('3 scores · a collection')
    expect(collectionSummary(1)).toBe('1 score · a collection')
    expect(collectionSummary(0)).toBe('No scores yet · a collection')
  })

  it('sums up the Collections screen and counts a row’s scores', () => {
    expect(collectionsSummary(3)).toBe('3 collections · a score can be in several')
    expect(collectionsSummary(1)).toBe('1 collection · a score can be in several')
    expect(collectionsSummary(0)).toBe('Keep scores together')
    expect(scoreCount(1)).toBe('1 score')
    expect(scoreCount(4)).toBe('4 scores')
  })

  it('names the pieces a new collection gets', () => {
    expect(addingLines(['Clair de lune'])).toEqual({
      into: 'Clair de lune goes into it',
      adds: 'Adds Clair de lune',
    })
    expect(addingLines(['a', 'b', 'c'])).toEqual({
      into: '3 scores go into it',
      adds: 'Adds 3 scores',
    })
  })

  it('names the collections a piece is in, for its mark and the phone sheet', () => {
    const a = newCollection('Exam scores', ['p1'])
    const b = newCollection('Sight-reading', ['p1', 'p2'])
    const c = newCollection('Duets', ['p1'])
    expect(collectionNames([a, b, c], 'p2')).toEqual(['Sight-reading'])
    expect(collectionNames([a, b, c], 'p3')).toEqual([])
    expect(collectionMark(['Recital in May'])).toEqual({
      label: 'In 1 collection: Recital in May',
    })
    expect(collectionMark(['Exam scores', 'Sight-reading'])).toEqual({
      label: 'In 2 collections: Exam scores and Sight-reading',
    })
    expect(collectionMark(collectionNames([a, b, c], 'p1')).label).toBe(
      'In 3 collections: Exam scores, Sight-reading and Duets',
    )
    expect(collectionsValue([])).toBe('0')
    expect(collectionsValue(['Recital in May'])).toBe('Recital in May')
    expect(collectionsValue(['a', 'b'])).toBe('2')
  })
})

describe('starred collections', () => {
  it('lists the starred ones in the order they were starred', () => {
    const a = { ...newCollection('A'), starredAt: '2026-11-03T00:00:00.000Z' }
    const b = newCollection('B')
    const c = { ...newCollection('C'), starredAt: '2026-11-01T00:00:00.000Z' }
    expect(starredCollections([a, b, c]).map((x) => x.name)).toEqual(['C', 'A'])
    expect(starredCollections([b])).toEqual([])
  })
})
