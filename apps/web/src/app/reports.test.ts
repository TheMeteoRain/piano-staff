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
