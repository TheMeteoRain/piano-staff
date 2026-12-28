import { expect, test as base, type Page } from '@playwright/test'
import { CoverageReport } from 'monocart-coverage-reports'
import { e2eCoverage } from './coverage-options'

// everything else as Playwright exports it
export * from '@playwright/test'

/** Playwright's test, which with E2E_COVERAGE=1 records the JavaScript
 * coverage of each Chromium page (WebKit has no coverage API). Helper guides
 * start turned off, so a guide never stands in a spec's way; a spec about
 * them sets `test.use({ guides: true })`. First steps start hidden, as their
 * messages take the place of others; `firstSteps: true` shows them. Developer › Device view starts on
 * Phone, so a phone-sized window is a phone, though it has a mouse; a spec
 * about narrow desktop windows sets `test.use({ deviceView: 'auto' })`. */
export const test = base.extend<{
  coverage: void
  guides: boolean
  firstSteps: boolean
  deviceView: 'auto' | 'phone'
}>({
  guides: [false, { option: true }],
  firstSteps: [false, { option: true }],
  deviceView: ['phone', { option: true }],
  page: async ({ page, guides, firstSteps, deviceView }, use) => {
    // only on a device with no choice stored yet, so turning them off in
    // Settings lasts over a reload
    await page.addInitScript((on) => {
      if (localStorage.getItem('preferences.tipsAndGuides') === null)
        localStorage.setItem('preferences.tipsAndGuides', String(on))
    }, guides)
    await page.addInitScript((on) => {
      // once per tab: the stored pieces come with it hidden
      if (sessionStorage.getItem('e2e:first-steps')) return
      sessionStorage.setItem('e2e:first-steps', 'set')
      localStorage.setItem('preferences.firstSteps', String(on))
    }, firstSteps)
    // once per tab, so a choice made on the Developer page lasts
    await page.addInitScript((view) => {
      if (sessionStorage.getItem('e2e:device-view')) return
      sessionStorage.setItem('e2e:device-view', view)
      localStorage.setItem('dev:device-view', view)
    }, deviceView)
    // nobody could answer the system's save dialog: files download instead
    await page.addInitScript(() => {
      delete (window as { showSaveFilePicker?: unknown }).showSaveFilePicker
    })
    await use(page)
  },
  coverage: [
    async ({ page, browserName }, use) => {
      if (!process.env.E2E_COVERAGE || browserName !== 'chromium') return use()
      await page.coverage.startJSCoverage({ resetOnNavigation: false })
      await use()
      const entries = await page.coverage.stopJSCoverage()
      // a test that never opened the app has none
      if (entries.length) await new CoverageReport(e2eCoverage).add(entries)
    },
    { auto: true },
  ],
})

/** Lets `ms` pass on the page's clock (`page.clock.install()` first) without
 * waiting for it, then a moment for what a timer started, like a read from
 * storage: for checks that nothing happens. */
export async function later(page: Page, ms: number) {
  await page.clock.fastForward(ms)
  await page.waitForTimeout(300)
}

/** Moves the page's clock on in small jumps until `check` passes. A jump runs
 * a timer once at most, so nothing that lasts longer than one is skipped. */
export const passUntil = (page: Page, check: () => Promise<void>) =>
  expect(async () => {
    await page.clock.fastForward(300)
    await check()
  }).toPass({ timeout: 60_000, intervals: [20] })
