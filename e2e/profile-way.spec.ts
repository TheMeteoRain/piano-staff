import { expect, test } from './test'

test.use({ viewport: { width: 390, height: 844 } })

test('phone: Profile is a tap away on every place and leads back there', async ({ page }) => {
  await page.goto('/')
  const back = (name: string) => page.locator('main').getByRole('link', { name, exact: true }).first()
  for (const [path, name] of [
    ['/', 'Library'],
    ['/shared', 'Shared'],
    ['/exercises', 'Exercises'],
    ['/progress', 'Progress'],
    ['/collections', 'Collections'],
  ] as const) {
    await page.goto(path)
    await page.getByRole('link', { name: 'Profile', exact: true }).click()
    await expect(page).toHaveURL('/profile')
    await expect(back(name)).toBeVisible()
    // Settings and back leaves the way back as it was
    await page.locator('main').getByRole('link', { name: 'Settings' }).click()
    await expect(page).toHaveURL('/settings')
    await back('Profile').click()
    await back(name).click()
    await expect(page).toHaveURL(path)
  }
})

test('phone: Library in the tab bar shows the Library after Settings', async ({ page }) => {
  await page.goto('/settings')
  const bar = page.getByRole('navigation', { name: 'Main' })
  await bar.getByRole('link', { name: 'Exercises' }).click()
  await expect(page).toHaveURL('/exercises')
  await bar.getByRole('link', { name: 'Library' }).click()
  await expect(page).toHaveURL('/')
})
