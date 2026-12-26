import { guestOf, type Piece } from '@piano-staff/core'
import { pieceFile } from '@piano-staff/core/score-edit'
import type { Adapters } from '../adapters'

// the score of Shared fetched last: its page, its details and practising it
// each ask for the file
let last: { id: string; file: Promise<ArrayBuffer> } | undefined

/** A piece's score as saved, or a score of Shared (guestPiece). `opening`:
 * its first measures are enough. `played`: without the empty measures at
 * its end. */
export async function scoreFile(
  piece: Pick<Piece, 'id' | 'scoreHash' | 'edits'>,
  { scores, shared, exporter }: Pick<Adapters, 'scores' | 'shared' | 'exporter'>,
  { opening = false, played = false } = {},
): Promise<ArrayBuffer | undefined> {
  const id = guestOf(piece.id)
  if (!id) return pieceFile(piece, { scores, exporter }, { played })
  if (opening) return shared.opening({ id })
  if (last?.id !== id) {
    const fetched = { id, file: shared.file({ id }) }
    last = fetched
    fetched.file.catch(() => {
      if (last === fetched) last = undefined
    })
  }
  const { file } = last!
  return pieceFile(
    piece,
    { scores: { file: () => file, patches: async () => [] }, exporter },
    { played },
  )
}
