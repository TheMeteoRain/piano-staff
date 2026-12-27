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
