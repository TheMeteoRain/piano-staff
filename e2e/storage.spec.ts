import { expect, test } from './test'
import { stored } from './pieces'

// What the app does when the browser refuses its storage, or takes the
// connection to it away.

test('with site data blocked, the Library says so and drills still start', async ({ page }) => {
  // as Chromium refuses it when cookies and site data are blocked
  await page.addInitScript(() => {
    const refuse = () => new DOMException('Access is denied for this document.', 'SecurityError')
    for (const name of ['localStorage', 'sessionStorage'])
      Object.defineProperty(window, name, {
        get() {
          throw refuse()
        },
      })
    IDBFactory.prototype.open = () => {
      throw refuse()
    }
    CacheStorage.prototype.open = () => Promise.reject(refuse())
  })
  await page.goto('/')
  await expect(page.getByText('Your scores couldn’t be opened')).toBeVisible()
  await expect(page.getByRole('button', { name: 'Try again' })).toBeVisible()
  await page.goto('/exercises/notes-treble')
  await expect(page.getByRole('timer')).toBeVisible({ timeout: 30_000 })
})

test('a drill is kept after the browser drops the storage connection', async ({
  page,
  browserName,
}) => {
  test.skip(browserName !== 'chromium', 'only Chromium can be told to drop it')
  await page.goto('/exercises/keys-sharps?seed=1&length=1')
  const choice = page.getByRole('group', { name: 'Answers' }).getByRole('button').first()
  await expect(choice).toBeVisible({ timeout: 30_000 })
  const devtools = await page.context().newCDPSession(page)
  await devtools.send('Storage.clearDataForOrigin', {
    origin: new URL(page.url()).origin,
    storageTypes: 'indexeddb',
  })
  await choice.click()
  await expect(page).toHaveURL(/\/results\//, { timeout: 10_000 })
  expect(await stored(page, 'drillResults')).toHaveLength(1)
})
