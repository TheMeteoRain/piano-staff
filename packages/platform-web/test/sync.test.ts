import 'fake-indexeddb/auto'
import { expect, it, vi } from 'vitest'
import { syncStoreContract } from '@piano-staff/platform-fake'
import { indexedDbCollectionStore } from '../src/collection-store'
import { indexedDbPracticeRecords } from '../src/practice-records'
import { indexedDbScoreStore } from '../src/score-store'
import { localStoragePreferences } from '../src/preferences'
import { httpSyncServer } from '../src/sync-server'
import { indexedDbSyncStore } from '../src/sync-store'

let n = 0
syncStoreContract('indexedDbSyncStore', () => {
  const name = `device-${n++}`
  const preferences = localStoragePreferences(() => undefined as never)
  return {
    store: indexedDbSyncStore(preferences, name),
    preferences,
    scores: indexedDbScoreStore(name),
    collections: indexedDbCollectionStore(name),
    practice: indexedDbPracticeRecords(name),
  }
})

it('hears from the backend that something changed', async () => {
  let write!: ReadableStreamDefaultController<Uint8Array>
  const body = new ReadableStream<Uint8Array>({ start: (c) => void (write = c) })
  const asked = vi.spyOn(globalThis, 'fetch').mockResolvedValue(new Response(body))
  let told = 0
  const following = httpSyncServer({ api: 'https://api.test' }, {
    accessToken: async () => 'token',
  }).follow(() => told++, new AbortController().signal)
  await vi.waitFor(() => expect(told).toBe(1))
  expect(asked.mock.calls[0]).toMatchObject([
    'https://api.test/v1/changes/live',
    { headers: { authorization: 'Bearer token' } },
  ])
  const say = (text: string) => write.enqueue(new TextEncoder().encode(text))
  say(':\n\n')
  // an event may come in pieces
  say('data: cha')
  say('nged\n\n')
  await vi.waitFor(() => expect(told).toBe(2))
  write.close()
  await following
  asked.mockRestore()
})
