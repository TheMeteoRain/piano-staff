import 'fake-indexeddb/auto'
import { expect, it, vi } from 'vitest'
import { deviceDataContract, memoryPreferences } from '@piano-staff/platform-fake'

/** The adapters as a page that just loaded has them: with connections of
 * its own. */
async function page(name: string) {
  vi.resetModules()
  const web = {
    ...(await import('../src/score-store')),
    ...(await import('../src/collection-store')),
    ...(await import('../src/drill-results')),
    ...(await import('../src/practice-records')),
    ...(await import('../src/reading-store')),
    ...(await import('../src/sync-store')),
    ...(await import('../src/device-data')),
  }
  return {
    scores: web.indexedDbScoreStore(name),
    collections: web.indexedDbCollectionStore(name),
    drillResults: web.indexedDbDrillResults(name),
    practice: web.indexedDbPracticeRecords(name),
    readings: web.indexedDbReadingStore(name),
    sync: web.indexedDbSyncStore(memoryPreferences(), name),
    data: web.indexedDbDeviceData(name),
  }
}

let n = 0
deviceDataContract('indexedDbDeviceData', () => {
  const name = `device-data-${n++}`
  let last: Awaited<ReturnType<typeof page>>
  return {
    data: { clear: () => last.data.clear(), restart: () => {} },
    open: async () => (last = await page(name)),
  }
})

it('another open tab writes nothing back, and sync starts afresh', async () => {
  const name = 'two-tabs'
  const [here, other] = [await page(name), await page(name)]
  const add = (tab: typeof here) =>
    tab.scores.add(Uint8Array.from([1]).buffer, { title: 'Old', composer: '', bars: '1', source: 'file' })
  await add(here)
  await add(other)
  await here.sync.saveState({ user: 'ada', seq: 7 })

  await here.data.clear()
  void add(other)
  void other.collections.add('Old')
  void add(here)
  await new Promise((done) => setTimeout(done, 30))
  const next = await page(name)
  expect(await next.scores.list()).toEqual([])
  expect(await next.collections.list()).toEqual([])
  expect(await next.sync.state()).toBeUndefined()
  expect(await next.sync.changed()).toEqual([])
})
