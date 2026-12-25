// The learner's collections (FEATURES.md › Organising the Library ›
// Collections), shared by the sidebar, the Collections screen, the Library
// and the New collection dialog: the list, read once and again after each change, and the changes
// themselves. A collection is made on its own (it then opens) or while
// adding pieces (they go straight in and the Library stays where it was).
import { effectScope, shallowRef, watch } from 'vue'
import {
  holds,
  withPieces,
  type Collection,
  type Piece,
} from '@piano-staff/core'
import type { Choice } from '@/shared/ui/choice'
import { useAdapters } from '@/shared/adapters'
import { libraryChanges } from '@/shared/lib/library-changes'

const list = shallowRef<Collection[]>([])
// whether the list has been read once
const loaded = shallowRef(false)
let read: Promise<void> | undefined

/** The pieces the New collection dialog puts in the collection it makes;
 * empty when it is made on its own. Undefined while the dialog is shut. */
const request = shallowRef<Piece[]>()
export const useNewCollectionRequest = () => request
/** Opens the New collection dialog, with the pieces going into it. */
export function openNewCollection(pieces: Piece[] = []) {
  request.value = pieces
}

export function useCollections() {
  const { collections: store } = useAdapters()
  const refresh = async () => {
    list.value = await store.list()
    loaded.value = true
  }
  if (!read) {
    read = refresh()
    // outside any component, so it outlives the first one that asks
    effectScope(true).run(() => watch(libraryChanges, refresh))
  }

  return {
    /** the collections, oldest first */
    list,
    loaded,
    refresh,
    async create(name: string, pieces: Piece[] = []) {
      const made = await store.add(name, pieces.map((p) => p.id))
      await refresh()
      return made
    },
    async rename(collection: Collection, name: string) {
      await store.update(collection.id, { name })
      await refresh()
    },
    /** Stars a collection (it lists under Collections in the sidebar and
     * rail) or unstars it. */
    async star(collection: Collection, on: boolean) {
      await store.update(collection.id, { starred: on })
      await refresh()
    },
    /** Puts its pieces in another order. */
    async arrange(collection: Collection, pieceIds: string[]) {
      await store.update(collection.id, { pieceIds })
      await refresh()
    },
    /** Puts the pieces in the collection, or takes them out. */
    async toggle(collection: Collection, pieces: Piece[], on: boolean) {
      const ids = pieces.map((p) => p.id)
      await store.update(collection.id, {
        pieceIds: withPieces(collection, ids, on),
      })
      await refresh()
    },
  }
}

/** The Add to collection checklist for some pieces: each collection, on
 * when it holds them all, mixed when some (a tap then adds them all), each
 * tap applied at once; then New collection…, which makes one with them in
 * it. */
export function collectionChoices(
  collections: Collection[],
  pieces: Piece[],
  toggle: (collection: Collection, pieces: Piece[], on: boolean) => unknown,
): Choice[] {
  const ids = pieces.map((p) => p.id)
  return [
    ...collections.map((c) => {
      const checked = holds(c, ids)
      return {
        label: c.name,
        checked,
        keepOpen: true,
        run: () => void toggle(c, pieces, checked !== true),
      }
    }),
    {
      label: 'New collection…',
      icon: 'plus' as const,
      group: collections.length > 0,
      run: () => openNewCollection(pieces),
    },
  ]
}
