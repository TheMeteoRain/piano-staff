import type { AppUpdates, UpdateState } from '@piano-staff/core'
import { standIns } from '@/shared/lib/development-tools'

/** localStorage key of the development switch: a JSON UpdateState, shown as
 * the desktop app shows it. Restarting takes the switch out and reloads.
 * e2e/app-updates.spec.ts sets it. */
const FAKE_UPDATE_KEY = 'dev:fake-update'

/** Where stand-ins are allowed and with the switch set, an update in that state. */
export function switchedAppUpdates(): AppUpdates | undefined {
  if (!standIns) return undefined
  try {
    const stored = localStorage.getItem(FAKE_UPDATE_KEY)
    if (stored === null) return undefined
    const state = JSON.parse(stored) as UpdateState
    return {
      watch(onState) {
        onState(state)
        return () => {}
      },
      restart() {
        localStorage.removeItem(FAKE_UPDATE_KEY)
        location.reload()
      },
    }
  } catch {
    return undefined
  }
}
