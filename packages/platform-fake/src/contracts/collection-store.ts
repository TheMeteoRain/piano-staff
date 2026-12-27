import { describe, expect, it } from 'vitest'
import {
  COLLECTION_SCHEMA_VERSION,
  NameTaken,
  type CollectionStore,
} from '@piano-staff/core'

/** Behaviour every CollectionStore adapter must share; run it in each
 * adapter's tests. */
export function collectionStoreContract(
  name: string,
  make: () => CollectionStore,
) {
  describe(`${name} meets the CollectionStore contract`, () => {
    it('adds a collection with a new id, timestamps, its pieces and the current schema', async () => {
      const store = make()
      const duets = await store.add(' Duets ', ['a', 'b', 'a'])
      expect(duets.id).toMatch(/^[0-9a-f-]{36}$/)
      expect(duets).toMatchObject({
        name: 'Duets',
        pieceIds: ['a', 'b'],
        deleted: false,
        schemaVersion: COLLECTION_SCHEMA_VERSION,
      })
      expect(await store.list()).toEqual([duets])
      expect((await store.add('Empty')).pieceIds).toEqual([])
    })

    it('keeps names unique, ignoring case', async () => {
      const store = make()
      const recital = await store.add('Recital in May')
      await expect(store.add('recital IN may')).rejects.toBeInstanceOf(NameTaken)
      const other = await store.add('Exam scores')
      await expect(
        store.update(other.id, { name: 'RECITAL in May' }),
      ).rejects.toBeInstanceOf(NameTaken)
      // a collection may keep its own name in another case
      expect((await store.update(recital.id, { name: 'Recital in may' })).name).toBe(
        'Recital in may',
      )
      expect(await store.list()).toHaveLength(2)
    })

    it('renames and sets the pieces, keeping the rest', async () => {
      const store = make()
      const c = await store.add('A', ['p1'])
      const renamed = await store.update(c.id, { name: 'B' })
      expect(renamed).toMatchObject({ id: c.id, name: 'B', pieceIds: ['p1'] })
      const filled = await store.update(c.id, { pieceIds: ['p1', 'p2'] })
      expect(filled).toMatchObject({ name: 'B', pieceIds: ['p1', 'p2'] })
      // when each was put in
      expect(filled.addedAt).toEqual({ p1: c.createdAt, p2: filled.updatedAt })
      expect(await store.list()).toEqual([filled])
    })

    it('stars and unstars a collection, keeping the time it was first starred', async () => {
      const store = make()
      const c = await store.add('Duets')
      expect(c.starredAt).toBeNull()
      const starred = await store.update(c.id, { starred: true })
      expect(starred.starredAt).toEqual(expect.any(String))
      expect((await store.update(c.id, { starred: true })).starredAt).toBe(
        starred.starredAt,
      )
      expect((await store.update(c.id, { name: 'Trios' })).starredAt).toBe(
        starred.starredAt,
      )
      expect((await store.update(c.id, { starred: false })).starredAt).toBeNull()
      expect((await store.list())[0]!.starredAt).toBeNull()
    })

    it('deletes a collection only, and its name can be used again', async () => {
      const store = make()
      const c = await store.add('Duets', ['p1'])
      await store.remove(c.id)
      expect(await store.list()).toEqual([])
      await expect(store.update(c.id, { name: 'X' })).rejects.toThrow()
      expect((await store.add('Duets')).pieceIds).toEqual([])
    })

    it('brings a deleted collection back as it was, changed later than the deletion', async () => {
      const store = make()
      const c = await store.add('Duets', ['p2', 'p1'])
      const starred = await store.update(c.id, { starred: true })
      const removed = (await store.remove(c.id))!
      expect(removed.deleted).toBe(true)
      expect(await store.remove(c.id)).toBeUndefined()
      const back = await store.restore(c.id)
      expect(back).toEqual({ ...starred, updatedAt: back.updatedAt })
      expect(removed.updatedAt > starred.updatedAt).toBe(true)
      expect(back.updatedAt > removed.updatedAt).toBe(true)
      expect(await store.list()).toEqual([back])
      expect(await store.restore(c.id)).toEqual(back)
      await expect(store.restore('missing')).rejects.toThrow()
    })

    it('a collection coming back gives way to one that took its name', async () => {
      const store = make()
      const c = await store.add('Duets')
      await store.remove(c.id)
      await store.add('duets')
      expect((await store.restore(c.id)).name).toBe('Duets (2)')
    })

    it('brings collections in from a backup: new, newer, deleted, and with a name in use', async () => {
      const store = make()
      const own = await store.add('Duets', ['p1'])
      const backup = {
        ...own,
        id: '00000000-0000-4000-8000-000000000002',
        name: 'duets',
        pieceIds: ['p2', 'p3'],
        starredAt: '2026-01-01T00:00:00.000Z',
        updatedAt: '2026-01-02T00:00:00.000Z',
      }
      const get = async (id: string) =>
        (await store.list()).find((c) => c.id === id)

      // the name is taken: both stay, told apart, and once is enough
      expect(await store.bringIn(backup)).toBe('added')
      expect(await get(backup.id)).toMatchObject({
        name: 'duets (2)',
        pieceIds: ['p2', 'p3'],
        starredAt: backup.starredAt,
      })
      expect(await store.bringIn(backup)).toBe('kept')
      expect((await store.list()).length).toBe(2)

      // the device's is newer, then the backup's
      expect(await store.bringIn({ ...own, name: 'Older', updatedAt: backup.updatedAt })).toBe('kept')
      const later = { ...own, name: 'Later', updatedAt: '2999-01-01T00:00:00.000Z' }
      expect(await store.bringIn(later)).toBe('updated')
      expect(await get(own.id)).toEqual(later)

      await store.remove(backup.id)
      expect(await store.bringIn({ ...backup, name: 'Trios' })).toBe('added')
      expect(await get(backup.id)).toMatchObject({ name: 'Trios', deleted: false })
    })
  })
}
