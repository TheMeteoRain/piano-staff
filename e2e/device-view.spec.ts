import { openPiece, storedPieces } from './pieces'
import { expect, test, type Page } from './test'

// A narrow window with a mouse is a desktop, not a phone: desktop dialogs
// and menus, and a top bar whose menu button opens the sidebar as a drawer.
// Developer › Device view › Phone shows the phone's sheets and tab bar.

test.use({
  ...storedPieces,
  deviceView: 'auto',
  viewport: { width: 390, height: 844 },
})

const menuButton = (page: Page) => page.getByRole('button', { name: 'Menu' })
const drawer = (page: Page) => page.getByRole('dialog', { name: 'Menu' })

async function openDeveloper(page: Page) {
  await page.goto('/dev')
  await expect(page.getByRole('heading', { name: 'Developer' })).toBeVisible()
}
const pick = (page: Page, view: 'Auto' | 'Phone' | 'Desktop') =>
  page.getByRole('radio', { name: view }).click()

/** The desktop's export: a dialog with Close and Download, off the edges. */
async function expectDesktopExport(page: Page) {
  await page.getByRole('button', { name: 'More for short' }).click()
  await page.getByRole('menuitem', { name: 'Export…' }).click()
  const dialog = page.getByRole('dialog', { name: /Export/ })
  await expect(dialog.getByRole('button', { name: 'Close' })).toBeVisible()
  await expect(dialog.getByRole('button', { name: 'Download' })).toBeVisible()
  await expect
    .poll(async () => {
      const box = (await dialog.boundingBox())!
      return box.x > 0 && box.y > 0 && box.y + box.height < 844
    })
    .toBe(true)
  await dialog.getByRole('button', { name: 'Close' }).click()
  await expect(dialog).toHaveCount(0)
}

test('Auto and Desktop export from a dialog, Phone from a sheet, switched without a reload', async ({
  page,
}) => {
  await page.goto('/')
  await expectDesktopExport(page)

  await openDeveloper(page)
  await pick(page, 'Desktop')
  await menuButton(page).click()
  await drawer(page).getByRole('link', { name: /^Library/ }).click()
  await expectDesktopExport(page)

  await openDeveloper(page)
  await pick(page, 'Phone')
  // at once: the top bar goes and the tab bar comes
  await expect(menuButton(page)).toHaveCount(0)
  await page
    .getByRole('navigation', { name: 'Main' })
    .getByRole('link', { name: 'Library' })
    .click()
  await page.getByRole('button', { name: 'More for short' }).click()
  await page
    .getByRole('dialog', { name: 'short' })
    .getByRole('button', { name: 'Export…' })
    .click()
  const sheet = page.getByRole('dialog', { name: /Export/ })
  await expect(sheet.getByRole('button', { name: 'Cancel' })).toBeVisible()
  await expect(sheet.getByRole('button', { name: 'Close' })).toHaveCount(0)
  await expect
    .poll(async () => {
      const box = (await sheet.boundingBox())!
      return Math.round(box.y + box.height)
    })
    .toBe(844)
})

test('the menu opens the sidebar as a drawer', async ({ page }) => {
  await page.goto('/')
  // no tab bar while the drawer is closed
  await expect(
    page.getByRole('navigation', { name: 'Main' }).filter({ visible: true }),
  ).toHaveCount(0)

  await menuButton(page).focus()
  await page.keyboard.press('Enter')
  await expect(drawer(page)).toBeVisible()
  await expect
    .poll(async () => {
      const box = (await drawer(page).boundingBox())!
      return [box.x, box.y, box.width, box.height].map(Math.round)
    })
    .toEqual([0, 0, 224, 844])
  // focus moves in and stays in
  for (let i = 0; i < 12; i++) {
    await page.keyboard.press('Tab')
    expect(
      await drawer(page).evaluate((el) => el.contains(document.activeElement)),
    ).toBe(true)
  }
  await page.keyboard.press('Escape')
  await expect(drawer(page)).toHaveCount(0)
  await expect(menuButton(page)).toBeFocused()

  await menuButton(page).click()
  await expect(drawer(page)).toBeVisible()
  await page.mouse.click(350, 500)
  await expect(drawer(page)).toHaveCount(0)

  for (const name of ['Exercises', 'Profile', 'Settings', 'Library']) {
    await menuButton(page).click()
    await drawer(page).getByRole('link', { name }).click()
    await expect(drawer(page)).toHaveCount(0)
    await expect(page.getByRole('heading', { level: 1, name })).toBeVisible()
  }
})

test('nothing scrolls sideways in a 360px window', async ({ page }) => {
  await page.setViewportSize({ width: 360, height: 740 })
  for (const path of ['/', '/exercises', '/progress', '/collections', '/profile', '/settings']) {
    await page.goto(path)
    await expect(page.getByRole('heading', { level: 1 })).toBeVisible()
    expect(
      await page.locator('main').evaluate((el) => el.scrollWidth - el.clientWidth),
      path,
    ).toBeLessThanOrEqual(0)
  }
  await page.goto('/')
  await page.getByRole('button', { name: 'More', exact: true }).click()
  await page.getByRole('menuitem', { name: 'Select' }).click()
  await page.getByRole('button', { name: 'Select all' }).click()
  const bar = page.getByRole('toolbar', { name: 'Chosen scores' })
  await expect(bar).toContainText('3 scores selected')
  // once it has popped in
  await expect(async () => {
    const rows = new Set<number>()
    for (const name of ['Move', 'Add to collection', 'Export…']) {
      const box = (await bar.getByRole('button', { name }).boundingBox())!
      expect(box.x).toBeGreaterThanOrEqual(16)
      expect(box.x + box.width).toBeLessThanOrEqual(344)
      rows.add(Math.round(box.y))
    }
    expect(rows.size).toBe(1)
  }).toPass()
})

test('flash cards keep their buttons under the card when it turns', async ({
  page,
}) => {
  await page.goto('/exercises/notes-treble/cards')
  const y = async (name: string) =>
    Math.round((await page.getByRole('button', { name }).boundingBox())!.y)
  await expect(page.getByRole('button', { name: 'Show answer' })).toBeVisible()
  const before = await y('Show answer')
  expect(before).toBeLessThan(600)
  await page.getByRole('button', { name: 'Show answer' }).click()
  expect(await y('Not yet')).toBe(before)
  expect(await y('Knew it')).toBe(before)
})

test('Practice opens its tools and More as popovers', async ({ page }) => {
  await openPiece(page, 'short')
  await page.setViewportSize({ width: 390, height: 844 })
  await page.getByTestId('tool-tempo').click()
  const popover = page.getByRole('dialog').filter({ hasText: 'marked tempo' })
  await expect(popover).toBeVisible()
  // once it has finished growing in
  await expect.poll(async () => Math.round((await popover.boundingBox())!.width)).toBe(300)
  await page.keyboard.press('Escape')
  await expect(popover).toHaveCount(0)

  await page.getByRole('button', { name: 'More', exact: true }).click()
  const more = page.getByRole('dialog', { name: 'More' })
  await more.getByRole('button', { name: /^Move to/ }).click()
  // the menu's keys choose; they don't change the tempo
  await page.keyboard.press('ArrowDown')
  await page.keyboard.press('Enter')
  await expect(more.getByRole('button', { name: /^Move to\s*Backlog/ })).toBeVisible()
  await expect(page.getByTestId('tool-tempo')).toContainText('240')
})

test('the logo opens the Library from the top bar and the drawer', async ({ page }) => {
  const logo = { name: 'Musical Sight', exact: true }
  await page.goto('/exercises')
  await page.getByRole('link', logo).click()
  await expect(page).toHaveURL('/')

  await page.goto('/exercises')
  await menuButton(page).click()
  await drawer(page).getByRole('link', logo).click()
  await expect(page).toHaveURL('/')
  await expect(drawer(page)).toHaveCount(0)
})
