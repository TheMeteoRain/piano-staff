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
import type { SqlDatabase } from './score-store'

/** CollectionStore in SQL, each collection as a JSON row so it has the same
 * shape as on web. The app is the database's only writer, so names are
 * checked against the rows read just before. */
export function sqlCollectionStore(db: SqlDatabase): CollectionStore {
  let ready: Promise<unknown> | undefined
  const open = () =>
    (ready ??= db.execute(
      'CREATE TABLE IF NOT EXISTS collections (id TEXT PRIMARY KEY, created_at TEXT NOT NULL, record TEXT NOT NULL)',
    ))
  const all = async () => {
    await open()
    const rows = await db.select(
      'SELECT record FROM collections ORDER BY created_at, rowid',
    )
    return rows.map((row) => JSON.parse(row.record as string) as Collection)
  }
  const live = async () => (await all()).filter((c) => !c.deleted)
  const save = async (collection: Collection) => {
    await db.execute(
      'INSERT OR REPLACE INTO collections (id, created_at, record) VALUES (?, ?, ?)',
      [collection.id, collection.createdAt, JSON.stringify(collection)],
    )
    return collection
  }
  const taken = (name: string) =>
    new NameTaken(`There's already a collection called ${name.trim()}`)

  return {
    list: live,
    async add(name: string, pieceIds?: string[]) {
      if (collectionNamed(await live(), name)) throw taken(name)
      return save(newCollection(name, pieceIds))
    },
    async update(id: string, { name, pieceIds, starred }: CollectionChanges) {
      const others = await live()
      const collection = others.find((c) => c.id === id)
      if (!collection) throw new Error(`No collection ${id}`)
      if (name !== undefined && collectionNamed(others, name, id)) throw taken(name)
      const at = new Date().toISOString()
      return save({
        ...collection,
        ...(name !== undefined && { name: name.trim() }),
        ...(pieceIds && { pieceIds: [...new Set(pieceIds)] }),
        ...(starred !== undefined && {
          starredAt: starred ? (collection.starredAt ?? at) : null,
        }),
        updatedAt: at,
      })
    },
    async remove(id: string) {
      const collection = (await live()).find((c) => c.id === id)
      return (
        collection &&
        save({
          ...collection,
          deleted: true,
          updatedAt: changeTime(collection),
        })
      )
    },
    async restore(id: string) {
      const stored = await all()
      const collection = stored.find((c) => c.id === id)
      if (!collection) throw new Error(`No collection ${id}`)
      if (!collection.deleted) return collection
      return save({
        ...collection,
        name: freeName(stored.filter((c) => !c.deleted), collection),
        deleted: false,
        updatedAt: changeTime(collection),
      })
    },
    async bringIn(backup: Collection) {
      const { result, collection } = collectionToKeep(await all(), backup)
      if (collection) await save(collection)
      return result
    },
  }
}
