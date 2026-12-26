// Files the desktop app saves: an export and a backup land in Downloads, and
// the backup restores.
import { test } from 'node:test'
import assert from 'node:assert/strict'
import { readdirSync, readFileSync } from 'node:fs'
import { join } from 'node:path'
import { useApp } from './app.ts'

const app = useApp()
const FIXTURE = new URL(
  '../../../packages/engine/test/fixtures/brahms-op19-2-scheiden-und-meiden.mxl',
  import.meta.url,
)

const downloaded = async (name: RegExp) => {
  let found: string | undefined
  await app.browser.waitUntil(
    async () =>
      (found = readdirSync(app.downloads).find((f) => name.test(f))) !==
      undefined,
    { timeout: 60_000, timeoutMsg: `${name} never landed in Downloads` },
  )
  return readFileSync(join(app.downloads, found!))
}

/** Gives a file input a file, as the file picker would. */
const choose = (testid: string, name: string, bytes: Buffer) =>
  app.browser.execute(
    (testid, name, base64) => {
      const input = document.querySelector<HTMLInputElement>(
        `[data-testid="${testid}"]`,
      )!
      const files = new DataTransfer()
      files.items.add(
        new File([Uint8Array.from(atob(base64), (c) => c.charCodeAt(0))], name),
      )
      input.files = files.files
      input.dispatchEvent(new Event('change', { bubbles: true }))
    },
    testid,
    name,
    bytes.toString('base64'),
  )

test('an export lands in Downloads', async () => {
  const { browser } = app
  await browser.$('h1').waitForDisplayed({ timeout: 15_000 })
  await choose('import-input', 'brahms.mxl', readFileSync(FIXTURE))
  const add = await browser.$('aria/Add to library')
  await add.waitForClickable({ timeout: 30_000 })
  await add.click()
  await browser.$('aria/Start practising').waitForExist({ timeout: 30_000 })
  await browser.execute(() => (window.location.href = '/?stage=all'))
  // the piece is on the Continue card and in the grid
  const more = await browser.$('button[aria-label^="More for"]', {
    strict: false,
  })
  await more.waitForExist({ timeout: 15_000 })
  await more.click()
  await browser.$('//*[@role="menuitem"][contains(., "Export")]').click()
  const download = await browser.$('//button[normalize-space()="Download"]')
  await download.waitForClickable({ timeout: 5000 })
  await download.click()
  assert.equal(
    (await downloaded(/\.pdf$/)).subarray(0, 4).toString(),
    '%PDF',
  )
})

test('a backup lands in Downloads whole, and restores after deleting everything', async () => {
  const { browser } = app
  const settings = async () => {
    await browser.execute(() => (window.location.href = '/settings'))
    await browser.$('[data-testid="stored"]').waitForExist({ timeout: 15_000 })
  }
  const says = (text: RegExp) =>
    browser.waitUntil(
      async () =>
        text.test(await browser.execute(() => document.body.innerText)),
      { timeout: 60_000, timeoutMsg: `the app never said ${text}` },
    )
  const press = async (label: string) => {
    const button = await browser.$(`//button[normalize-space()="${label}"]`)
    await button.waitForClickable({ timeout: 10_000 })
    await button.click()
  }

  await settings()
  await press('Save backup…')
  await says(/Saved Musical Sight backup .*\.zip · 1 score/)
  const backup = await downloaded(/^Musical Sight backup \d{4}-\d\d-\d\d\.zip$/)
  // nothing half written is left beside it
  assert.deepEqual(
    readdirSync(app.downloads).filter((f) => f.endsWith('.part')),
    [],
  )
  // a second one never replaces the first
  await press('Save backup…')
  await downloaded(/^Musical Sight backup .* \(1\)\.zip$/)

  await press('Delete…')
  await press('Delete everything')
  await says(/Start building your library/)
  await settings()
  await choose('backup-input', 'backup.zip', backup)
  await says(/Backup from .* · 1 score/)
  await press('Restore')
  await says(/1 score added/)
  await press('Done')
  await browser.execute(() => (window.location.href = '/?stage=all'))
  await says(/Scheiden und Meiden/)
})
