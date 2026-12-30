import type { CountUsage, Preferences } from '@piano-staff/core'
import type { Router } from 'vue-router'
import { reporting } from '@/shared/lib/reporting'

// The reporter (telemetry.ts) is a third of the code the app starts with, so
// it loads after the first screen. What happens before that waits here.
type Telemetry = typeof import('./telemetry')
let loaded: (telemetry: Telemetry) => void
const telemetry = new Promise<Telemetry>((resolve) => (loaded = resolve))

/** Counts a use, in builds that report. */
export const countUsage: CountUsage = (name, detail) => {
  if (reporting) void telemetry.then((t) => t.countUsage(name, detail))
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

/** Loads the reporter and hands it what waited. */
export async function startReports(
  preferences: Preferences,
  router: Router,
  through: typeof fetch | undefined,
  keptErrors: () => Error[],
) {
  // an idle moment comes before the first screen is drawn, so by the clock
  await new Promise((resolve) => setTimeout(resolve, 1000))
  try {
    const t = await import('./telemetry')
    const errors = keptErrors()
    t.report(preferences, through, errors)
    t.reportSwitches(router)
    loaded(t)
  } catch {
    // no connection, or blocked: the app works without it
    keptErrors()
  }
}
