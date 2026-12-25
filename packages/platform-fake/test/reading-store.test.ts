import { expect, it } from 'vitest'
import { NoRoom } from '@piano-staff/core'
import { keptReading, memoryReadingStore, readingStoreContract } from '../src'

readingStoreContract('memoryReadingStore', () => memoryReadingStore())

it('keeps nothing when there is no room', async () => {
  const store = memoryReadingStore({ room: false })
  await expect(store.keep(keptReading())).rejects.toBeInstanceOf(NoRoom)
  expect(await store.load()).toBeUndefined()
})
