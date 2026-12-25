import {
  changedAt,
  changeTime,
  leftOver,
  newPiece,
  pieceToKeep,
  sha256,
  undoable,
  type Piece,
  type PieceChanges,
  type PieceDetails,
  type Patch,
  type PieceDraft,
  type PieceScore,
  type ScoreStore,
  type Transcription,
  type WholePiece,
} from '@piano-staff/core'

/** ScoreStore in memory. */
export function memoryScoreStore(): ScoreStore {
  const pieces = new Map<string, Piece>()
  const files = new Map<string, ArrayBuffer>()
  const patches = new Map<string, Patch[]>()
  const drafts = new Map<string, PieceDraft>()
  const transcriptions = new Map<string, Transcription>()
  // stored values are copies, as a database's are
  const copy = <T>(value: T): T => structuredClone(value)
  // crops are Blobs, which can't change: shared, not copied
  const copyTranscription = (t: Transcription): Transcription => ({
    ...t,
    lines: t.lines.map((l) => ({ ...l, measures: [...l.measures] })),
    issues: copy(t.issues),
  })
  return {
    async add(file: ArrayBuffer, details: PieceDetails) {
      const piece = newPiece({ ...details, scoreHash: await sha256(file) })
      if (!files.has(piece.scoreHash)) files.set(piece.scoreHash, file.slice(0))
      pieces.set(piece.id, piece)
      return piece
    },
    async list() {
      return [...pieces.values()].filter((p) => !p.deleted)
    },
    async get(id: string) {
      const piece = pieces.get(id)
      return piece?.deleted ? undefined : piece
    },
    async file(scoreHash: string) {
      return files.get(scoreHash)
    },
    async update(id: string, changes: PieceChanges) {
      const { patch, ...details } = changes
      const piece = pieces.get(id)
      if (!piece || piece.deleted) throw new Error(`No piece ${id}`)
      if (patch) patches.set(id, [...(patches.get(id) ?? []), copy(patch)])
      const updated = {
        ...piece,
        ...details,
        edits: piece.edits + (patch ? 1 : 0),
        updatedAt: changedAt(piece, changes),
      }
      pieces.set(id, updated)
      return updated
    },
    async replaceScore(id: string, score: PieceScore) {
      const scoreHash = await sha256(score.file)
      const before = pieces.get(id)
      const file = before && files.get(before.scoreHash)
      if (!before || before.deleted || !file) throw new Error(`No piece ${id}`)
      const { bars, source, facts } = score
      const was: PieceScore = copy({
        file,
        patches: patches.get(id) ?? [],
        draft: drafts.get(id),
        bars: before.bars,
        source: before.source,
        facts: before.facts,
      })
      const piece: Piece = {
        ...before,
        bars,
        source,
        facts,
        scoreHash,
        edits: score.patches.length,
        updatedAt: changeTime(before),
      }
      files.set(scoreHash, score.file.slice(0))
      patches.set(id, copy(score.patches))
      if (score.draft) drafts.set(id, copy(score.draft))
      else drafts.delete(id)
      pieces.set(id, piece)
      return { piece, was }
    },
    async patches(id: string) {
      return copy(patches.get(id) ?? [])
    },
    async draft(id: string) {
      return copy(drafts.get(id))
    },
    async saveDraft(id: string, draft: PieceDraft | undefined) {
      if (draft) drafts.set(id, copy(draft))
      else drafts.delete(id)
    },
    async transcription(id: string) {
      const t = transcriptions.get(id)
      return t && copyTranscription(t)
    },
    async saveTranscription(id: string, transcription: Transcription) {
      transcriptions.set(id, copyTranscription(transcription))
    },
    async remove(id: string) {
      const piece = pieces.get(id)
      if (!piece || piece.deleted) return undefined
      const removed = { ...piece, deleted: true, updatedAt: changeTime(piece) }
      pieces.set(id, removed)
      return removed
    },
    async restore(id: string) {
      const piece = pieces.get(id)
      if (piece && !piece.deleted) return piece
      if (!piece || !undoable(piece) || !files.has(piece.scoreHash))
        throw new Error(`Piece ${id} can't be brought back`)
      const restored = {
        ...piece,
        deleted: false,
        updatedAt: changeTime(piece),
      }
      pieces.set(id, restored)
      return restored
    },
    async cleanUp(gone: (piece: Piece) => boolean) {
      const { due, unused } = leftOver([...pieces.values()], gone, [...files.keys()])
      for (const { id } of due) {
        patches.delete(id)
        drafts.delete(id)
        transcriptions.delete(id)
      }
      for (const hash of unused) files.delete(hash)
      return unused
    },
    async bringIn(backup: WholePiece, file: ArrayBuffer) {
      const { id, scoreHash } = backup.piece
      const piece = pieces.get(id)
      const { result, whole } = pieceToKeep(
        piece && { piece, patches: patches.get(id) ?? [], draft: drafts.get(id) },
        backup,
      )
      if (!files.has(scoreHash)) files.set(scoreHash, file.slice(0))
      if (backup.transcription && (whole || !transcriptions.has(id)))
        transcriptions.set(id, copyTranscription(backup.transcription))
      if (whole) {
        pieces.set(id, copy(whole.piece))
        patches.set(id, copy(whole.patches))
        if (whole.draft) drafts.set(id, copy(whole.draft))
        else drafts.delete(id)
      }
      return result
    },
  }
}
