import {
  collectionNames,
  guestOf,
  pieceFacts,
  scoresOf,
  sharedFacts,
  type Fact,
  type Piece,
} from '@piano-staff/core'
import { readScoreFile } from '@piano-staff/core/score-edit'
import type { Adapters } from '@/shared/adapters'
import { scoreFile } from '@/shared/lib/score-file'

/** All that is known of a piece, or of a score of Shared, with what its file states. How long it
 * plays is worked out from the file when it isn't given. */
export async function loadFacts(
  piece: Piece,
  {
    scores,
    shared,
    exporter,
    practice,
    collections,
    notation,
  }: Pick<
    Adapters,
    'scores' | 'shared' | 'exporter' | 'practice' | 'collections' | 'notation'
  >,
  durationMs?: number,
): Promise<Fact[]> {
  const file = await scoreFile(piece, { scores, shared, exporter }).catch(
    () => undefined,
  )
  const [read, plays, record, all] = await Promise.all([
    file ? readScoreFile(file, exporter).catch(() => ({})) : {},
    durationMs ??
      (file ? notation.duration(file).catch(() => undefined) : undefined),
    practice.get(piece.id),
    collections.list(),
  ])
  const guest = guestOf(piece.id)
  const score = guest && scoresOf(await shared.pieces()).get(guest)
  if (score)
    return sharedFacts(score.piece, score.version, { ...read, durationMs: plays })
  return pieceFacts(piece, {
    record,
    read: { ...read, durationMs: plays },
    collections: collectionNames(all, piece.id),
  })
}
