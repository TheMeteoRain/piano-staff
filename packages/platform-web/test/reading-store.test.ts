import 'fake-indexeddb/auto'
import { expect, it } from 'vitest'
import { keptReading, readingStoreContract } from '@piano-staff/platform-fake'
import { openAppDb } from '../src/database'
import { indexedDbReadingStore } from '../src/reading-store'

let n = 0
// a fresh database per test keeps them independent
readingStoreContract('indexedDbReadingStore', () => indexedDbReadingStore(`readings-${n++}`))

it('says the photos are gone when they were cleared, and keeps the rest', async () => {
  const store = indexedDbReadingStore('readings-cleared')
  await store.keep(keptReading())
  await (await openAppDb('readings-cleared')).delete('readings', 'photos')
  const loaded = await store.load()
  expect(loaded?.photos).toBeUndefined()
  expect(loaded?.lines).toEqual(keptReading().lines)
})

it('picks up nothing from a kept reading of a schema it does not know', async () => {
  const store = indexedDbReadingStore('readings-newer')
  await store.keep(keptReading())
  const db = await openAppDb('readings-newer')
  await db.put('readings', { version: 2 } as never, 'reading')
  expect(await store.load()).toBeUndefined()
})
