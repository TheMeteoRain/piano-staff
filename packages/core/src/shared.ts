// The free scores in Shared, and what adding one to the Library keeps.
import { byComposer, byTitle, levelRange, type Findable, type Version } from './browse'
import { newPiece, type Piece, type PieceSource } from './piece'

/** One score of a piece in Shared. */
export interface SharedVersion extends Version {
  /** its id, kept with a piece added from it (PieceSource) */
  id: string
  level: number
  bars: number
  /** the collection it comes from, as in SHARED_SOURCES */
  from: string
  /** what sets it apart from the piece's other scores: "Beginner version" */
  name?: string
  /** the start of its file's SHA-256 (updateOf) */
  hash: string
  /** when its file last changed: UTC, as toISOString writes it */
  updated: string
}

/** A piece in Shared with every score of it, the best known first. */
export interface SharedPiece extends Findable {
  id: string
  style: string
  /** the time signature it starts in: "3/4" */
  time?: string
  versions: SharedVersion[]
}

/** The open collections the scores come from, credited in Shared. */
export const SHARED_SOURCES: Record<string, { name: string; licence: string; url: string }> = {
  pdmx: {
    name: 'PDMX',
    licence: 'CC BY 4.0, its scores public domain or CC0',
    url: 'https://zenodo.org/records/14984509',
  },
  lieder: {
    name: 'OpenScore Lieder Corpus',
    licence: 'CC0',
    url: 'https://github.com/OpenScore/Lieder',
  },
}

export type SharedSort = 'known' | 'easy' | 'title' | 'composer'

const easiest = (p: SharedPiece) => Math.min(...p.versions.map((v) => v.level))

/** Shared in the order chosen; `known` is the order it comes in. */
export function sortShared(pieces: SharedPiece[], sort: SharedSort): SharedPiece[] {
  if (sort === 'known') return pieces
  return [...pieces].sort(
    sort === 'title'
      ? byTitle
      : sort === 'composer'
        ? byComposer
        : (a, b) => easiest(a) - easiest(b),
  )
}

/** The learner's piece that came from this one in Shared, if any. */
export const addedFrom = (shared: SharedPiece, pieces: Piece[]): Piece | undefined => {
  const ids = new Set(shared.versions.map((v) => v.id))
  return pieces.find(
    (p) => typeof p.source === 'object' && 'shared' in p.source && ids.has(p.source.shared),
  )
}

/** A score of Shared and the piece it is of. */
export interface SharedScore {
  piece: SharedPiece
  version: SharedVersion
}

/** Every score in Shared by its id. */
export const scoresOf = (pieces: SharedPiece[]) =>
  new Map<string, SharedScore>(
    pieces.flatMap((piece) => piece.versions.map((version) => [version.id, { piece, version }])),
  )

/** What a piece added from Shared, or updated from there, keeps of it. */
export const sourceOf = ({ piece, version }: SharedScore): PieceSource => ({
  shared: version.id,
  level: version.level,
  style: piece.style,
  updated: version.updated,
})

const GUEST = 'shared:'

/** A score of Shared as a piece that is in no library: lists, previews and
 * practice show it like one of the learner's. Its hash names its file. */
export const guestPiece = (score: SharedScore): Piece => ({
  ...newPiece({
    title: score.piece.title,
    composer: score.piece.composer,
    scoreHash: `shared-${score.version.hash}`,
    bars: String(score.version.bars),
    source: sourceOf(score),
  }),
  id: GUEST + score.version.id,
})

/** The id of the score in Shared a guest piece is, by the piece's id;
 * undefined for a piece of the learner's. */
export const guestOf = (pieceId: string): string | undefined =>
  pieceId.startsWith(GUEST) ? pieceId.slice(GUEST.length) : undefined

/** The score a piece added from Shared has there now, when it is another
 * file than the learner's and a later one. A list read before another device
 * updated the piece has an earlier one. */
export function updateOf(piece: Piece, scores: Map<string, SharedScore>): SharedScore | undefined {
  if (typeof piece.source !== 'object' || !('shared' in piece.source)) return
  const now = scores.get(piece.source.shared)
  return now &&
    !piece.scoreHash.startsWith(now.version.hash) &&
    now.version.updated > piece.source.updated
    ? now
    : undefined
}

/** A piece of the learner's as the search and the filters see it. Its style
 * is known when it came from Shared, and its level there comes first. */
export function findable(
  piece: Piece,
  collections: string[] = [],
): Findable {
  const from = typeof piece.source === 'object' && 'shared' in piece.source ? piece.source : undefined
  const bars = Number(piece.bars)
  return {
    title: piece.title,
    composer: piece.composer,
    keys: piece.facts?.keys,
    style: from?.style,
    visibility: [from ? 'Public' : 'Private'],
    versions: [{ level: from?.level ?? piece.facts?.level, bars: bars > 0 ? bars : undefined }],
    also: collections,
  }
}

/** The tags on a piece in the Library, how hard it is first. */
export function pieceTags(piece: Piece): string[] {
  const { versions, visibility = [] } = findable(piece)
  return [levelRange(versions), ...visibility].filter(Boolean)
}
