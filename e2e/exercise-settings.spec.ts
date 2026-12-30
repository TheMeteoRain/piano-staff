import { expect, later, test } from './test'

// The cog in a drill's bar (FEATURES.md › Exercise settings)

test('the cog pauses the round and shows what changes that drill', async ({
  page,
}) => {
  await page.clock.install()
  await page.goto('/exercises/notes-bass')
  const board = page.locator('[data-phase]')
  await expect(board).toHaveAttribute('data-phase', 'asking', { timeout: 30_000 })
  await page.getByRole('button', { name: 'Exercise settings' }).click()
  const settings = page.getByRole('dialog', { name: 'Exercise settings' })
  await expect(settings.getByRole('switch', { name: 'Note sounds' })).toBeVisible()
  await expect(
    settings.getByText('Note drills: no time limit, answer the next note right away.'),
  ).toBeVisible()
  await expect(settings.getByText('Countdown after a pause')).toHaveCount(0)
  // longer than the 5 s to answer: nothing was missed meanwhile
  await later(page, 6_000)
  await settings.getByRole('switch', { name: 'Answer at your own pace' }).click()
  // letters typed here answer nothing, and Escape leaves the drill open
  await page.keyboard.press('c')
  await page.keyboard.press('Escape')
  await expect(settings).toHaveCount(0)
  await expect(page).toHaveURL(/\/exercises\/notes-bass$/)
  await expect(page.getByText('Question 1 of 20').last()).toBeVisible()
  await expect(page.locator('header').getByText('0 correct')).toBeVisible()
  // now without a time limit
  await expect(page.getByRole('timer')).toHaveCount(0)
  await page.goto('/settings#drills')
  await expect(
    page.getByRole('switch', { name: 'Answer at your own pace' }),
  ).toBeChecked()
})

test('a key signature’s settings leave out what moves and sounds notes', async ({
  page,
}) => {
  await page.goto('/exercises/keys-sharps')
  await page.getByRole('button', { name: 'Exercise settings' }).click()
  const settings = page.getByRole('dialog', { name: 'Exercise settings' })
  await expect(settings.getByText('Time to answer')).toBeVisible()
  await expect(settings.getByText('Round length', { exact: true })).toBeVisible()
  await expect(settings.getByRole('switch')).toHaveCount(1)
})
