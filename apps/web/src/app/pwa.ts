import { shallowRef, watch } from 'vue'
import type { Router } from 'vue-router'
import { registerSW } from 'virtual:pwa-register'
import type { AppUpdates, UpdateState } from '@piano-staff/core'

const HOUR_MS = 60 * 60 * 1000
/** the browser can keep the old version going for long after it is asked */
const RELOAD_ANYWAY_MS = 5000

const state = shallowRef<UpdateState>()
let registration: ServiceWorkerRegistration | undefined
// a new version took over, here or from another tab: this page runs the old one
let old = false
let restarting = false

/** The new version is in and waits until every tab of the app is closed, or
 * until the learner asks for it. */
async function announce() {
  let version: string | undefined
  try {
    const answer = await fetch('/version.json', { cache: 'no-store' })
    version = ((await answer.json()) as { version?: string }).version
  } catch {
    // offline by now: it is ready all the same
  }
  state.value = { kind: 'ready', version }
}

/** The web app's updates, which its service worker gets in the background. */
export const webAppUpdates: AppUpdates = {
  watch: (onState) => watch(state, onState, { immediate: true }),
  restart() {
    if (old || !registration?.waiting) return window.location.reload()
    restarting = true
    registration.waiting.postMessage({ type: 'SKIP_WAITING' })
    setTimeout(() => window.location.reload(), RELOAD_ANYWAY_MS)
  },
}

/** Registers the service worker and looks for new versions. */
export function startServiceWorker(router: Router) {
  registerSW({
    onRegisteredSW(_url, r) {
      registration = r
      if (!r) return
      const look = () => {
        // the first version has nothing to replace
        if (r.waiting && navigator.serviceWorker.controller) void announce()
      }
      look()
      r.addEventListener('updatefound', () =>
        r.installing?.addEventListener('statechange', look),
      )
      // Browsers only check on navigation: a long-open app checks every hour,
      // and one left in the background when it is looked at again
      const check = () => {
        if (r.installing || !navigator.onLine) return
        r.update().catch(() => undefined)
      }
      setInterval(check, HOUR_MS)
      document.addEventListener('visibilitychange', () => {
        if (document.visibilityState === 'visible') check()
      })
    },
    // reloading is up to the learner
    onNeedReload() {},
  })

  let controlled = !!navigator.serviceWorker?.controller
  navigator.serviceWorker?.addEventListener('controllerchange', () => {
    // not the first version taking its first page
    if (controlled) old = true
    controlled = true
    if (!old) return
    if (restarting) window.location.reload()
    else void announce()
  })
  // an old page not loaded yet is gone from the cache
  router.onError((_, to) => {
    if (old) window.location.assign(router.resolve(to).href)
  })
}
