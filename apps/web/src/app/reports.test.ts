import { afterEach, expect, it, vi } from 'vitest'
import { memoryPreferences } from '@piano-staff/platform-fake'
import { createMemoryHistory, createRouter } from 'vue-router'

// the real one starts only in a browser
const telemetry = vi.hoisted(() => ({
  countUsage: vi.fn(),
  report: vi.fn(),
  reportSwitches: vi.fn(),
}))
vi.mock('./telemetry', () => telemetry)

afterEach(() => {
  vi.useRealTimers()
  vi.resetModules()
  vi.clearAllMocks()
  vi.unstubAllEnvs()
  vi.unstubAllGlobals()
})

it('reports the errors and uses from before the reporter loaded', async () => {
  vi.stubEnv('VITE_FARO_ACTIVE', 'true')
  const page = new EventTarget()
  vi.stubGlobal('addEventListener', page.addEventListener.bind(page))
  vi.stubGlobal('removeEventListener', page.removeEventListener.bind(page))
  const write = vi.spyOn(console, 'error').mockImplementation(() => {})
  vi.useFakeTimers()
  const { countUsage, keepErrors, startReports } = await import('./reports')
  const kept = keepErrors()
  page.dispatchEvent(
    Object.assign(new Event('error'), { error: new Error('thrown') }),
  )
  page.dispatchEvent(
    Object.assign(new Event('unhandledrejection'), { reason: 'rejected' }),
  )
  console.error('Vue:', new Error('drawn'))
  countUsage('page-opened', 'library')
  expect(write).toHaveBeenCalledOnce()

  const router = createRouter({ history: createMemoryHistory(), routes: [] })
  const started = startReports(memoryPreferences(), router, undefined, kept)
  expect(telemetry.report).not.toHaveBeenCalled()
  await vi.advanceTimersByTimeAsync(1000)
  await started

  const errors: Error[] = telemetry.report.mock.calls[0]![2]
  expect(errors.map((e) => e.message)).toEqual(['thrown', 'rejected', 'drawn'])
  expect(telemetry.countUsage.mock.calls).toEqual([['page-opened', 'library']])
  // the reporter keeps the later ones itself
  console.error('later')
  expect(errors).toHaveLength(3)
})

it('loads the reporter only once Help improve Musical Sight is on', async () => {
  vi.stubEnv('VITE_FARO_ACTIVE', 'true')
  vi.stubGlobal('addEventListener', vi.fn())
  vi.stubGlobal('removeEventListener', vi.fn())
  const kept: Record<string, unknown> = {
    'com.grafana.faro.session': 'visit',
    'preferences.theme': 'dark',
  }
  Object.defineProperty(kept, 'removeItem', {
    value: (key: string) => delete kept[key],
  })
  vi.stubGlobal('localStorage', kept)
  vi.spyOn(console, 'error').mockImplementation(() => {})
  vi.useFakeTimers()
  const loaded = vi.fn(() => telemetry)
  vi.doMock('./telemetry', loaded)
  const { countUsage, keepErrors, startReports } = await import('./reports')
  const errors = keepErrors()
  console.error(new Error('while it is off'))
  countUsage('page-opened', 'library')
  const preferences = memoryPreferences()
  preferences.set('sendReports', false)
  const router = createRouter({ history: createMemoryHistory(), routes: [] })
  // what waits for the reporter, such as sync, goes on at once
  await startReports(preferences, router, undefined, errors)
  countUsage('page-opened', 'shared')
  await vi.advanceTimersByTimeAsync(5000)
  expect(loaded).not.toHaveBeenCalled()
  expect(Object.keys(kept)).toEqual(['preferences.theme'])

  preferences.set('sendReports', true)
  countUsage('page-opened', 'settings')
  await vi.waitFor(() => expect(telemetry.countUsage).toHaveBeenCalled())
  expect(loaded).toHaveBeenCalledOnce()
  expect(telemetry.report.mock.calls[0]![2]).toEqual([])
  expect(telemetry.countUsage.mock.calls).toEqual([['page-opened', 'settings']])
})
