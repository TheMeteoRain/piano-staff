// A score as the browsing lists show and play it, whether it is the
// learner's own piece or one in Shared: its first line, its first page and
// its opening to listen to.
import type { Piece, SharedVersion } from '@piano-staff/core'
import { pieceFile } from '@piano-staff/core/score-edit'
import type { Adapters } from '@/shared/adapters'

export interface Music {
  /** the same as long as the score is */
  key: string
  /** how many measures it has, when known */
  bars?: number
  /** a file with at least its first measures */
  opening(): Promise<ArrayBuffer | undefined>
  /** the whole score */
  score(): Promise<ArrayBuffer | undefined>
}

/** What a piece's music is: its file and its own saved edits (two pieces can
 * come from the same file). */
export const pieceMusic = (
  piece: Piece,
  adapters: Pick<Adapters, 'scores' | 'exporter'>,
): Music => {
  const score = () => pieceFile(piece, adapters)
  return {
    key: piece.edits ? `${piece.scoreHash}:${piece.id}:${piece.edits}` : piece.scoreHash,
    bars: Number(piece.bars) || undefined,
    opening: score,
    score,
  }
}

export const sharedMusic = (
  version: SharedVersion,
  { shared }: Pick<Adapters, 'shared'>,
): Music => ({
  key: version.id,
  bars: version.bars,
  opening: () => shared.opening(version),
  score: () => shared.file(version),
})
