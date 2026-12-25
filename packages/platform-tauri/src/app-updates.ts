import type { AppUpdates, UpdateState } from '@piano-staff/core'
import type { TauriBridge } from './midi-input'

/** The desktop app's updates (`src-tauri/src/updates.rs`), which get and
 * install new versions on their own. */
export function tauriAppUpdates(
  bridge: TauriBridge | undefined = (
    globalThis as { __TAURI__?: TauriBridge }
  ).__TAURI__,
): AppUpdates {
  return {
    watch(onState) {
      if (!bridge) return () => {}
      let stopped = false
      let changed = false
      const give = (state: UpdateState | undefined) => {
        if (!stopped) onState(state)
      }
      // listens first, so no change is missed while asking for the state now
      const listening = bridge.event.listen<UpdateState>(
        'update-state',
        ({ payload }) => {
          changed = true
          give(payload)
        },
      )
      void listening
        .then(() => bridge.core.invoke<UpdateState | null>('update_state'))
        .then((state) => {
          if (!changed) give(state ?? undefined)
        })
      return () => {
        stopped = true
        void listening.then((unlisten) => unlisten())
      }
    },
    restart: () => void bridge?.core.invoke('restart_to_update'),
  }
}
