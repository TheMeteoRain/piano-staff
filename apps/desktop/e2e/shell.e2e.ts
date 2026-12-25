import { test } from 'node:test'
import assert from 'node:assert/strict'
import { title, useApp } from './app.ts'

const app = useApp()

test('opens on the Library with the full sidebar', async () => {
  const { browser } = app
  const heading = await browser.$('h1')
  await heading.waitForDisplayed({ timeout: 15_000 })
  assert.equal(await title(browser), 'Library')
  const sidebar = await browser.$('aside')
  assert.equal((await sidebar.getSize()).width, 224)
  // DESKTOP_SCREENSHOT=path saves the window, for checking by eye
  if (process.env.DESKTOP_SCREENSHOT) {
    await browser.execute(() => document.fonts.ready)
    await browser.saveScreenshot(process.env.DESKTOP_SCREENSHOT)
  }
})

test('reaches every section from the sidebar', async () => {
  const { browser } = app
  const sections = {
    Exercises: '/exercises',
    Progress: '/progress',
    Collections: '/collections',
    Profile: '/profile',
    Settings: '/settings',
    Library: '/',
  }
  for (const [name, href] of Object.entries(sections)) {
    await browser.$(`aside a[href="${href}"]`).click()
    await browser.waitUntil(async () => (await title(browser)) === name, {
      timeout: 5000,
    })
  }
})
