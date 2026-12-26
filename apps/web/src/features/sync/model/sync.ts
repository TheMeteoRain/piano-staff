// The browser's side of keeping the device and the account the same (core's
// keepSynced): the window showing, the network coming back, and one tab at a
// time.
import { shallowRef, watch, type WatchSource } from 'vue'
import { keepSynced, type SyncStatus } from '@piano-staff/core'
import type { Adapters } from '@/shared/adapters'
import { libraryChanges } from '@/shared/lib/library-changes'

const status = shallowRef<SyncStatus>({ is: 'off' })
export const useSyncStatus = () => status

let syncing: ReturnType<typeof keepSynced> | undefined

/** Syncs now. `join` adds a library synced with another account to this
 * one. */
export const syncNow = async (options?: { join?: boolean }) =>
  syncing?.syncNow(options)

/** Syncs on its own from now on, but not while `paused`. */
export function startSync(
  adapters: Pick<Adapters, 'account' | 'sync'>,
  paused: WatchSource<boolean>,
) {
  const kept = (syncing = keepSynced(adapters, {
    status: (now) => (status.value = now),
    received: () => libraryChanges.value++,
    showing: () => document.visibilityState === 'visible',
    alone: (work) => navigator.locks.request('sync', work),
  }))
  addEventListener('online', kept.online)
  document.addEventListener('visibilitychange', kept.wake)
  watch(paused, kept.hold, { immediate: true })
  kept.start()
}
