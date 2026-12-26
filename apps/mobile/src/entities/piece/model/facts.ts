import { collectionNames, pieceFacts, type Fact, type Piece } from '@piano-staff/core'
import { pieceFile, readScoreFile } from '@piano-staff/core/score-edit'
import type { Adapters } from '@/shared/adapters'

/** All that is known of a piece, with what its file states. How long it
 * plays is worked out from the file when it isn't given. */
export async function loadFacts(
  piece: Piece,
  {
    scores,
    exporter,
    practice,
    collections,
    notation,
  }: Pick<
    Adapters,
    'scores' | 'exporter' | 'practice' | 'collections' | 'notation'
  >,
  durationMs?: number,
): Promise<Fact[]> {
  const file = await pieceFile(piece, { scores, exporter }).catch(() => undefined)
  const [read, plays, record, all] = await Promise.all([
    file ? readScoreFile(file, exporter).catch(() => ({})) : {},
    durationMs ??
      (file ? notation.duration(file).catch(() => undefined) : undefined),
    practice.get(piece.id),
    collections.list(),
  ])
  return pieceFacts(piece, {
    record,
    read: { ...read, durationMs: plays },
    collections: collectionNames(all, piece.id),
  })
}
