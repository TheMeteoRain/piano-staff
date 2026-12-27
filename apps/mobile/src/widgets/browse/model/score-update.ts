// A piece added from Shared whose score there is another by now: "Update
// available", and taking the new score with one press. Offline, nothing is
// known and nothing shows.
import { ref, shallowRef } from 'nativescript-vue'
import { Dialogs } from '@nativescript/core'
import {
  scoresOf,
  takeUpdate,
  updateOf,
  type Piece,
  type SharedScore,
} from '@piano-staff/core'
import { offerUndo } from '@/features/move-stage'
import { useAdapters } from '@/shared/adapters'
import { libraryChanges } from '@/shared/lib/library-changes'

const known = shallowRef(new Map<string, SharedScore>())
/** the piece being updated, and the one whose update failed, by id */
const updating = ref<string>()
const failed = ref<string>()

export function useScoreUpdate() {
  const { shared, scores } = useAdapters()

  /** Reads Shared's list when any of the pieces came from there. */
  async function look(pieces: Piece[]) {
    if (!pieces.some((p) => typeof p.source === 'object' && 'shared' in p.source)) return
    try {
      known.value = scoresOf(await shared.pieces())
    } catch {
      // offline: nothing is known
    }
  }

  const available = (piece: Piece) => !!updateOf(piece, known.value)

  /** Gives the piece the score Shared has now, with Undo in the toast; a
   * piece with edits asks first, as they can't go along. `changed` gets the
   * piece once it is updated, and after Undo. */
  async function update({ id, title }: Piece, changed?: (piece: Piece) => void) {
    if (updating.value) return
    updating.value = id
    failed.value = undefined
    const take = (anyway: boolean) =>
      takeUpdate(id, known.value, { scores, shared }, { anyway })
    try {
      let taken = await take(false)
      if (taken && 'edited' in taken) {
        const yes = await Dialogs.confirm({
          title: 'Update and lose your edits?',
          message: `You have edited ${title}. Your edits belong to the score you have now and can’t be carried over to the new one.`,
          okButtonText: 'Update',
          cancelButtonText: 'Keep mine',
        })
        if (!yes) return
        taken = await take(true)
      }
      if (!taken || 'edited' in taken) return
      const { piece: updated, was } = taken
      libraryChanges.value++
      changed?.(updated)
      offerUndo({
        message: `${title} updated`,
        icon: 'rotate-cw',
        undo: async () => {
          const { piece: back } = await scores.replaceScore(id, was)
          libraryChanges.value++
          changed?.(back)
        },
      })
    } catch (error) {
      console.warn('Could not update a score from Shared', error)
      failed.value = id
    } finally {
      updating.value = undefined
    }
  }

  return { look, available, update, updating, failed }
}
