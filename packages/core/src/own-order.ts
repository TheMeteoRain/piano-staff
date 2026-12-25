// The learner's own order of pieces (FEATURES.md › Own order). In the Library
// each piece has a place, a number on one scale for every stage, lowest
// first; moving a piece changes only its own, so two devices can each move a
// piece and keep both moves. A collection's order is its list of piece ids.
import type { Piece } from './piece'

/** A piece's place; one never moved is placed by when it was added, newest
 * first, so a new piece comes in at the top. */
export const placeOf = (piece: Piece) => piece.place ?? -Date.parse(piece.createdAt)

/** The list with one of its pieces, or a new one, at index `at`. */
export function withAt<T extends { id: string }>(list: T[], item: T, at: number): T[] {
  const rest = list.filter((i) => i.id !== item.id)
  rest.splice(at, 0, item)
  return rest
}

/** The places that put the pieces in this order. When the rest already are
 * and only `moved` is not, just its place between its neighbours; else the
 * places the pieces have now, dealt out again in the new order, so they stay
 * where they are among the pieces of other stages. */
export function placesFor(list: Piece[], moved?: string): { piece: Piece; place: number }[] {
  const at = list.findIndex((p) => p.id === moved)
  if (at >= 0) {
    const before = list[at - 1] && placeOf(list[at - 1]!)
    const after = list[at + 1] && placeOf(list[at + 1]!)
    const place =
      before === undefined ? (after ?? 0) - 1 : after === undefined ? before + 1 : (before + after) / 2
    if ((before === undefined || before < place) && (after === undefined || place < after))
      return [{ piece: list[at]!, place }]
  }
  const places = list.map(placeOf).sort((a, b) => a - b)
  let last = -Infinity
  return list
    .map((piece, i) => ({ piece, place: (last = Math.max(places[i]!, last + 1)) }))
    .filter(({ piece, place }) => piece.place !== place)
}

/** A collection's ids with the ones on show in a new order; the others (of
 * another stage, or deleted) keep their positions. */
export function reordered(ids: string[], shown: string[]): string[] {
  const moving = new Set(shown)
  const next = shown.filter((id) => ids.includes(id))
  return ids.map((id) => (moving.has(id) ? next.shift()! : id))
}
