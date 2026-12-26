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
  type PieceDraft,
  type PieceScore,
  type ScoreStore,
  type Transcription,
  type WholePiece,
} from '@piano-staff/core'
import { openAppDb } from './database'
import { fromStored, toStored } from './stored-images'

/** ScoreStore in the app's IndexedDB database. */
export function indexedDbScoreStore(name = 'musical-sight'): ScoreStore {
  const open = () => openAppDb(name)

  return {
    async add(file: ArrayBuffer, details: PieceDetails) {
      const scoreHash = await sha256(file)
      const piece = newPiece({ ...details, scoreHash })
      const tx = (await open()).transaction(['pieces', 'files'], 'readwrite')
      if (!(await tx.objectStore('files').getKey(scoreHash))) {
        await tx.objectStore('files').put(file, scoreHash)
      }
      await tx.objectStore('pieces').put(piece)
      await tx.done
      return piece
    },
    async list() {
      return (await (await open()).getAll('pieces')).filter((p) => !p.deleted)
    },
    async get(id: string) {
      const piece = await (await open()).get('pieces', id)
      return piece?.deleted ? undefined : piece
    },
    async file(scoreHash: string) {
      return (await open()).get('files', scoreHash)
    },
    async update(id: string, changes: PieceChanges) {
      const { patch, ...details } = changes
      const tx = (await open()).transaction(['pieces', 'patches'], 'readwrite')
      const pieces = tx.objectStore('pieces')
      const piece = await pieces.get(id)
      if (!piece || piece.deleted) {
        tx.abort()
        await tx.done.catch(() => undefined)
        throw new Error(`No piece ${id}`)
      }
      if (patch) {
        const saved = tx.objectStore('patches')
        await saved.put([...((await saved.get(id)) ?? []), patch], id)
      }
      const updated = {
        ...piece,
        ...details,
        edits: piece.edits + (patch ? 1 : 0),
        updatedAt: changedAt(piece, changes),
      }
      await pieces.put(updated)
      await tx.done
      return updated
    },
    async replaceScore(id: string, score: PieceScore) {
      const { file, patches, draft, bars, source, facts } = score
      const scoreHash = await sha256(file)
      const tx = (await open()).transaction(
        ['pieces', 'files', 'patches', 'drafts'],
        'readwrite',
      )
      const pieces = tx.objectStore('pieces')
      const files = tx.objectStore('files')
      const saved = tx.objectStore('patches')
      const drafts = tx.objectStore('drafts')
      const before = await pieces.get(id)
      const old = before && (await files.get(before.scoreHash))
      if (!before || before.deleted || !old) {
        tx.abort()
        await tx.done.catch(() => undefined)
        throw new Error(`No piece ${id}`)
      }
      const was: PieceScore = {
        file: old,
        patches: (await saved.get(id)) ?? [],
        draft: await drafts.get(id),
        bars: before.bars,
        source: before.source,
        facts: before.facts,
      }
      const piece: Piece = {
        ...before,
        bars,
        source,
        facts,
        scoreHash,
        edits: patches.length,
        updatedAt: changeTime(before),
      }
      await files.put(file, scoreHash)
      await saved.put(patches, id)
      if (draft) await drafts.put(draft, id)
      else await drafts.delete(id)
      await pieces.put(piece)
      await tx.done
      return { piece, was }
    },
    async patches(id: string) {
      return (await (await open()).get('patches', id)) ?? []
    },
    async draft(id: string) {
      return (await open()).get('drafts', id)
    },
    async saveDraft(id: string, draft: PieceDraft | undefined) {
      const db = await open()
      if (draft) await db.put('drafts', draft, id)
      else await db.delete('drafts', id)
    },
    async transcription(id: string) {
      return fromStored(await (await open()).get('transcriptions', id))
    },
    async saveTranscription(id: string, transcription: Transcription) {
      const stored = await toStored(transcription)
      await (await open()).put('transcriptions', stored, id)
    },
    async remove(id: string) {
      const store = (await open()).transaction('pieces', 'readwrite').store
      const piece = await store.get(id)
      if (!piece || piece.deleted) return undefined
      const removed = { ...piece, deleted: true, updatedAt: changeTime(piece) }
      await store.put(removed)
      return removed
    },
    async restore(id: string) {
      const tx = (await open()).transaction(['pieces', 'files'], 'readwrite')
      const pieces = tx.objectStore('pieces')
      const piece = await pieces.get(id)
      if (piece && !piece.deleted) return piece
      if (
        !piece ||
        !undoable(piece) ||
        !(await tx.objectStore('files').getKey(piece.scoreHash))
      )
        throw new Error(`Piece ${id} can't be brought back`)
      const restored = {
        ...piece,
        deleted: false,
        updatedAt: changeTime(piece),
      }
      await pieces.put(restored)
      await tx.done
      return restored
    },
    async cleanUp(gone: (piece: Piece) => boolean) {
      const tx = (await open()).transaction(
        ['pieces', 'files', 'patches', 'drafts', 'transcriptions'],
        'readwrite',
      )
      const { due, unused } = leftOver(
        await tx.objectStore('pieces').getAll(),
        gone,
        await tx.objectStore('files').getAllKeys(),
      )
      for (const { id } of due) {
        void tx.objectStore('patches').delete(id)
        void tx.objectStore('drafts').delete(id)
        void tx.objectStore('transcriptions').delete(id)
      }
      for (const hash of unused) void tx.objectStore('files').delete(hash)
      await tx.done
      return unused
    },
    async bringIn(backup: WholePiece, file: ArrayBuffer) {
      const { id, scoreHash } = backup.piece
      const transcription = await toStored(backup.transcription)
      const tx = (await open()).transaction(
        ['pieces', 'files', 'patches', 'drafts', 'transcriptions'],
        'readwrite',
      )
      const pieces = tx.objectStore('pieces')
      const files = tx.objectStore('files')
      const patches = tx.objectStore('patches')
      const drafts = tx.objectStore('drafts')
      const transcriptions = tx.objectStore('transcriptions')
      const piece = await pieces.get(id)
      const { result, whole } = pieceToKeep(
        piece && {
          piece,
          patches: (await patches.get(id)) ?? [],
          draft: await drafts.get(id),
        },
        backup,
      )
      // a piece that stays gets back what it lacks
      if (!(await files.getKey(scoreHash))) await files.put(file, scoreHash)
      if (transcription && (whole || !(await transcriptions.getKey(id))))
        await transcriptions.put(transcription, id)
      if (whole) {
        await patches.put(whole.patches, id)
        if (whole.draft) await drafts.put(whole.draft, id)
        else await drafts.delete(id)
        await pieces.put(whole.piece)
      }
      await tx.done
      return result
    },
  }
}
