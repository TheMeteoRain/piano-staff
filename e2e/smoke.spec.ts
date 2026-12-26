import { expect, test } from './test'

test('the app starts', async ({ page }) => {
  await page.goto('/')
  await expect(page.getByRole('heading', { name: 'Library', exact: true })).toBeVisible()
})

// The Android app only opens fullscreen while this file is served as JSON
test('digital asset links are served', async ({ request }) => {
  const res = await request.get('/.well-known/assetlinks.json')
  expect(res.ok()).toBe(true)
  const links = await res.json()
  expect(links[0].target.package_name).toBe('fi.akash.piano.twa')
})
