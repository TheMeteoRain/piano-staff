import './style.css'

import { createApp } from 'vue'
import { createPinia } from 'pinia'
import { cleanUpDeleted } from '@piano-staff/core'

import App from './App.vue'
import { router } from './router'
import { startServiceWorker } from './pwa'
import { countPages, keepErrors, startReports } from './reports'
import { adaptersKey } from '@/shared/adapters'
import { adapters } from 'virtual:adapters'
import { startSync } from '@/features/sync'
import { reporting } from '@/shared/lib/reporting'
import { watchInstallPrompt } from '@/shared/lib/install-prompt'

async function main() {
  // the browser offers installing once, early; Settings shows it later
  if (import.meta.env.MODE !== 'tauri') watchInstallPrompt()
  const keptErrors = reporting ? keepErrors() : undefined
  countPages(router)
  const app = createApp(App)
  app.provide(adaptersKey, adapters)
  app.use(createPinia())
  // the desktop app has no service worker; Tauri bundles every file
  if (import.meta.env.MODE !== 'tauri') startServiceWorker(router)
  app.use(router)
  // the first route decides whether the shell shows the navigation; mounting
  // before its page loads would draw the sidebar on a full-screen route and
  // then take it away
  let reports: Promise<void> | undefined
  try {
    await router.isReady()
    app.mount('#app')
  } finally {
    if (keptErrors)
      reports = startReports(
        adapters.preferences,
        router,
        adapters.sendReports,
        keptErrors,
      )
  }
  // pieces deleted earlier, or in a tab closed while it offered Undo
  cleanUpDeleted(adapters).catch((error: unknown) =>
    console.warn('Could not clean up after deleting', error),
  )
  // its requests carry the reporter's trace numbers
  await reports
  startSync(adapters, () => router.currentRoute.value.name === 'edit-piece')
}

main()
