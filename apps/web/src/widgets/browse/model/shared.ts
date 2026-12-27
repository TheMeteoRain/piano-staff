// The scores of Shared in the browsing lists: the list, read once a visit,
// which score of a piece is picked, and adding one to the Library.
import { computed, ref, shallowRef, watch } from 'vue'
import { useRouter } from 'vue-router'
import {
  addedFrom,
  fitting,
  LEVELS,
  levelRange,
  sharedFacts,
  sourceOf,
  type Facets,
  type Piece,
  type SharedPiece,
  type SharedVersion,
} from '@piano-staff/core'
import { sharedMusic } from '@/entities/music'
import { offerUndo } from '@/features/move-stage'
import { useAdapters } from '@/shared/adapters'
import { libraryChanges } from '@/shared/lib/library-changes'
import type { BrowseItem } from './item'

const pieces = shallowRef<SharedPiece[]>([])
const status = ref<'idle' | 'loading' | 'ready' | 'failed'>('idle')

/** Puts a score of Shared in the learner's Backlog, with Undo in the toast. */
export function useAddShared() {
  const { shared, scores, countUsage } = useAdapters()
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
      countUsage('shared-added', LEVELS[version.level])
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
  const router = useRouter()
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
  // the pieces the learner has, by the id of the score they came from
  const owned = computed(() => {
    const byScore = new Map<string, Piece>()
    for (const p of own.value)
      if (typeof p.source === 'object' && 'shared' in p.source) byScore.set(p.source.shared, p)
    return byScore
  })
  const byId = computed(() => new Map(pieces.value.map((p) => [p.id, p])))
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

  const item = (piece: SharedPiece): BrowseItem => {
    const choices = choicesOf(piece)
    const has = piece.versions.some((v) => owned.value.has(v.id))
    return {
      id: `shared:${piece.id}`,
      title: piece.title,
      composer: piece.composer,
      music: sharedMusic(versionOf(piece), { shared }),
      status: has ? 'In library' : '',
      tags: [levelRange(choices)],
      checked: has,
      key: piece.keys?.[0],
      versions: choices.length,
      facts: (read) => sharedFacts(piece, versionOf(piece), read),
    }
  }
  /** the piece of Shared a list's item is, if it is one */
  const pieceOf = (id: string) =>
    id.startsWith('shared:') ? byId.value.get(id.slice('shared:'.length)) : undefined

  const ownOf = (piece: SharedPiece) => addedFrom(piece, own.value)

  return {
    pieces,
    status,
    load,
    item,
    pieceOf,
    versionOf,
    choicesOf,
    pick: (piece: SharedPiece, version: string) =>
      (picked.value = new Map(picked.value).set(piece.id, version)),
    /** the learner's own piece that came from this one */
    ownOf,
    /** Opens a piece for practice: the learner's own when they have it, else
     * the picked score as it is in Shared. */
    open(piece: SharedPiece) {
      const mine = ownOf(piece)
      void router.push(
        mine
          ? { name: 'practice-piece', params: { piece: mine.id } }
          : { name: 'practice-shared', params: { score: versionOf(piece).id } },
      )
    },
    add: (piece: SharedPiece) => add(piece, versionOf(piece)),
    adding,
    failed,
  }
}
export type SharedBrowsing = ReturnType<typeof useShared>
