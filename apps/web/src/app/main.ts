import './style.css'

import { createApp } from 'vue'
import { createPinia } from 'pinia'
import { cleanUpDeleted } from '@piano-staff/core'
import {
  getWebInstrumentations,
  initializeFaro,
  NavigationInstrumentation,
} from '@grafana/faro-web-sdk'
import { TracingInstrumentation } from '@grafana/faro-web-tracing'

import App from './App.vue'
import { router } from './router'
import { PWAServiceWorkerPlugin } from './pwa'
import {
  batches,
  countPages,
  leaveOutLoadedFiles,
  reportsTo,
  reportSwitches,
  startCounting,
} from './telemetry'
import { adaptersKey } from '@/shared/adapters'
import { adapters } from 'virtual:adapters'
import { startSync } from '@/features/sync'
import { watchInstallPrompt } from '@/shared/lib/install-prompt'

interface VersionInfo {
  version: string
  sha: string
}

async function main() {
  // the browser offers installing once, early; Settings shows it later
  if (import.meta.env.MODE !== 'tauri') watchInstallPrompt()
  let versionInfo: VersionInfo = { version: 'unknown', sha: 'unknown' }
  try {
    const res = await fetch('/version.json')
    versionInfo = (await res.json()) as VersionInfo
  } catch (err) {
    console.warn('Failed to fetch version.json:', err)
  }

  if (
    import.meta.env.PROD &&
    import.meta.env.VITE_FARO_ACTIVE === 'true' &&
    versionInfo.version !== 'unknown'
  ) {
    const to = {
      url: import.meta.env.VITE_FARO_URL,
      through: adapters.sendReports,
    }
    const app = {
      name: import.meta.env.VITE_FARO_APP_NAME,
      version: versionInfo.version,
      environment: 'production',
      // the desktop app is this same build in a window
      namespace: import.meta.env.MODE === 'tauri' ? 'desktop' : 'web',
    }
    startCounting(app, to)
    initializeFaro({
      app,
      transports: reportsTo(to),
      batching: batches(to),
      beforeSend: leaveOutLoadedFiles,
      sessionTracking: { samplingRate: 1, persistent: true },
      instrumentations: [
        // its own reporter of page switches misses the router's
        ...getWebInstrumentations().filter(
          (one) => !(one instanceof NavigationInstrumentation),
        ),
        new TracingInstrumentation(),
      ],
    })
  }

  countPages(router)
  reportSwitches(router)
  const app = createApp(App)
  app.provide(adaptersKey, adapters)
  app.use(createPinia())
  // the desktop app has no service worker; Tauri bundles every file
  if (import.meta.env.MODE !== 'tauri') app.use(PWAServiceWorkerPlugin(router))
  app.use(router)
  // the first route decides whether the shell shows the navigation; mounting
  // before its page loads would draw the sidebar on a full-screen route and
  // then take it away
  await router.isReady()
  app.mount('#app')
  // pieces deleted earlier, or in a tab closed while it offered Undo
  cleanUpDeleted(adapters).catch((error: unknown) =>
    console.warn('Could not clean up after deleting', error),
  )
  startSync(adapters, () => router.currentRoute.value.name === 'edit-piece')
}

main()
