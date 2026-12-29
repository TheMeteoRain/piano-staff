import 'fake-indexeddb/auto'
import { forceCloseDatabase } from 'fake-indexeddb'
import { deleteDB, openDB, unwrap } from 'idb'
import { expect, it, vi } from 'vitest'
import { openAppDb } from '../src/database'

it('ends what a page still writes when the page goes away', async () => {
  const page = new EventTarget()
  vi.stubGlobal('addEventListener', page.addEventListener.bind(page))
  const db = await openAppDb('leaving')
  await db.put('files', new ArrayBuffer(1), 'kept')

  const tx = db.transaction('files', 'readwrite')
  const ended = tx.done.catch((error: unknown) => error)
  tx.store.put(new ArrayBuffer(1), 'unfinished').catch(() => undefined)
  page.dispatchEvent(new Event('pagehide'))
  expect(await ended).toMatchObject({ name: 'AbortError' })

  // nothing is left waiting, and what had finished stays
  expect(await db.getAllKeys('files')).toEqual(['kept'])
})

it('opens again after the browser drops the connection', async () => {
  const db = await openAppDb('dropped')
  await db.put('files', new ArrayBuffer(1), 'kept')
  forceCloseDatabase(unwrap(db) as never)
  await vi.waitFor(async () =>
    expect(await (await openAppDb('dropped')).getAllKeys('files')).toEqual(['kept']),
  )
})

it('tries again after it failed to open', async () => {
  // a newer database than this version of the app opens
  const newer = await openDB('refused', 2)
  await expect(openAppDb('refused')).rejects.toMatchObject({ name: 'VersionError' })
  newer.close()
  await deleteDB('refused')
  await expect(openAppDb('refused')).resolves.toBeDefined()
})
