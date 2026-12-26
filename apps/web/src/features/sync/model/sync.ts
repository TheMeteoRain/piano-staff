// Keeps this device and the signed-in account the same: a sync when the app
// opens, on sign-in, when the network or the window comes back, a moment
// after a change here, and when the backend says that another device changed
// something, over a connection kept while the window shows. One tab at a
// time syncs.
import { shallowRef, watch, type WatchSource } from 'vue'
import { OtherAccount, sync, type SyncResult } from '@piano-staff/core'
import type { Adapters } from '@/shared/adapters'
import { libraryChanges } from '@/shared/lib/library-changes'

/** in case a word from the backend got lost */
const EVERY_MS = 5 * 60_000
/** changes made together go together */
const SETTLE_MS = 1000
/** between tries to connect: longer each time it fails, up to the last */
const RETRY_MS = [1000, 60_000] as const

export type SyncStatus =
  | { is: 'off' }
  | { is: 'syncing' }
  | { is: 'done'; at: Date; last: SyncResult }
  | { is: 'failed' }
  /** the device's library was synced with another account */
  | { is: 'other-account' }

const status = shallowRef<SyncStatus>({ is: 'off' })
export const useSyncStatus = () => status

type Syncing = Pick<Adapters, 'account' | 'sync'>

/** a sync waits for the one running, and brings what changed since too */
let waiting = false

/** Syncs now. `join` adds a library synced with another account to this
 * one. */
export async function syncNow(
  { account, sync: seam }: Syncing,
  { join = false } = {},
) {
  if (waiting && !join) return
  waiting = true
  await navigator.locks.request('sync', async () => {
    waiting = false
    const user = account?.user()
    if (!seam || !user) {
      status.value = { is: 'off' }
      return
    }
    if (status.value.is !== 'done') status.value = { is: 'syncing' }
    try {
      const last = await sync(seam.store, seam.server, user.id, { join })
      if (last.received) libraryChanges.value++
      status.value = { is: 'done', at: new Date(), last }
    } catch (error) {
      status.value = {
        is: error instanceof OtherAccount ? 'other-account' : 'failed',
      }
      // offline or signed out is expected; anything else is a fault
      if (!(error instanceof OtherAccount)) console.warn('Sync failed', error)
    }
  })
}

/** Syncs on its own from now on, but not while `paused`: the score editor
 * saves on top of the version it opened, which must not change under it. */
export function startSync(adapters: Syncing, paused: WatchSource<boolean>) {
  const { account, sync: seam } = adapters
  if (!account || !seam) return
  let held = false
  const showing = () => !held && document.visibilityState === 'visible'
  const run = () => {
    if (showing()) void syncNow(adapters)
  }

  let line: AbortController | undefined
  async function listen() {
    if (!showing() || !account!.user()) {
      line?.abort()
      line = undefined
      return
    }
    if (line) return
    const { signal } = (line = new AbortController())
    let wait: number = RETRY_MS[0]
    while (!signal.aborted) {
      const since = Date.now()
      // offline is expected
      await seam!.server.follow(run, signal).catch(() => {})
      if (Date.now() - since > RETRY_MS[1]) wait = RETRY_MS[0]
      await new Promise((resolve) => setTimeout(resolve, wait))
      wait = Math.min(wait * 2, RETRY_MS[1])
    }
  }
  const wake = () => {
    run()
    void listen()
  }
  // connects at once, instead of at the next try
  const online = () => {
    line?.abort()
    line = undefined
    wake()
  }

  let settling: ReturnType<typeof setTimeout> | undefined
  seam.store.watch(() => {
    clearTimeout(settling)
    settling = setTimeout(run, SETTLE_MS)
  })
  account.watch(online)
  addEventListener('online', online)
  document.addEventListener('visibilitychange', wake)
  setInterval(run, EVERY_MS)
  watch(
    paused,
    (now) => {
      held = now
      wake()
    },
    { immediate: true },
  )
}
