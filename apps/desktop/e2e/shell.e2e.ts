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
    // the app's name at the top leads to the Library too
    await browser.$(`aside a[href="${href}"]`, { strict: false }).click()
    await browser.waitUntil(async () => (await title(browser)) === name, {
      timeout: 5000,
    })
  }
})

// scripts of another origin and sending elsewhere are refused by the
// Content-Security-Policy, before any request is made
test('talks to its own server only', async () => {
  const { browser } = app
  const refused = (await browser.execute(async () => {
    const seen: string[] = []
    document.addEventListener('securitypolicyviolation', (e) =>
      seen.push(`${e.effectiveDirective} ${e.blockedURI}`),
    )
    void fetch('https://elsewhere.invalid/a').catch(() => {})
    void fetch('https://piano.akash.fi/api/v1/none').catch(() => {})
    const script = document.createElement('script')
    script.src = 'https://elsewhere.invalid/b.js'
    document.head.append(script)
    new Image().src = 'https://elsewhere.invalid/c.png'
    await new Promise((resolve) => setTimeout(resolve, 1000))
    // the page's own policy refuses the script as well
    return [...new Set(seen)].sort()
  })) as string[]
  assert.equal(refused.length, 3, refused.join('\n'))
  assert.match(refused.join('\n'), /connect-src https:\/\/elsewhere/)
  assert.match(refused.join('\n'), /img-src https:\/\/elsewhere/)
  assert.match(refused.join('\n'), /script-src(-elem)? https:\/\/elsewhere/)
})
