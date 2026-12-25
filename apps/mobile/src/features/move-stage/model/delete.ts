// Deleting pieces and collections, with Undo in the toast: a deletion keeps
// all it had until the Undo is gone, then what only the deleted pieces used
// is removed from the device (core, deleting.ts).
import {
  cleanUpDeleted,
  collectionDeletedLine,
  deletedLine,
  type Collection,
  type Piece,
} from '@piano-staff/core'
import { useAdapters } from '@/shared/adapters'
import { libraryChanges } from '@/shared/lib/library-changes'
import { offerUndo } from './stage'

/** The values of the work that succeeded; what failed is only logged, so
 * the rest still gets its Undo. */
async function settled<T>(work: Promise<T>[]): Promise<T[]> {
  return (await Promise.allSettled(work)).flatMap((r) => {
    if (r.status === 'fulfilled') return [r.value]
    console.warn('Could not delete or bring back', r.reason)
    return []
  })
}

export function useDelete() {
  const adapters = useAdapters()
  const { scores, collections } = adapters

  /** Deletes pieces, with one Undo for all of them. A piece another tab
   * deleted first has its Undo there. */
  async function deletePieces(pieces: Piece[]) {
    const deleted = (
      await settled(pieces.map((p) => scores.remove(p.id)))
    ).filter((p) => p !== undefined)
    libraryChanges.value++
    if (deleted.length === 0) return
    offerUndo({
      message: deletedLine(deleted),
      icon: 'trash-2',
      undo: async () => {
        await settled(deleted.map((p) => scores.restore(p.id)))
        libraryChanges.value++
      },
      gone: () =>
        void cleanUpDeleted(adapters, deleted).catch((error: unknown) =>
          // the next start of the app does it
          console.warn('Could not clean up after deleting', error),
        ),
    })
  }

  /** Deletes a collection; its pieces stay. */
  async function deleteCollection({ id }: Collection) {
    const deleted = await collections.remove(id)
    libraryChanges.value++
    if (!deleted) return
    offerUndo({
      message: collectionDeletedLine(deleted.name),
      icon: 'trash-2',
      undo: async () => {
        await settled([collections.restore(id)])
        libraryChanges.value++
      },
    })
  }

  return { deletePieces, deleteCollection }
}
