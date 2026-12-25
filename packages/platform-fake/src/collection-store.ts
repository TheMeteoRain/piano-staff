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

/** CollectionStore in memory. */
export function memoryCollectionStore(): CollectionStore {
  const collections = new Map<string, Collection>()
  const live = () => [...collections.values()].filter((c) => !c.deleted)
  // stored values are copies, as a database's are
  const copy = <T>(value: T): T => structuredClone(value)
  const save = (collection: Collection) => {
    collections.set(collection.id, collection)
    return copy(collection)
  }
  return {
    async list() {
      return copy(live())
    },
    async add(name: string, pieceIds?: string[]) {
      if (collectionNamed(live(), name))
        throw new NameTaken(`There's already a collection called ${name.trim()}`)
      return save(newCollection(name, pieceIds))
    },
    async update(id: string, { name, pieceIds, starred }: CollectionChanges) {
      const collection = collections.get(id)
      if (!collection || collection.deleted) throw new Error(`No collection ${id}`)
      if (name !== undefined && collectionNamed(live(), name, id))
        throw new NameTaken(`There's already a collection called ${name.trim()}`)
      return save({
        ...collection,
        ...(name !== undefined && { name: name.trim() }),
        ...(pieceIds && { pieceIds: [...new Set(pieceIds)] }),
        ...(starred !== undefined && {
          starredAt: starred ? (collection.starredAt ?? new Date().toISOString()) : null,
        }),
        updatedAt: new Date().toISOString(),
      })
    },
    async remove(id: string) {
      const collection = collections.get(id)
      if (!collection || collection.deleted) return undefined
      return save({
        ...collection,
        deleted: true,
        updatedAt: changeTime(collection),
      })
    },
    async restore(id: string) {
      const collection = collections.get(id)
      if (!collection) throw new Error(`No collection ${id}`)
      if (!collection.deleted) return copy(collection)
      return save({
        ...collection,
        name: freeName(live(), collection),
        deleted: false,
        updatedAt: changeTime(collection),
      })
    },
    async bringIn(backup: Collection) {
      const { result, collection } = collectionToKeep(
        [...collections.values()],
        backup,
      )
      if (collection) save(copy(collection))
      return result
    },
  }
}
