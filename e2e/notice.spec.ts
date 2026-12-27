import type { Page } from '@playwright/test'
import { PIECES, storedPieces, tile } from './pieces'
import { expect, test } from './test'

test.use(storedPieces)

const toast = (page: Page) => page.getByTestId('stage-toast').last()

async function move(page: Page, to: string) {
  await page.goto('/')
  await tile(page, PIECES.short.title).click({ button: 'right' })
  await page.getByRole('menuitem', { name: /^Move to/ }).click()
  await page.getByRole('menuitemcheckbox', { name: to }).click()
  await expect(toast(page)).toContainText(`moved to ${to}`)
}

test('the cross takes a message away, and what it told stays done', async ({ page }) => {
  await move(page, 'Done')
  // held under the pointer, it stays until dismissed
  await toast(page).hover()
  await toast(page).getByRole('button', { name: 'Dismiss' }).click()
  await expect(toast(page)).toHaveCount(0)
  await expect(page.getByRole('button', { name: /^Done 1$/ })).toBeVisible()
})

test('a finger swipes a message away, a short push slides back', async ({ page }) => {
  // the finger that came in never leaves, so the message can't time out
  await move(page, 'Done')
  const swipe = (by: number) =>
    toast(page).evaluate((el, dx) => {
      const send = (type: string, x: number) =>
        el.dispatchEvent(
          new PointerEvent(type, { bubbles: true, pointerType: 'touch', isPrimary: true, clientX: x }),
        )
      send('pointerenter', 200)
      send('pointerdown', 200)
      send('pointermove', 200 + dx)
      send('pointerup', 200 + dx)
    }, by)
  await swipe(-20)
  await expect(toast(page)).toBeVisible()
  await expect(toast(page)).not.toHaveAttribute('style', /translate/)
  await swipe(-120)
  await expect(toast(page)).toHaveCount(0)
})
