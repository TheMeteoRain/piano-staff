import 'fake-indexeddb/auto'
import { expect, it, vi } from 'vitest'
import { openAppDb } from '../src/database'

it('ends what a page still writes when the page goes away', async () => {
  const page = new EventTarget()
  vi.stubGlobal('addEventListener', page.addEventListener.bind(page))
  const db = await openAppDb('leaving')
  await db.put('files', new ArrayBuffer(1), 'kept')

  const tx = db.transaction('files', 'readwrite')
  const ended = expect(tx.done).rejects.toThrow()
  tx.store.put(new ArrayBuffer(1), 'unfinished').catch(() => undefined)
  page.dispatchEvent(new Event('pagehide'))
  await ended

  // nothing is left waiting, and what had finished stays
  expect(await db.getAllKeys('files')).toEqual(['kept'])
})
