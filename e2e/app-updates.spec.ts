// How the app shows its updates (DESIGN.md, Updates), with
// the development switch in place of the app's own updater
// (apps/web/src/app/fake-app-updates.ts).
import type { Page } from '@playwright/test'
import { expect, test } from './test'

test.use({ deviceView: 'auto' })

const inState = (page: Page, state: object) =>
  page.addInitScript((state) => {
    // once: restarting takes the switch out
    if (sessionStorage.getItem('switched')) return
    sessionStorage.setItem('switched', 'yes')
    localStorage.setItem('dev:fake-update', state)
  }, JSON.stringify(state))
const row = (page: Page) => page.getByRole('button', { name: 'Restart to update' })
const about = (page: Page) => page.getByRole('region', { name: 'About' })

test('a ready update: the sidebar row restarts into it, then goes', async ({ page }) => {
  await page.setViewportSize({ width: 1180, height: 820 })
  await inState(page, { kind: 'ready', version: '9.9.9' })
  await page.goto('/')
  await expect(row(page)).toBeVisible()
  // as the other rows of the sidebar
  const settings = page.locator('aside a[href="/settings"]')
  const [a, b] = await Promise.all([row(page).boundingBox(), settings.boundingBox()])
  expect([a!.x, a!.width, a!.height]).toEqual([b!.x, b!.width, b!.height])
  await row(page).click()
  await expect(page.getByRole('heading', { name: 'Library', exact: true })).toBeVisible()
  await expect(row(page)).toBeHidden()
})

test('a ready update in the rail and in a narrow window', async ({ page }) => {
  await inState(page, { kind: 'ready', version: '9.9.9' })
  await page.setViewportSize({ width: 834, height: 900 })
  await page.goto('/')
  const box = (await row(page).boundingBox())!
  expect([box.width, box.height]).toEqual([48, 48])
  await page.setViewportSize({ width: 420, height: 800 })
  await page.getByRole('button', { name: 'Menu, update ready' }).click()
  await expect(page.getByRole('dialog', { name: 'Menu' }).getByRole('button', { name: 'Restart to update' })).toBeVisible()
})

for (const [state, line] of [
  [{ kind: 'current' }, 'Up to date'],
  [{ kind: 'getting', version: '9.9.9' }, 'Getting version 9.9.9…'],
  [{ kind: 'ready', version: '9.9.9' }, 'Version 9.9.9 is ready and installs when you close the app'],
  [{ kind: 'failed' }, 'Couldn’t check for a new version. The app tries again the next time it opens.'],
  [{ kind: 'failed', version: '9.9.9' }, 'Version 9.9.9 couldn’t be installed. The app tries again the next time it opens.'],
] as const)
  test(`About says: ${line}`, async ({ page }) => {
    await inState(page, state)
    await page.goto('/settings')
    await expect(about(page).getByRole('status')).toHaveText(line)
    const ready = state.kind === 'ready' ? 1 : 0
    await expect(about(page).getByRole('button', { name: 'Restart now' })).toHaveCount(ready)
    await expect(row(page)).toHaveCount(ready)
  })

const card = (page: Page) => page.getByTestId('update-card')

for (const [name, size] of [
  ['narrow', { width: 390, height: 844 }],
  ['wide', { width: 1180, height: 820 }],
] as const)
  test(`${name}: the card says a new version is ready; Later puts it away, and Settings still has it`, async ({ page }) => {
    await page.setViewportSize(size)
    await inState(page, { kind: 'ready', version: '9.9.9' })
    // not while someone is in the middle of something
    await page.goto('/exercises/notes-treble/cards')
    await expect(page.getByRole('main')).toBeVisible()
    await expect(card(page)).toBeHidden()

    await page.keyboard.press('Escape')
    await expect(page).toHaveURL(/\/exercises$/)
    await expect(card(page)).toContainText('A new version is ready Musical Sight 9.9.9')
    await card(page).getByRole('button', { name: 'Later' }).click()
    await expect(card(page)).toBeHidden()

    if (name === 'narrow') await page.getByRole('button', { name: 'Menu, update ready' }).click()
    await page.getByRole('link', { name: /^Settings/ }).click()
    await expect(about(page).getByRole('button', { name: 'Restart now' })).toBeVisible()
    await expect(card(page)).toBeHidden()

    // opened again, it asks again; Update restarts into the new version
    await page.reload()
    await card(page).getByRole('button', { name: 'Update' }).click()
    await expect(about(page)).toContainText('Update log')
    await expect(about(page).getByRole('button', { name: 'Restart now' })).toBeHidden()
    await expect(card(page)).toBeHidden()
  })

test('the web app says nothing of updates until one is ready', async ({ page }) => {
  await page.goto('/settings')
  await expect(about(page)).toContainText('Update log')
  await expect(about(page)).not.toContainText('Updates')
})
