import type { KeepAwake } from '@piano-staff/core'

/** The Screen Wake Lock API. The browser drops the lock when the page is
 * hidden, so it is taken again when the page shows while still held. Where
 * the API is missing (or refuses), the screen follows the system setting. */
export function wakeLockKeepAwake(): KeepAwake {
  let held = false
  let lock: WakeLockSentinel | undefined

  async function request() {
    if (!held || lock || !('wakeLock' in navigator)) return
    try {
      lock = await navigator.wakeLock.request('screen')
      lock.addEventListener('release', () => (lock = undefined))
      if (!held) await lock.release()
    } catch {
      // low battery or no user activation: keep playing without the lock
    }
  }
  document.addEventListener('visibilitychange', () => {
    if (document.visibilityState === 'visible') void request()
  })

  return {
    hold() {
      held = true
      void request()
    },
    release() {
      held = false
      void lock?.release()
    },
  }
}
