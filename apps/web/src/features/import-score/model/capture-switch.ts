// The Developer page's switch for saving photo imports for training. It
// matters only with DEVELOPMENT_TOOLS on; release builds never capture.
import { developmentTools } from '@/shared/lib/development-tools'

const KEY = 'dev:import-capture'

/** Whether photo imports are captured: on by default on the dev server,
 * off by default in other development builds (the end-to-end tests). */
export function captureOn(): boolean {
  if (!developmentTools) return false
  try {
    const value = localStorage.getItem(KEY)
    return value === null ? import.meta.env.DEV : value === 'on'
  } catch {
    return false
  }
}

export function setCaptureOn(on: boolean) {
  try {
    localStorage.setItem(KEY, on ? 'on' : 'off')
  } catch {
    // storage refused: the switch stays as it was
  }
}
