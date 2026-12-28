import { shallowRef } from 'vue'
import type { UpdateState } from '@piano-staff/core'
import { useAdapters } from '@/shared/adapters'

const state = shallowRef<UpdateState>()
let watching = false

/** Where the app is with its next version; undefined on the web until one is
 * ready, and in a copy that doesn't update itself. */
export function useAppUpdate() {
  const { updates } = useAdapters()
  if (updates && !watching) {
    watching = true
    updates.watch((now) => (state.value = now))
  }
  return { state, restart: () => updates?.restart() }
}
