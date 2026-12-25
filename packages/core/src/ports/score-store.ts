import type { Piece, PieceFacts, PieceSource, PieceStage } from '../piece'
import type { Patch } from '../score-edit/patch'
import type { Transcription } from '../transcription'

export interface PieceNames {
  title: string
  composer: string
}

export interface PieceDetails extends PieceNames {
  /** the written number of the last bar */
  bars: string
  source: PieceSource
}

/** What an update changes: the details, and an edit saved. */
export interface PieceChanges {
  /** added after the piece's saved patches */
  patch?: Patch
  title?: string
  composer?: string
  arranger?: string
  bars?: string
  facts?: PieceFacts
  /** moves the piece to this stage */
  stage?: PieceStage
  /** its place in the learner's own order; undefined forgets it */
  place?: number
}

/** Edits made in the editor and not saved, kept on the device so a reload
 * or a crash doesn't lose them. */
export interface PieceDraft {
  /** the piece's `edits` when the draft was made: the saved state it
   * applies to */
  base: number
  /** from the saved piece to the score being edited */
  patch: Patch
  /** when it was last written (ISO) */
  updatedAt: string
  /** a new piece not saved yet (kept under the id "new"): the MusicXML it
   * starts from and its details */
  start?: { xml: string; title: string; composer: string }
}

/** A piece's score: its file, what was edited on top of it, and what is
 * known from it. */
export interface PieceScore
  extends Pick<Piece, 'bars' | 'source' | 'facts'> {
  file: ArrayBuffer
  patches: Patch[]
  draft?: PieceDraft
}

/** A piece with all that is kept for it, as a backup brings it. */
export interface WholePiece {
  piece: Piece
  patches: Patch[]
  draft?: PieceDraft
  transcription?: Transcription
}

/** What bringing a record in from a backup did: it was new here (or
 * deleted), it replaced an older one, or the device's stayed. */
export type BroughtIn = 'added' | 'updated' | 'kept'

/** The learner's library: piece records, the score files they point to,
 * the edits saved on top of the files, drafts of unsaved edits, and what
 * Maestro read for the pieces it transcribed. */
export interface ScoreStore {
  /** Saves a new piece; the file is stored once under its SHA-256 hash. */
  add(file: ArrayBuffer, details: PieceDetails): Promise<Piece>
  list(): Promise<Piece[]>
  get(id: string): Promise<Piece | undefined>
  file(scoreHash: string): Promise<ArrayBuffer | undefined>
  /** Changes a piece and bumps its updatedAt (not for its facts alone,
   * changedAt). A patch is added after the
   * piece's saved patches and counted in its `edits`; the file is never
   * changed. Fails for a piece that does not exist or was removed. */
  update(id: string, changes: PieceChanges): Promise<Piece>
  /** Gives a piece another score, all or nothing, with a later updatedAt;
   * everything else about it stays. `was` is the score it had, which this
   * puts back when given it. Fails for a piece that does not exist or was
   * removed. */
  replaceScore(
    id: string,
    score: PieceScore,
  ): Promise<{ piece: Piece; was: PieceScore }>
  /** A piece's saved patches in the order they were saved: its file with
   * these applied is the piece. */
  patches(id: string): Promise<Patch[]>
  draft(id: string): Promise<PieceDraft | undefined>
  /** Keeps a piece's draft, or with none, drops it. */
  saveDraft(id: string, draft: PieceDraft | undefined): Promise<void>
  /** What Maestro read for a piece it transcribed (its line crops, where
   * each line came from, the measures to check); none for other pieces. */
  transcription(id: string): Promise<Transcription | undefined>
  /** Keeps what Maestro read with a piece, replacing what was kept. */
  saveTranscription(id: string, transcription: Transcription): Promise<void>
  /** Marks the piece deleted; it disappears from list() and get(), and all
   * kept with it stays for `restore`. Resolves with the deleted record, or
   * undefined when there was none to delete (another tab was first). */
  remove(id: string): Promise<Piece | undefined>
  /** Brings a deleted piece back whole, with a later updatedAt. Fails once
   * it is past undoing (undoable) or was cleaned up; one not deleted stays
   * as it is. */
  restore(id: string): Promise<Piece>
  /** Removes what is kept for the deleted pieces `gone` picks: patches,
   * draft and transcription, and the files no other piece, deleted ones
   * included, has. Their records stay for sync. Resolves with the hashes
   * of the files no piece has any more. */
  cleanUp(gone: (piece: Piece) => boolean): Promise<string[]>
  /** Brings in a piece from a backup under its own id, with its file, all or
   * nothing. The newer version stays (pieceToKeep); a deleted one comes
   * back. */
  bringIn(whole: WholePiece, file: ArrayBuffer): Promise<BroughtIn>
}
