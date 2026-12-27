// Version of the stored record shapes.
export const SCHEMA_VERSION = 1

/** Where the learner is with a piece: on it now, for later, or can play it.
 * Every piece is in exactly one. */
export type PieceStage = 'learning' | 'backlog' | 'done'

/** Where a piece came from: a score file, a reading by Maestro n, written in
 * the editor from nothing, or a score in Shared (its id, with the level and
 * style it has there, and when the score taken last changed there: UTC, as
 * toISOString writes it). */
export type PieceSource =
  | 'file'
  | { maestro: number }
  | 'new'
  | { shared: string; level: number; style: string; updated: string }

/** Which Maestro read the piece, when one did. */
export const maestroOf = (piece: Pick<Piece, 'source'>): number | undefined =>
  typeof piece.source === 'object' && 'maestro' in piece.source
    ? piece.source.maestro
    : undefined

/** What a piece's score states at its start, read from the saved score:
 * the arranger, the key ("E♭ major"), the time ("3/4") and the marked
 * tempo in its beat unit. Each is absent when the score doesn't state it. */
export interface PieceFacts {
  arranger?: string
  key?: string
  /** every key it goes through, by its key signatures, each major or minor
   * by its notes (scoreKeys) */
  keys: string[]
  time?: string
  tempo?: { bpm: number; quarters: number }
  /** how hard it is to play, an index of LEVELS, estimated from its notes
   * (scoreLevel); none for a few measures */
  level?: number
}

/** A score in the learner's library. Records are never hard-deleted so a sync
 * layer can later replay deletions to other devices. */
export interface Piece {
  id: string
  title: string
  composer: string
  /** the arranger as the learner typed it, over the one the score states
   * (facts); empty for none, absent until they change it */
  arranger?: string
  /** SHA-256 of the score file, the key it is stored under; edits never
   * change it, only a newer score from Shared does (ScoreStore.replaceScore) */
  scoreHash: string
  /** how many saved edits (patches, ScoreStore.patches) the piece has on
   * top of its file */
  edits: number
  /** the written number of the last bar */
  bars: string
  /** where it came from */
  source: PieceSource
  /** what its score states, read from the saved score; none until read
   * (readMissingFacts) */
  facts?: PieceFacts
  /** its stage; only the learner moves a piece to Done, never playing it */
  stage: PieceStage
  /** where the learner put it in their own order (placeOf); absent until
   * they move it */
  place?: number
  createdAt: string
  updatedAt: string
  deleted: boolean
  schemaVersion: number
}

/** A new piece: one written with New piece starts in Learning, an imported
 * or transcribed one in Backlog. */
export function newPiece(
  fields: Pick<Piece, 'title' | 'composer' | 'scoreHash' | 'bars' | 'source'>,
  now = new Date(),
): Piece {
  const at = now.toISOString()
  return {
    ...fields,
    id: crypto.randomUUID(),
    edits: 0,
    stage: fields.source === 'new' ? 'learning' : 'backlog',
    createdAt: at,
    updatedAt: at,
    deleted: false,
    schemaVersion: SCHEMA_VERSION,
  }
}

/** When a piece last changed, once `changes` are made to it. Reading its
 * facts is no change: every device reads them from the score itself, and
 * sync, where the newest change wins, would put a piece only looked at
 * before an edit made on another device. */
export const changedAt = (piece: Piece, changes: object): string =>
  Object.keys(changes).every((key) => key === 'facts')
    ? piece.updatedAt
    : new Date().toISOString()
