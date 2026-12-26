import type { SharedPiece, SharedVersion } from '../shared'

/** The free scores in Shared: the list of every piece, and each score's
 * files, fetched when they are asked for. */
export interface SharedScores {
  /** Every piece, the best known first. Fails when it can't be reached. */
  pieces(): Promise<SharedPiece[]>
  /** A score's first measures as MusicXML, for its first line and for
   * listening to it. */
  opening(version: Pick<SharedVersion, 'id'>): Promise<ArrayBuffer>
  /** The whole score, as a compressed MusicXML file (.mxl). */
  file(version: Pick<SharedVersion, 'id'>): Promise<ArrayBuffer>
}
