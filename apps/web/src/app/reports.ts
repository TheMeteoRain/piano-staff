import type { CountUsage, Preferences } from '@piano-staff/core'
import type { Router } from 'vue-router'
import { reporting } from '@/shared/lib/reporting'

// The reporter (telemetry.ts) is a third of the code the app starts with, so
// it loads after the first screen, and only while the learner lets it
// (Settings › App › Help improve Musical Sight). What happens before that waits
// here.
let telemetry: typeof import('./telemetry') | undefined
/** the uses from before the reporter loaded; none are kept while it's off */
let waiting: Parameters<CountUsage>[] | undefined = []

/** Counts a use, in builds that report. */
export const countUsage: CountUsage = (...use) => {
  if (!reporting) return
  if (telemetry) telemetry.countUsage(...use)
  else waiting?.push(use)
}

/** Forgets the visit's number. */
export function forgetVisit() {
  for (const key of Object.keys(localStorage))
    if (key.startsWith('com.grafana.faro.')) localStorage.removeItem(key)
}

/** Counts each page of the navigation opened; what opens inside one (a
 * collection, a round) isn't another. */
export function countPages(router: Router) {
  let last: string | undefined
  router.afterEach(({ path }) => {
    const page = path.split('/')[1] || 'library'
    if (page !== last && PAGES.includes(page)) countUsage('page-opened', page)
    last = page
  })
}
const PAGES = [
  'library',
  'shared',
  'collections',
  'exercises',
  'progress',
  'profile',
  'settings',
]

/** Keeps the errors from now on. Vue writes its own to the console. The
 * function it gives stops that and returns them. */
export function keepErrors() {
  const kept: Error[] = []
  const keep = (error: unknown) =>
    kept.push(error instanceof Error ? error : new Error(String(error)))
  const thrown = (event: ErrorEvent) => keep(event.error ?? event.message)
  const rejected = (event: PromiseRejectionEvent) => keep(event.reason)
  const { error: write } = console
  console.error = (...written: unknown[]) => {
    keep(written.find((one) => one instanceof Error) ?? written.join(' '))
    write(...written)
  }
  addEventListener('error', thrown)
  addEventListener('unhandledrejection', rejected)
  return () => {
    console.error = write
    removeEventListener('error', thrown)
    removeEventListener('unhandledrejection', rejected)
    return kept
  }
}

/** Loads the reporter and hands it what waited. While the learner doesn't let
 * it, that is thrown away, and the reporter loads once they do. */
export async function startReports(
  preferences: Preferences,
  router: Router,
  through: typeof fetch | undefined,
  keptErrors: () => Error[],
) {
  const allowed = () => preferences.get('sendReports')
  const load = async () => {
    try {
      const loaded = await import('./telemetry')
      const errors = keptErrors()
      // turned off while it loaded
      if (!allowed()) errors.length = waiting!.length = 0
      loaded.report(preferences, through, errors)
      loaded.reportSwitches(router)
      telemetry = loaded
      for (const use of waiting!.splice(0)) loaded.countUsage(...use)
    } catch {
      // no connection, or blocked: the app works without it
      keptErrors()
      waiting = undefined
    }
  }
  // an idle moment comes before the first screen is drawn, so by the clock
  if (allowed()) await new Promise((resolve) => setTimeout(resolve, 1000))
  if (allowed()) return load()
  keptErrors().length = 0
  waiting = undefined
  forgetVisit()
  const stop = preferences.watch('sendReports', (on) => {
    if (!on) return
    stop()
    waiting = []
    void load()
  })
}
