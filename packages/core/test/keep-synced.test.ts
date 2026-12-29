import { afterEach, beforeEach, expect, it, vi } from 'vitest'
import type { Account, AccountUser } from '../src/ports/account'
import type { SyncServer, SyncStore } from '../src/ports/sync'
import { keepSynced, type SyncStatus } from '../src/keep-synced'

const ada: AccountUser = { id: 'ada', email: 'ada@x.test', name: 'Ada' }

function setUp(user: AccountUser | null = ada) {
  let now = user
  let showing = true
  let changedHere = () => {}
  let signedIn = () => {}
  const lines: { changed: () => void; signal: AbortSignal }[] = []
  const statuses: SyncStatus['is'][] = []
  const changes = vi.fn(async (since: number) => ({
    records: [],
    seq: since,
    more: false,
  }))
  const account = {
    user: () => now,
    accessToken: async () => 'token',
    watch(listener: () => void) {
      signedIn = listener
      return () => {}
    },
  } as unknown as Account
  const store = {
    state: async () => ({ user: 'ada', seq: 0 }),
    saveState: async () => {},
    changed: async () => [],
    watch(listener: () => void) {
      changedHere = listener
      return () => {}
    },
  } as unknown as SyncStore
  const server = {
    changes,
    follow: (changed: () => void, signal: AbortSignal) =>
      new Promise<void>((_, reject) => {
        lines.push({ changed, signal })
        signal.addEventListener('abort', () => reject(new Error('over')))
      }),
  } as unknown as SyncServer
  let last: Promise<unknown> = Promise.resolve()
  const kept = keepSynced(
    { account, sync: { store, server } },
    {
      status: (s) => statuses.push(s.is),
      received: () => {},
      showing: () => showing,
      alone: (work) => {
        const done = last.then(work)
        last = done
        return done
      },
    },
  )
  return {
    ...kept,
    changes,
    lines,
    statuses,
    change: () => changedHere(),
    show(on: boolean) {
      showing = on
      kept.wake()
    },
    signIn(next: AccountUser | null) {
      now = next
      signedIn()
    },
  }
}
const settle = (ms = 0) => vi.advanceTimersByTimeAsync(ms)

beforeEach(() => void vi.useFakeTimers())
afterEach(() => void vi.useRealTimers())

it('syncs when it starts, after changes here and on a word from the backend', async () => {
  const s = setUp()
  s.start()
  await settle()
  expect(s.changes).toHaveBeenCalledTimes(1)
  expect(s.statuses).toEqual(['syncing', 'done'])
  // changes made together go together
  s.change()
  s.change()
  await settle(1000)
  expect(s.changes).toHaveBeenCalledTimes(2)
  s.lines[0]!.changed()
  await settle()
  expect(s.changes).toHaveBeenCalledTimes(3)
})

it('shows what a long sync brings while it runs, also when it breaks off', async () => {
  let stored = 0
  const shown: number[] = []
  const records = Array.from({ length: 50 }, (_, i) => ({
    kind: 'piece',
    id: `p${i}`,
    updatedAt: '',
    body: { piece: { scoreHash: `${i}` }, patches: [] },
  }))
  const account = {
    user: () => ada,
    accessToken: async () => 'token',
  } as unknown as Account
  const store = {
    state: async () => ({ user: 'ada', seq: 0 }),
    changed: async () => [],
    file: async () => undefined,
    apply: async () => !!++stored,
  } as unknown as SyncStore
  const server = {
    changes: async () => ({ records, seq: 1, more: true }),
    file: async () => {
      if (stored === 45) throw new Error('offline')
      await new Promise((done) => setTimeout(done, 100))
      return new ArrayBuffer(1)
    },
  } as unknown as SyncServer
  const warned = vi.spyOn(console, 'warn').mockImplementation(() => {})
  const kept = keepSynced(
    { account, sync: { store, server } },
    {
      status: () => {},
      received: () => shown.push(stored),
      showing: () => true,
      alone: (work) => work(),
    },
  )
  void kept.syncNow()
  await settle(10_000)
  expect(shown).toEqual([1, 21, 41, 45])
  expect(warned).toHaveBeenCalledOnce()
  warned.mockRestore()
})

it('rests while the app is out of sight or held, and catches up after', async () => {
  const s = setUp()
  s.start()
  await settle()
  s.show(false)
  expect(s.lines[0]!.signal.aborted).toBe(true)
  s.change()
  await settle(10 * 60_000)
  expect(s.changes).toHaveBeenCalledTimes(1)
  s.show(true)
  await settle()
  expect(s.changes).toHaveBeenCalledTimes(2)
  expect(s.lines).toHaveLength(2)

  s.hold(true)
  s.change()
  await settle(2000)
  expect(s.changes).toHaveBeenCalledTimes(2)
  s.hold(false)
  await settle()
  expect(s.changes).toHaveBeenCalledTimes(3)
})

it('does nothing signed out, begins on sign-in and hangs up on sign-out', async () => {
  const s = setUp(null)
  s.start()
  await settle()
  expect(s.changes).not.toHaveBeenCalled()
  expect(s.lines).toHaveLength(0)
  s.signIn(ada)
  await settle()
  expect(s.changes).toHaveBeenCalledTimes(1)
  expect(s.lines).toHaveLength(1)
  s.signIn(null)
  await settle()
  expect(s.lines[0]!.signal.aborted).toBe(true)
  expect(s.statuses.at(-1)).toBe('off')
})

it('says a sync failed and another account’s library is here', async () => {
  const warn = vi.spyOn(console, 'warn').mockImplementation(() => {})
  const s = setUp()
  s.changes.mockRejectedValueOnce(new Error('offline'))
  s.start()
  await settle()
  expect(s.statuses.at(-1)).toBe('failed')
  s.signIn({ ...ada, id: 'bob' })
  await settle()
  expect(s.statuses.at(-1)).toBe('other-account')
  await s.syncNow({ join: true })
  expect(s.statuses.at(-1)).toBe('done')
  warn.mockRestore()
})

it('sends nothing more when someone else signs in halfway, and marks nothing as synced', async () => {
  let user: AccountUser | null = ada
  const piece = (id: string) => ({ kind: 'piece', id, body: { piece: { id, scoreHash: id } } })
  const markSynced = vi.fn(async () => {})
  const state = vi.fn(async () => ({ user: 'ada', seq: 0 }))
  const push = vi.fn(async () => [])
  const putFile = vi.fn(async () => {
    user = { ...ada, id: 'bo' }
  })
  const statuses: SyncStatus['is'][] = []
  const { syncNow } = keepSynced(
    {
      account: { user: () => user, accessToken: async () => 'token' } as unknown as Account,
      sync: {
        store: {
          state,
          changed: async () => [piece('a'), piece('b')],
          file: async () => new ArrayBuffer(1),
          markSynced,
        } as unknown as SyncStore,
        server: { hasFile: async () => false, putFile, push } as unknown as SyncServer,
      },
    },
    {
      status: (s) => statuses.push(s.is),
      received: () => {},
      showing: () => true,
      alone: (work) => work(),
    },
  )
  await syncNow()
  expect(putFile).toHaveBeenCalledTimes(1)
  expect(push).not.toHaveBeenCalled()
  expect(markSynced).not.toHaveBeenCalled()
  // the next sync asks first, as the library is Ada's
  await syncNow()
  expect(statuses.at(-1)).toBe('other-account')
})
