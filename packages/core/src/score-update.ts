// Taking the newer score Shared has for a piece added from there.
import { sha256 } from './backup'
import type { Piece } from './piece'
import type { PieceScore, ScoreStore } from './ports/score-store'
import type { SharedScores } from './ports/shared-scores'
import { sourceOf, updateOf, type SharedScore } from './shared'

/** Gives a piece the score Shared has now (`known`, scoresOf). Resolves to
 * the piece with it and the score it had, for Undo; to the piece as
 * `edited`, unchanged, when it has edits, saved or not, that would be lost
 * (not asked with `anyway`); or to nothing when there is no newer score. */
export async function takeUpdate(
  id: string,
  known: Map<string, SharedScore>,
  {
    scores,
    shared,
  }: {
    scores: Pick<ScoreStore, 'get' | 'draft' | 'replaceScore'>
    shared: Pick<SharedScores, 'file'>
  },
  { anyway = false } = {},
): Promise<{ piece: Piece; was: PieceScore } | { edited: Piece } | undefined> {
  const piece = await scores.get(id)
  const now = piece && updateOf(piece, known)
  if (!now) return
  if (!anyway && (piece.edits > 0 || (await scores.draft(id))?.base === piece.edits))
    return { edited: piece }
  const { version } = now
  const file = await shared.file(version)
  if (!(await sha256(file)).startsWith(version.hash))
    throw new Error('Shared sent another file than its list says')
  return scores.replaceScore(id, {
    file,
    patches: [],
    bars: String(version.bars),
    source: sourceOf(now),
  })
}
