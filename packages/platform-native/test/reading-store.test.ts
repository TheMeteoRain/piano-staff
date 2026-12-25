import { expect, it } from 'vitest'
import { keptReading, readingStoreContract } from '@piano-staff/platform-fake'
import { sqlReadingStore } from '../src/reading-store'
import { memoryVault } from './memory-vault'
import { sqlJsDatabase } from './sql-js'

readingStoreContract('sqlReadingStore', () => sqlReadingStore(sqlJsDatabase(), memoryVault()))

it('says the photos are gone when a file was cleared, and keeps the rest', async () => {
  const vault = memoryVault()
  const store = sqlReadingStore(sqlJsDatabase(), vault, (name) => `/kept/${name}`)
  await store.keep(keptReading())
  expect((await store.load())?.photos?.map((p) => p.path)).toEqual(['/kept/photo-0', '/kept/photo-1'])
  await vault.remove('photo-1')
  const loaded = await store.load()
  expect(loaded?.photos).toBeUndefined()
  expect(loaded?.lines).toEqual(keptReading().lines)
})

it('removes the photo files with the reading', async () => {
  const vault = memoryVault()
  const store = sqlReadingStore(sqlJsDatabase(), vault)
  await store.keep(keptReading())
  await store.remove()
  expect(await vault.exists('photo-0')).toBe(false)
})
