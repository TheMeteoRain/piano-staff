import type { Account } from './ports/account'
import type { SyncServer, SyncStore } from './ports/sync'
import { OtherAccount, sync, type SyncResult } from './sync'

/** in case a word from the backend got lost */
const EVERY_MS = 5 * 60_000
/** changes made together go together */
const SETTLE_MS = 1000
/** between showing what a long sync has brought so far */
const SHOW_MS = 2000
/** between tries to connect: longer each time it fails, up to the last */
const RETRY_MS = [1000, 60_000] as const

export type SyncStatus =
  | { is: 'off' }
  | { is: 'syncing' }
  | { is: 'done'; at: Date; last: SyncResult }
  | { is: 'failed' }
  /** the device's library was synced with another account */
  | { is: 'other-account' }

export interface Syncing {
  account?: Account
  sync?: { store: SyncStore; server: SyncServer }
}

export interface SyncOptions {
  /** called with each new status */
  status(now: SyncStatus): void
  /** called when a sync has changed this device's records: now and then
   * while it runs, and at its end, also when it breaks off */
  received(): void
  /** whether the learner has the app in front of them */
  showing(): boolean
  /** runs `work` alone, once what was given before is done */
  alone(work: () => Promise<void>): Promise<void>
}

/** The backend for as long as `user` is signed in: when they sign out, or
 * someone else signs in, halfway through a sync, nothing more is sent and
 * what came back is not used. */
function asUser(account: Account, server: SyncServer, user: string): SyncServer {
  const only =
    <A extends unknown[], R>(ask: (...args: A) => Promise<R>) =>
    async (...args: A) => {
      // takes over a sign-in from another tab
      await account.accessToken()
      if (account.user()?.id !== user) throw new AccountChanged()
      const answer = await ask(...args)
      if (account.user()?.id !== user) throw new AccountChanged()
      return answer
    }
  return {
    changes: only(server.changes),
    push: only(server.push),
    follow: server.follow,
    hasFile: only(server.hasFile),
    file: only(server.file),
    putFile: only(server.putFile),
  }
}

/** The account changed during a sync; the next one starts by itself. */
class AccountChanged extends Error {
  override name = 'AccountChanged'
}

/** Keeps this device and the signed-in account the same: a sync when the app
 * opens, on sign-in, when the network or the app comes back, a moment after
 * a change here, and when the backend says that another device changed
 * something, over a connection kept while the app shows. */
export function keepSynced(
  { account, sync: seam }: Syncing,
  options: SyncOptions,
) {
  let last: SyncStatus = { is: 'off' }
  const tell = (now: SyncStatus) => options.status((last = now))

  // a sync waits for the one running, and brings what changed since too
  let waiting = false
  /** Syncs now. `join` adds a library synced with another account to this
   * one. */
  async function syncNow({ join = false } = {}) {
    if (waiting && !join) return
    waiting = true
    await options.alone(async () => {
      waiting = false
      const user = account?.user()
      if (!seam || !user) return tell({ is: 'off' })
      if (last.is !== 'done') tell({ is: 'syncing' })
      let shownAt = 0
      let unseen = false
      const show = () => {
        unseen = false
        shownAt = Date.now()
        options.received()
      }
      const received = () => {
        unseen = true
        if (Date.now() - shownAt >= SHOW_MS) show()
      }
      try {
        const server = asUser(account!, seam.server, user.id)
        const result = await sync(seam.store, server, user.id, {
          join,
          received,
        }).finally(() => {
          if (unseen) show()
        })
        tell({ is: 'done', at: new Date(), last: result })
      } catch (error) {
        if (error instanceof AccountChanged) return run()
        const other = error instanceof OtherAccount
        tell({ is: other ? 'other-account' : 'failed' })
        // offline or signed out is expected; anything else is a fault
        if (!other) console.warn('Sync failed', error)
      }
    })
  }

  let started = false
  let held = false
  const showing = () => started && !held && options.showing()
  const run = () => {
    if (showing()) void syncNow()
  }

  let line: AbortController | undefined
  function hangUp() {
    line?.abort()
    line = undefined
  }
  async function listen() {
    if (!seam || !showing() || !account?.user()) return hangUp()
    if (line) return
    const { signal } = (line = new AbortController())
    let wait: number = RETRY_MS[0]
    while (!signal.aborted) {
      const since = Date.now()
      // offline is expected
      await seam.server.follow(run, signal).catch(() => {})
      if (Date.now() - since > RETRY_MS[1]) wait = RETRY_MS[0]
      await new Promise((resolve) => setTimeout(resolve, wait))
      wait = Math.min(wait * 2, RETRY_MS[1])
    }
  }
  /** The app came back to the learner, or left them. */
  function wake() {
    run()
    void listen()
  }
  /** The network came back: connects at once, not at the next try. */
  function online() {
    hangUp()
    wake()
  }

  return {
    syncNow,
    wake,
    online,
    /** No sync while held: the score editor saves on top of the version it
     * opened, which must not change under it. */
    hold(now: boolean) {
      held = now
      wake()
    },
    /** Syncs on its own from now on. */
    start() {
      if (!account || !seam || started) return
      started = true
      let settling: ReturnType<typeof setTimeout> | undefined
      seam.store.watch(() => {
        clearTimeout(settling)
        settling = setTimeout(run, SETTLE_MS)
      })
      account.watch(online)
      setInterval(run, EVERY_MS)
      wake()
    },
  }
}
