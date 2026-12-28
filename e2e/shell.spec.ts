import { expect, test } from './test'

const SECTIONS = [
  'Library',
  'Exercises',
  'Progress',
  'Collections',
  'Profile',
  'Settings',
]

test('desktop width shows the full sidebar and reaches every section', async ({
  page,
}) => {
  await page.setViewportSize({ width: 1180, height: 820 })
  await page.goto('/')
  const sidebar = page.locator('aside')
  for (const name of SECTIONS) {
    await sidebar.getByRole('link', { name }).click()
    await expect(page.getByRole('heading', { level: 1, name })).toBeVisible()
    await expect(sidebar.getByRole('link', { name })).toHaveAttribute(
      'aria-current',
      'page',
    )
  }
  expect((await sidebar.boundingBox())!.width).toBe(224)
  // no phone tab bar, and no top bar
  await expect(page.locator('nav[aria-label="Main"]')).toHaveCount(1)
  await expect(page.getByRole('button', { name: 'Menu' })).toHaveCount(0)
})

test('portrait tablet width shows the icon rail', async ({ page }) => {
  await page.setViewportSize({ width: 834, height: 1194 })
  await page.goto('/')
  const sidebar = page.locator('aside')
  await expect(sidebar).toBeVisible()
  expect((await sidebar.boundingBox())!.width).toBe(72)
  // labels are for screen readers only; the link keeps its name
  await sidebar.getByRole('link', { name: 'Progress' }).click()
  await expect(
    page.getByRole('heading', { level: 1, name: 'Progress' }),
  ).toBeVisible()
})

test('phone width shows the tab bar, and Profile and Settings from Library', async ({
  page,
}) => {
  await page.setViewportSize({ width: 390, height: 844 })
  await page.goto('/')
  await expect(page.locator('aside')).toBeHidden()
  const tabs = page.getByRole('navigation', { name: 'Main' }).last()
  await tabs.getByRole('link', { name: 'Exercises' }).click()
  await expect(
    page.getByRole('heading', { level: 1, name: 'Exercises' }),
  ).toBeVisible()
  await tabs.getByRole('link', { name: 'Library' }).click()
  await page.getByRole('link', { name: 'Profile', exact: true }).click()
  await page.getByRole('link', { name: 'Settings' }).click()
  await expect(
    page.getByRole('heading', { level: 1, name: 'Settings' }),
  ).toBeVisible()
})

for (const [width, height] of [
  [1180, 820],
  [834, 1194],
  [390, 844],
]) {
  test(`${width} wide: the navigation holds Library, Exercises, Progress and Collections, in that order`, async ({
    page,
  }) => {
    await page.setViewportSize({ width, height })
    await page.goto('/')
    const main = page
      .getByRole('navigation', { name: 'Main' })
      .filter({ visible: true })
    // Developer sits in Settings, never in the navigation; the phone's
    // Collections tab is a button once a collection is starred
    const links = main.locator('a, button')
    await expect(links).toHaveCount(4)
    for (const [i, name] of ['Library', 'Exercises', 'Progress', 'Collections'].entries())
      await expect(links.nth(i)).toHaveAccessibleName(new RegExp(`^${name}`))
  })
}

for (const [width, height] of [
  [1180, 820],
  [834, 1194],
]) {
  test(`${width} wide: the logo opens the Library`, async ({ page }) => {
    await page.setViewportSize({ width, height })
    await page.goto('/exercises')
    await page.getByRole('link', { name: 'Musical Sight', exact: true }).click()
    await expect(page).toHaveURL('/')
  })
}

test('the Developer page lists the developer pages', async ({ page }) => {
  await page.setViewportSize({ width: 1180, height: 820 })
  await page.goto('/dev')
  await expect(
    page.getByRole('heading', { level: 1, name: 'Developer' }),
  ).toBeVisible()
  await page.getByRole('link', { name: 'UI kit' }).click()
  await expect(
    page.getByRole('heading', { level: 1, name: 'UI kit' }),
  ).toBeVisible()
})
