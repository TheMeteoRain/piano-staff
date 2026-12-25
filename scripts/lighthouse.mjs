// Lighthouse scores for the main routes of a running production preview:
//   pnpm build && pnpm --filter web exec vite preview --port 4730
//   node scripts/lighthouse.mjs [http://localhost:4730] [out-dir]
// Prints one line per route and preset; the JSON reports go to out-dir.
import { execFileSync } from 'node:child_process'
import { mkdirSync, readFileSync, rmSync } from 'node:fs'
import { resolve } from 'node:path'
import { chromium } from '@playwright/test'

const base = process.argv[2] ?? 'http://localhost:4730'
const out = resolve(process.argv[3] ?? 'lighthouse-reports')
const profile = `${out}/profile`
rmSync(profile, { recursive: true, force: true })
mkdirSync(out, { recursive: true })

// Lighthouse launches the same Chromium as Playwright, on a profile Playwright
// seeds; its own storage reset would clear the imported piece too
async function audit(name, path, keepData) {
  for (const preset of ['mobile', 'desktop']) {
    if (keepData) await coldStart()
    const file = `${out}/${name}-${preset}.json`
    execFileSync(
      'npx',
      [
        '-y',
        'lighthouse@13.5.0',
        base + path,
        '--quiet',
        `--chrome-flags=--headless=new --user-data-dir=${profile}`,
        '--only-categories=performance,accessibility,best-practices,seo',
        '--output=json',
        `--output-path=${file}`,
        ...(preset === 'desktop' ? ['--preset=desktop'] : []),
        ...(keepData ? ['--disable-storage-reset'] : []),
      ],
      {
        env: { ...process.env, CHROME_PATH: chromium.executablePath() },
        // under WSL Lighthouse leaves a temporary folder in its working folder
        cwd: out,
      },
    )
    const { categories } = JSON.parse(readFileSync(file, 'utf8'))
    const scores = Object.values(categories).map(
      (c) => `${c.title} ${Math.round(c.score * 100)}`,
    )
    console.log(`${name} ${preset}: ${scores.join(', ')}`)
  }
}

// runs fn in Playwright on the shared profile
async function withPage(fn) {
  const context = await chromium.launchPersistentContext(profile)
  const page = context.pages()[0] ?? (await context.newPage())
  await fn(page, context)
  await context.close()
}

// a first visit that keeps the imported piece: no service worker, no caches
const coldStart = () =>
  withPage(async (page, context) => {
    // a same-origin file that doesn't start the app (and its service worker)
    await page.goto(`${base}/version.json`)
    await page.evaluate(async () => {
      for (const r of await navigator.serviceWorker.getRegistrations())
        await r.unregister()
      for (const k of await caches.keys()) await caches.delete(k)
    })
    await (await context.newCDPSession(page)).send('Network.clearBrowserCache')
  })

for (const [name, path] of [
  ['library-empty', '/'],
  ['exercises', '/exercises'],
  ['progress', '/progress'],
  ['profile', '/profile'],
  ['settings', '/settings'],
])
  await audit(name, path, false)

// a piece from the engine's test fixtures
let practice
await withPage(async (page) => {
  await page.goto(base)
  await page
    .getByTestId('import-input')
    .setInputFiles(
      'packages/engine/test/fixtures/brahms-op19-2-scheiden-und-meiden.mxl',
    )
  await page.getByRole('button', { name: 'Add to library' }).click()
  await page.getByRole('button', { name: 'Practise', exact: true }).click()
  await page.waitForURL(/\/practice\//)
  practice = new URL(page.url()).pathname
})
await audit('library', '/', true)
await audit('practice', practice, true)
