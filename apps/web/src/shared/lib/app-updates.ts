import { shallowRef } from 'vue'
import type { UpdateState } from '@piano-staff/core'
import { useAdapters } from '@/shared/adapters'

const state = shallowRef<UpdateState>()
let watching = false

/** Where the desktop app is with its next version; undefined on the web and
 * in a copy that doesn't update itself. */
export function useAppUpdate() {
  const { updates } = useAdapters()
  if (updates && !watching) {
    watching = true
    updates.watch((now) => (state.value = now))
  }
  return { state, restart: () => updates?.restart() }
}
