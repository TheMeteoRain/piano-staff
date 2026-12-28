import { importScore, type ChosenFile, type Piece } from '@piano-staff/core'
import {
  compareScores,
  type NewScoreFile,
  type ScoreComparison,
} from '@piano-staff/core/score-edit'
import type { Adapters } from '@/shared/adapters'

/** A score imported again, compared with the piece's own. */
export interface Compared {
  piece: Piece
  next: NewScoreFile
  comparison: ScoreComparison
  /** the file it came in; none when it was read from photos */
  file?: ChosenFile
}

/** Reads a file as an import does, without adding it, and compares it with
 * the piece's score as it is now. */
export async function compareFile(
  adapters: Adapters,
  id: string,
  file: ChosenFile,
  source: NewScoreFile['source'],
  {
    transcription,
    signal,
  }: Pick<NewScoreFile, 'transcription'> & { signal?: AbortSignal } = {},
): Promise<Compared | undefined> {
  let next: NewScoreFile | undefined
  await importScore(adapters, file, {
    signal,
    confirm: async ({ bytes, score }) => {
      next = {
        file: bytes,
        bars: score.playback.measures.at(-1)!.label,
        source,
        ...(transcription && { transcription }),
      }
      return undefined
    },
  })
  const piece = await adapters.scores.get(id)
  if (!next || !piece || signal?.aborted) return undefined
  return { piece, next, comparison: await compareScores(piece, next, adapters) }
}
