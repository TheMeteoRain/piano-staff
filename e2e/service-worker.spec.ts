import { createServer } from 'node:http'
import { expect, test } from './test'

test('with the service worker running, the app answers its own addresses and the server the ones under /api', async ({
  page,
}) => {
  await page.goto('/')
  await page.waitForFunction(() => navigator.serviceWorker.controller, null, { timeout: 60_000 })
  // Google sign-in leaves the app through such an address
  const answer = await page.goto('/api/v1/shared/catalogue.json')
  expect(answer!.headers()['content-type']).toContain('json')
  const app = await page.goto('/settings/privacy')
  expect(app!.fromServiceWorker()).toBe(true)
  await expect(page.getByRole('heading', { name: 'Privacy' })).toBeVisible()
})

test('a new version waits out a drill, and takes over once it is left', async ({ page, baseURL, browserName }) => {
  test.skip(browserName === 'webkit', 'the same code; one browser is enough for the slow start')
  test.setTimeout(90_000)
  // the app behind a server that can hand out a changed service worker
  let version = 1
  const server = createServer(async (request, answer) => {
    const from = await fetch(baseURL + request.url!)
    let body = Buffer.from(await from.arrayBuffer())
    if (request.url === '/service-worker.js') body = Buffer.concat([body, Buffer.from(`\n// ${version}`)])
    answer.writeHead(from.status, { 'content-type': from.headers.get('content-type') ?? '' })
    answer.end(body)
  })
  await new Promise<void>((done) => server.listen(0, done))
  const { port } = server.address() as { port: number }
  try {
    await page.goto(`http://localhost:${port}/exercises`)
    await page.waitForFunction(() => navigator.serviceWorker.controller, null, { timeout: 60_000 })
    await page.goto(`http://localhost:${port}/exercises/notes-treble/cards`)
    await expect(page.getByRole('main')).toBeVisible()
    // whether the app let the new version take over; how soon it does is up to
    // the browser, and a debugger as here can hold the old one for minutes
    const asked = () => page.evaluate(() => (window as unknown as { asked?: boolean }).asked)
    await page.evaluate(() => {
      const post = ServiceWorker.prototype.postMessage as (...args: unknown[]) => void
      ServiceWorker.prototype.postMessage = function (...args: unknown[]) {
        if ((args[0] as { type?: string }).type === 'SKIP_WAITING')
          (window as unknown as { asked?: boolean }).asked = true
        else post.apply(this, args)
      }
    })
    version = 2
    await page.evaluate(async () => (await navigator.serviceWorker.getRegistration())!.update())
    await page.waitForFunction(async () => (await navigator.serviceWorker.getRegistration())!.waiting, null, { timeout: 60_000 })
    await page.waitForTimeout(2000)
    expect(await asked()).toBeUndefined()

    // Esc closes the cards, without loading the page anew
    await page.keyboard.press('Escape')
    await expect(page).toHaveURL(/\/exercises$/)
    await expect.poll(asked).toBe(true)
  } finally {
    server.closeAllConnections()
    server.close()
  }
})
