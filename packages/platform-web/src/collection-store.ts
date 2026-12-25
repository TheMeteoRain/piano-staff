import {
  changeTime,
  collectionNamed,
  collectionToKeep,
  freeName,
  NameTaken,
  newCollection,
  type Collection,
  type CollectionChanges,
  type CollectionStore,
} from '@piano-staff/core'
import { openAppDb } from './database'

/** CollectionStore in the app's IndexedDB database. Each change reads the
 * names in the same transaction it writes in, so two tabs can't make the
 * same name. */
export function indexedDbCollectionStore(name = 'musical-sight'): CollectionStore {
  const open = () => openAppDb(name)
  const oldestFirst = <T extends { createdAt: string }>(list: T[]) =>
    list.sort((a, b) => a.createdAt.localeCompare(b.createdAt))
  const taken = (title: string) =>
    new NameTaken(`There's already a collection called ${title.trim()}`)

  return {
    async list() {
      return oldestFirst(
        (await (await open()).getAll('collections')).filter((c) => !c.deleted),
      )
    },
    async add(title: string, pieceIds?: string[]) {
      const store = (await open()).transaction('collections', 'readwrite').store
      const live = (await store.getAll()).filter((c) => !c.deleted)
      if (collectionNamed(live, title)) throw taken(title)
      const collection = newCollection(title, pieceIds)
      await store.put(collection)
      return collection
    },
    async update(id: string, { name: title, pieceIds, starred }: CollectionChanges) {
      const store = (await open()).transaction('collections', 'readwrite').store
      const live = (await store.getAll()).filter((c) => !c.deleted)
      const collection = live.find((c) => c.id === id)
      if (!collection) throw new Error(`No collection ${id}`)
      if (title !== undefined && collectionNamed(live, title, id))
        throw taken(title)
      const at = new Date().toISOString()
      const updated = {
        ...collection,
        ...(title !== undefined && { name: title.trim() }),
        ...(pieceIds && { pieceIds: [...new Set(pieceIds)] }),
        ...(starred !== undefined && {
          starredAt: starred ? (collection.starredAt ?? at) : null,
        }),
        updatedAt: at,
      }
      await store.put(updated)
      return updated
    },
    async remove(id: string) {
      const store = (await open()).transaction('collections', 'readwrite').store
      const collection = await store.get(id)
      if (!collection || collection.deleted) return undefined
      const removed = {
        ...collection,
        deleted: true,
        updatedAt: changeTime(collection),
      }
      await store.put(removed)
      return removed
    },
    async restore(id: string) {
      const store = (await open()).transaction('collections', 'readwrite').store
      const all = await store.getAll()
      const collection = all.find((c) => c.id === id)
      if (!collection) throw new Error(`No collection ${id}`)
      if (!collection.deleted) return collection
      const restored = {
        ...collection,
        name: freeName(all.filter((c) => !c.deleted), collection),
        deleted: false,
        updatedAt: changeTime(collection),
      }
      await store.put(restored)
      return restored
    },
    async bringIn(backup: Collection) {
      const store = (await open()).transaction('collections', 'readwrite').store
      const { result, collection } = collectionToKeep(await store.getAll(), backup)
      if (collection) await store.put(collection)
      return result
    },
  }
}
