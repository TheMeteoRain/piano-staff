// A piece added from Shared whose score there is another by now: "Update
// available", and taking the new score with one press. Shared's list says so
// by itself (updateOf); offline, nothing is known and nothing shows.
import { ref, shallowRef } from 'vue'
import {
  scoresOf,
  sha256,
  sourceOf,
  updateOf,
  type Piece,
  type SharedScore,
} from '@piano-staff/core'
import { offerUndo } from '@/features/move-stage'
import { useAdapters } from '@/shared/adapters'
import { libraryChanges } from '@/shared/lib/library-changes'

type Changed = (piece: Piece) => void

const known = shallowRef(new Map<string, SharedScore>())
/** the piece being updated, and the one whose update failed, by id */
const updating = ref<string>()
const failed = ref<string>()
/** the edited piece whose learner is asked what to do */
const asking = shallowRef<{ piece: Piece; changed?: Changed }>()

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
   * piece with edits, saved or not, asks first unless `anyway`. Resolves to
   * whether it was updated; `changed` gets the piece then, and after Undo. */
  async function update(
    { id }: Piece,
    { changed, anyway = false }: { changed?: Changed; anyway?: boolean } = {},
  ): Promise<boolean> {
    if (updating.value) return false
    updating.value = id
    failed.value = undefined
    try {
      const piece = await scores.get(id)
      const now = piece && updateOf(piece, known.value)
      if (!now) return false
      const edited = piece.edits > 0 || (await scores.draft(id))?.base === piece.edits
      if (edited && !anyway) {
        asking.value = { piece, changed }
        return false
      }
      const { version } = now
      const file = await shared.file(version)
      if (!(await sha256(file)).startsWith(version.hash))
        throw new Error('Shared sent another file than its list says')
      const { piece: updated, was } = await scores.replaceScore(id, {
        file,
        patches: [],
        bars: String(version.bars),
        source: sourceOf(now),
      })
      libraryChanges.value++
      changed?.(updated)
      offerUndo({
        message: `${updated.title} updated`,
        icon: 'rotate-cw',
        undo: async () => {
          const { piece: back } = await scores.replaceScore(id, was)
          libraryChanges.value++
          changed?.(back)
        },
      })
      return true
    } catch (error) {
      console.warn('Could not update a score from Shared', error)
      failed.value = id
      return false
    } finally {
      updating.value = undefined
    }
  }

  return { look, available, update, updating, failed, asking }
}
