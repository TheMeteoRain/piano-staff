// The scores of Shared on the phone, as on the web: the list, read once a
// visit, which score of a piece is picked, and adding one to the Library.
import { computed, ref, shallowRef, watch } from 'nativescript-vue'
import {
  LEVELS,
  addedFrom,
  fitting,
  guestOf,
  guestPiece,
  levelRange,
  sourceOf,
  type Facets,
  type Piece,
  type SharedPiece,
  type SharedVersion,
} from '@piano-staff/core'
import { offerUndo } from '@/features/move-stage'
import { useAdapters } from '@/shared/adapters'
import { libraryChanges } from '@/shared/lib/library-changes'
import { openPage } from '@/shared/lib/navigation'

const pieces = shallowRef<SharedPiece[]>([])
const status = ref<'idle' | 'loading' | 'ready' | 'failed'>('idle')

/** Puts a score of Shared in the learner's Backlog, with Undo in the toast. */
export function useAddShared() {
  const { shared, scores } = useAdapters()
  const adding = ref<string>()
  const failed = ref<string>()
  /** Resolves to the piece added, or to nothing when it couldn't be;
   * `undone` runs after Undo took it out again. */
  async function add(piece: SharedPiece, version: SharedVersion, undone?: () => void) {
    if (adding.value) return
    adding.value = piece.id
    failed.value = undefined
    try {
      const added = await scores.add(await shared.file(version), {
        title: piece.title,
        composer: piece.composer,
        bars: String(version.bars),
        source: sourceOf({ piece, version }),
      })
      libraryChanges.value++
      offerUndo({
        message: `${piece.title} added to Backlog`,
        icon: 'library-big',
        undo: async () => {
          await scores.remove(added.id)
          libraryChanges.value++
          undone?.()
        },
      })
      return added
    } catch (error) {
      console.warn('Could not add a score from Shared', error)
      failed.value = piece.id
    } finally {
      adding.value = undefined
    }
  }
  return { add, adding, failed }
}

/** `facets` picks the scores that fit when a piece has several. */
export function useShared(facets: () => Facets = () => ({})) {
  const { shared, scores } = useAdapters()
  const { add, adding, failed } = useAddShared()

  async function load() {
    if (status.value === 'loading' || status.value === 'ready') return
    status.value = 'loading'
    try {
      pieces.value = await shared.pieces()
      status.value = 'ready'
    } catch (error) {
      console.warn('Could not read Shared', error)
      status.value = 'failed'
    }
  }

  const own = shallowRef<Piece[]>([])
  watch(libraryChanges, async () => (own.value = await scores.list()), {
    immediate: true,
  })
  const byVersion = computed(
    () => new Map(pieces.value.flatMap((p) => p.versions.map((v) => [v.id, p]))),
  )
  /** the scores picked, by the piece's id */
  const picked = ref(new Map<string, string>())
  watch(facets, () => (picked.value = new Map()))

  const choicesOf = (piece: SharedPiece): SharedVersion[] => {
    const fit = fitting(piece.versions, facets())
    return fit.length ? fit : piece.versions
  }
  function versionOf(piece: SharedPiece): SharedVersion {
    const choices = choicesOf(piece)
    return choices.find((v) => v.id === picked.value.get(piece.id)) ?? choices[0]!
  }
  const ownOf = (piece: SharedPiece) => addedFrom(piece, own.value)

  return {
    pieces,
    status,
    load,
    versionOf,
    choicesOf,
    pick: (piece: SharedPiece, version: string) =>
      (picked.value = new Map(picked.value).set(piece.id, version)),
    /** the picked score as the lists and the preview take a piece */
    guest: (piece: SharedPiece) => guestPiece({ piece, version: versionOf(piece) }),
    /** the piece of Shared a guest is a score of */
    pieceOf: (id: string) => byVersion.value.get(guestOf(id) ?? ''),
    /** the learner's own piece that came from this one */
    ownOf,
    /** at the end of its line: how hard its scores are */
    levels: (piece: SharedPiece) => levelRange(choicesOf(piece)),
    /** under its title in the player bar */
    line: (piece: SharedPiece) =>
      failed.value === piece.id
        ? 'It couldn’t be added. Check your connection.'
        : `${LEVELS[versionOf(piece).level]} · ${piece.composer}`,
    /** Opens a piece for practice: the learner's own when they have it, else
     * the picked score as it is in Shared. */
    open: (piece: SharedPiece, frame: string) =>
      openPage('practice', frame, {
        props: {
          pieceId: (ownOf(piece) ?? guestPiece({ piece, version: versionOf(piece) })).id,
          frame,
        },
      }),
    add: (piece: SharedPiece) => add(piece, versionOf(piece)),
    adding,
    failed,
  }
}
export type SharedBrowsing = ReturnType<typeof useShared>
