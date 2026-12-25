// Files in the desktop app: a score the app is opened with is offered for
// import, an export lands in the Downloads folder, and printing is allowed.
import { existsSync, statSync } from 'node:fs'
import { join } from 'node:path'
import { fileURLToPath } from 'node:url'
import { test } from 'node:test'
import assert from 'node:assert/strict'
import { useApp } from './app.ts'

const app = useApp([
  fileURLToPath(
    new URL(
      '../../../packages/engine/test/fixtures/brahms-op19-2-scheiden-und-meiden.mxl',
      import.meta.url,
    ),
  ),
])
const bodyText = () =>
  app.browser.execute(() => document.body.innerText) as Promise<string>

test('opened with a score, it offers to import it', async () => {
  const { browser } = app
  const add = await browser.$('aria/Add to library')
  await add.waitForDisplayed({ timeout: 30_000 })
  assert.match(await bodyText(), /brahms-op19-2-scheiden-und-meiden\.mxl/)
  await add.click()
  await browser
    .$('aria/Start practising')
    .waitForDisplayed({ timeout: 30_000 })
})

test('an export is saved to Downloads', async () => {
  const { browser } = app
  // by keyboard: WebKitWebDriver takes the menu's button for covered
  await browser.execute(() =>
    document
      .querySelector<HTMLElement>(
        'button[aria-label="More for Scheiden und Meiden"]',
      )!
      .focus(),
  )
  await browser.keys('Enter')
  const item = await browser.$(
    '//*[@role="menuitem"][contains(., "Export")]',
  )
  await item.waitForExist({ timeout: 5000 })
  await item.click()
  const download = await browser.$(
    '//*[@role="dialog"]//button[normalize-space()="Download"]',
  )
  await download.waitForClickable({ timeout: 10_000 })
  await download.click()
  const file = join(app.downloads, 'Scheiden und Meiden.pdf')
  await browser.waitUntil(
    async () => existsSync(file) && statSync(file).size > 1000,
    { timeout: 60_000, timeoutMsg: `nothing was saved as ${file}` },
  )
})

// the print dialog is the system's, so the test asks only that the call is
// let through: Tauri refuses it without its permission
test('printing a score is allowed', async () => {
  const { browser } = app
  const answer = await browser.execute(async () => {
    const { invoke } = (
      window as unknown as {
        __TAURI_INTERNALS__: { invoke(c: string, a: object): Promise<unknown> }
      }
    ).__TAURI_INTERNALS__
    // another window's name: allowed, it isn't found; not allowed, it is
    // refused before that
    return invoke('plugin:webview|print', { label: 'none' }).then(
      () => 'printed',
      (error) => String(error),
    )
  })
  assert.doesNotMatch(answer, /not allowed/)
})
