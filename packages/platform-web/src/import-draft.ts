import type { DraftPage, ImportDraft } from '@piano-staff/core'
import { openAppDb } from './database'

/** ImportDraft in the app's IndexedDB database, beside the kept reading. */
export function indexedDbImportDraft(name = 'musical-sight'): ImportDraft {
  const db = () => openAppDb(name)
  return {
    async load() {
      const store = (await db()).transaction('readings').store
      const [pages, open] = (await Promise.all([store.get('draft'), store.get('draft-open')])) as [
        DraftPage[] | undefined,
        boolean | undefined,
      ]
      if (!pages?.length) return undefined
      try {
        // a browser that lost a stored image fails when it is read
        await Promise.all(pages.map((p) => p.blob.slice(0, 1).arrayBuffer()))
      } catch {
        return undefined
      }
      return { pages, open: open === true }
    },
    async keep(pages) {
      await (await db()).put('readings', pages, 'draft')
    },
    async setOpen(open) {
      await (await db()).put('readings', open, 'draft-open')
    },
    async remove() {
      const tx = (await db()).transaction('readings', 'readwrite')
      await Promise.all([tx.store.delete('draft'), tx.store.delete('draft-open'), tx.done])
    },
  }
}
