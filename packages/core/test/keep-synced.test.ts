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
