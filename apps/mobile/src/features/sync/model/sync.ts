// The phone's side of keeping the device and the account the same (core's
// keepSynced): the app in front of the learner, and the network coming back.
import { shallowRef, watch } from 'nativescript-vue'
import { Application, Connectivity } from '@nativescript/core'
import { keepSynced, type SyncStatus } from '@piano-staff/core'
import type { Adapters } from '@/shared/adapters'
import { editing } from '@/shared/lib/editing'
import { libraryChanges } from '@/shared/lib/library-changes'

const status = shallowRef<SyncStatus>({ is: 'off' })
export const useSyncStatus = () => status

let syncing: ReturnType<typeof keepSynced> | undefined

/** Syncs now. `join` adds a library synced with another account to this
 * one. */
export const syncNow = async (options?: { join?: boolean }) =>
  syncing?.syncNow(options)

/** Syncs on its own once the app shows. */
export function startSync(adapters: Pick<Adapters, 'account' | 'sync'>) {
  // the app shows first; only then is it known what it was launched with
  let showing = false
  let last: Promise<void> = Promise.resolve()
  const kept = (syncing = keepSynced(adapters, {
    status: (now) => (status.value = now),
    received: () => libraryChanges.value++,
    showing: () => showing,
    alone: (work) => (last = last.then(work)),
  }))
  Application.on(Application.suspendEvent, () => {
    showing = false
    kept.wake()
  })
  Application.on(Application.resumeEvent, () => {
    if (showing) return
    showing = true
    kept.wake()
  })
  Connectivity.startMonitoring((type) => {
    if (type !== Connectivity.connectionType.none) kept.online()
  })
  watch(editing, kept.hold)
  kept.start()
}
