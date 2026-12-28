import type { DraftPage, ImportDraft } from '@piano-staff/core'
import { openAppDb } from './database'
import { fromStored, toStored } from './stored-images'

/** ImportDraft in the app's IndexedDB database, beside the kept reading. */
export function indexedDbImportDraft(name = 'musical-sight'): ImportDraft {
  const db = () => openAppDb(name)
  return {
    async load() {
      const store = (await db()).transaction('readings').store
      const [stored, open, again] = (await Promise.all([
        store.get('draft'),
        store.get('draft-open'),
        store.get('draft-again'),
      ])) as [DraftPage[] | undefined, boolean | undefined, string | undefined]
      if (!stored?.length) return undefined
      const pages = fromStored(stored)
      try {
        // a browser that lost a stored image fails when it is read
        await Promise.all(pages.map((p) => p.blob.slice(0, 1).arrayBuffer()))
      } catch {
        return undefined
      }
      return { pages, open: open === true, ...(again && { again }) }
    },
    async keep(pages, again) {
      const stored = await toStored(pages)
      const tx = (await db()).transaction('readings', 'readwrite')
      await Promise.all([
        tx.store.put(stored, 'draft'),
        again ? tx.store.put(again, 'draft-again') : tx.store.delete('draft-again'),
        tx.done,
      ])
    },
    async setOpen(open) {
      await (await db()).put('readings', open, 'draft-open')
    },
    async remove() {
      const tx = (await db()).transaction('readings', 'readwrite')
      await Promise.all([tx.store.delete('draft'), tx.store.delete('draft-open'), tx.store.delete('draft-again'), tx.done])
    },
  }
}
