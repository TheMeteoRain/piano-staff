import { NoRoom, type KeptPhoto, type ReadingStore } from '@piano-staff/core'
import { openAppDb, type KeptReadingRecord } from './database'
import { fromStored, toStored } from './stored-images'

/** Whether every photo can still be read back: a browser that lost a
 * stored file fails when it is read. */
async function readable(photos: KeptPhoto[] | undefined): Promise<boolean> {
  if (!photos?.length) return false
  try {
    await Promise.all(photos.map((p) => p.image.slice(0, 1).arrayBuffer()))
    return true
  } catch {
    return false
  }
}

/** ReadingStore in the app's IndexedDB database: the reading under one key
 * and its photos under another, so photos lost alone are told apart. */
export function indexedDbReadingStore(name = 'musical-sight'): ReadingStore {
  const db = () => openAppDb(name)
  return {
    async load() {
      const store = (await db()).transaction('readings').store
      const [record, photos] = (await Promise.all([store.get('reading'), store.get('photos')])) as [
        KeptReadingRecord | undefined,
        KeptPhoto[] | undefined,
      ]
      if (!record) return undefined
      const { version, ...reading } = fromStored(record)
      // a kept reading of a schema this build doesn't know is not picked up
      if (version !== 1) return undefined
      const images = fromStored(photos)
      return { ...reading, photos: (await readable(images)) ? images : undefined }
    },

    async keep(kept) {
      const { photos, ...reading } = await toStored(kept)
      await this.remove()
      const tx = (await db()).transaction('readings', 'readwrite')
      try {
        await Promise.all([
          tx.store.put(photos, 'photos'),
          tx.store.put({ ...reading, version: 1 }, 'reading'),
          tx.done,
        ])
      } catch (error) {
        if (error instanceof DOMException && error.name === 'QuotaExceededError')
          throw new NoRoom('There is no room to keep this reading', { cause: error })
        throw error
      }
    },

    async update(changes) {
      const stored = await toStored(changes)
      const tx = (await db()).transaction('readings', 'readwrite')
      const record = (await tx.store.get('reading')) as KeptReadingRecord | undefined
      if (record) await tx.store.put({ ...record, ...stored, version: 1 }, 'reading')
      await tx.done
    },

    async remove() {
      const tx = (await db()).transaction('readings', 'readwrite')
      await Promise.all([tx.store.delete('reading'), tx.store.delete('photos'), tx.done])
    },
  }
}
