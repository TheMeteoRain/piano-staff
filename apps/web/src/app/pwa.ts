import { ref, type App, type InjectionKey, type Ref } from 'vue'
import type { Router } from 'vue-router'
import { useRegisterSW } from 'virtual:pwa-register/vue'

export const pwaKey: InjectionKey<PWAPluginInjectReturnType> = Symbol('pwa')

export type PWAPluginInjectReturnType = ReturnType<typeof useRegisterSW> & {
  registration: Ref<ServiceWorkerRegistration | undefined>
}

/** pages where a reload would cost the learner something: music playing, a
 * drill half done, unsaved edits */
const BUSY = new Set<unknown>([
  'practice-piece',
  'practice-shared',
  'edit-piece',
  'game',
  'flash-cards',
])
/** what the page left behind is saved by then */
const SETTLE_MS = 1000
/** a reload this soon after the page came still belongs to going there */
const SOON_MS = 2000

/** The service worker. A new version of the app waits, and takes over a moment
 * after the learner goes to a page where nothing is lost by reloading. */
export function PWAServiceWorkerPlugin(router: Router) {
  const registration = ref<ServiceWorkerRegistration | undefined>(undefined)
  const state = useRegisterSW({
    onRegisteredSW(swUrl, r) {
      registration.value = r
      if (!r) return
      // Browsers only check for a new service worker on navigation, so a
      // long-open session could sit on an old version. Poll hourly (skipping
      // when offline or an update is already in flight).
      const ONE_HOUR = 60 * 60 * 1000
      setInterval(() => {
        if (r.installing || !navigator.onLine) return
        r.update()
      }, ONE_HOUR)
    },
    onOfflineReady() {
      // called when sw installed
      console.log('onOfflineReady')
    },
    // taking over is up to the code below
    onNeedReload() {},
  })

  // when this tab let the new version take over, which can take the browser
  // minutes: by then the learner may be in a drill again
  let asked = -Infinity
  // another tab let the new version take over: this one runs the old pages
  let old = false
  let controlled = !!navigator.serviceWorker?.controller
  navigator.serviceWorker?.addEventListener('controllerchange', () => {
    // not the first version taking its first page
    if (controlled) old = true
    controlled = true
    if (old && performance.now() - asked < SOON_MS) window.location.reload()
  })
  let settling: ReturnType<typeof setTimeout> | undefined
  router.afterEach((to) => {
    clearTimeout(settling)
    if (BUSY.has(to.name)) return
    settling = setTimeout(() => {
      if (old) return window.location.reload()
      const { waiting } = registration.value ?? {}
      if (!waiting) return
      asked = performance.now()
      waiting.postMessage({ type: 'SKIP_WAITING' })
    }, SETTLE_MS)
  })
  // an old page not loaded yet is gone from the cache
  router.onError((_, to) => {
    if (old) window.location.assign(router.resolve(to).href)
  })

  return {
    install(app: App) {
      app.provide(pwaKey, { ...state, registration })
    },
  }
}
