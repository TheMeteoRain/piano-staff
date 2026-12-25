import { describe, expect, it } from 'vitest'
import { libraryView, newPiece, placesFor, reordered, withAt, type Piece } from '../src'

const piece = (title: string, day: number): Piece => ({
  ...newPiece({ title, composer: '', scoreHash: title, source: 'new', bars: '1' }, new Date(2026, 0, day)),
  id: title,
})
const library = [piece('a', 4), piece('b', 3), piece('c', 2), piece('d', 1)]
const names = (pieces: Piece[]) =>
  libraryView(pieces, { search: '', stage: 'all', sort: 'order' }).map((p) => p.title).join('')
const apply = (pieces: Piece[], places: { piece: Piece; place: number }[]) =>
  pieces.map((p) => ({ ...p, place: places.find((x) => x.piece.id === p.id)?.place ?? p.place }))

describe('own order', () => {
  it('starts newest first, and a new piece comes in at the top', () => {
    expect(names(library)).toBe('abcd')
    expect(names([...library, piece('new', 9)])).toBe('newabcd')
  })

  it('moves one piece by changing only its place', () => {
    for (const [at, order] of [[0, 'cabd'], [1, 'acbd'], [3, 'abdc']] as const) {
      const places = placesFor(withAt(library, library[2]!, at), 'c')
      expect(places).toHaveLength(1)
      expect(names(apply(library, places))).toBe(order)
    }
  })

  it('takes over another sort whole', () => {
    const [a, b, c, d] = library as [Piece, Piece, Piece, Piece]
    expect(names(apply(library, placesFor([d, b, a, c])))).toBe('dbac')
  })

  it('keeps going after many moves into the same gap, and with equal places', () => {
    let pieces = library
    for (let i = 0; i < 200; i++) {
      const list = libraryView(pieces, { search: '', stage: 'all', sort: 'order' })
      const next = withAt(list, list[2]!, 1)
      pieces = apply(pieces, placesFor(next, next[1]!.id))
      expect(names(pieces)).toBe(next.map((p) => p.title).join(''))
    }
    const same = library.map((p) => ({ ...p, place: 5 }))
    const next = withAt(same, same[3]!, 1)
    expect(names(apply(same, placesFor(next, 'd')))).toBe('adbc')
  })

  it('reorders what is on show in a collection around the rest', () => {
    expect(reordered(['a', 'x', 'b', 'gone', 'c'], ['c', 'a', 'b'])).toEqual(['c', 'x', 'a', 'gone', 'b'])
  })
})
