// Keeps this device and the signed-in account the same: a sync when the app
// opens, on sign-in, when the network or the window comes back, and every
// few seconds while the window shows, which picks up changes made here and
// on other devices alike. One tab at a time syncs.
import { shallowRef, watch, type WatchSource } from 'vue'
import { OtherAccount, sync, type SyncResult } from '@piano-staff/core'
import type { Adapters } from '@/shared/adapters'
import { libraryChanges } from '@/shared/lib/library-changes'

const EVERY_MS = 15_000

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

/** Syncs now. `join` adds a library synced with another account to this
 * one. */
export async function syncNow(
  { account, sync: seam }: Syncing,
  { join = false } = {},
) {
  const user = account?.user()
  if (!seam || !user) {
    status.value = { is: 'off' }
    return
  }
  await navigator.locks.request('sync', { ifAvailable: true }, async (lock) => {
    if (!lock) return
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
  if (!adapters.account || !adapters.sync) return
  let held = false
  const run = () => {
    if (!held && document.visibilityState === 'visible') void syncNow(adapters)
  }
  adapters.account.watch(run)
  addEventListener('online', run)
  document.addEventListener('visibilitychange', run)
  setInterval(run, EVERY_MS)
  watch(
    paused,
    (now) => {
      held = now
      run()
    },
    { immediate: true },
  )
}
