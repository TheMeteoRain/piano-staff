import { expect, test } from './test'
import { contrast } from './contrast'

test.beforeEach(async ({ page }) => {
  await page.setViewportSize({ width: 1180, height: 820 })
  await page.goto('/dev/ui')
  await expect(
    page.getByRole('heading', { level: 1, name: 'UI kit' }),
  ).toBeVisible()
})

test('the gallery renders every component group', async ({ page }) => {
  for (const name of [
    'Button',
    'Chip',
    'Segmented control',
    'Search field',
    'Switch and stepper',
    'Answer buttons',
    'Piano keyboard',
    'Dialog and bottom sheet',
  ])
    await expect(
      page.getByRole('heading', { level: 2, name, exact: true }),
    ).toBeVisible()
  await expect(
    page.getByRole('button', { name: 'Start practising' }).first(),
  ).toBeVisible()
  await expect(page.getByRole('img', { name: '85%' })).toBeVisible()
})

test('a switch toggles', async ({ page }) => {
  const toggle = page.getByRole('switch', { name: 'Metronome' })
  await expect(toggle).toHaveAttribute('aria-checked', 'false')
  await toggle.click()
  await expect(toggle).toHaveAttribute('aria-checked', 'true')
})

test('a stepper stops at its maximum', async ({ page }) => {
  const stepper = page.getByRole('group', { name: 'Seconds per question' })
  const plus = stepper.getByRole('button', { name: 'Increase' })
  await plus.click()
  await plus.click()
  await expect(stepper.locator('output')).toHaveText('5 s')
  await expect(plus).toBeDisabled()
  await expect(stepper.getByRole('button', { name: 'Decrease' })).toBeEnabled()
})

test('a segmented control changes its selection', async ({ page }) => {
  const group = page.getByRole('radiogroup', { name: 'Theme' })
  await group.getByRole('radio', { name: 'Dark' }).click()
  await expect(group.getByRole('radio', { name: 'Dark' })).toHaveAttribute(
    'aria-checked',
    'true',
  )
  await expect(group.getByRole('radio', { name: 'System' })).toHaveAttribute(
    'aria-checked',
    'false',
  )
})

test('the dialog opens and closes with Escape', async ({ page }) => {
  await page.getByRole('button', { name: 'Open dialog' }).click()
  const dialog = page.getByRole('dialog', { name: 'Import a piece' })
  await expect(dialog).toBeVisible()
  await page.keyboard.press('Escape')
  await expect(dialog).toBeHidden()
})

test('a piano key reports the key it plays', async ({ page }) => {
  await page.getByRole('button', { name: 'F♯4' }).first().click()
  await expect(page.getByTestId('last-key')).toHaveText('F#4')
})

test('a black key to play stands out from an unlit one', async ({ page }) => {
  // the state keyboard (C3–B4, after the C4–B4 one): F♯3 correct, A♯3
  // revealed, C♯4 unlit
  const key = (name: string) =>
    page
      .getByRole('button', { name, exact: true })
      .nth(name === 'C♯4' ? 1 : 0)
  const style = (name: string, prop: 'backgroundColor' | 'boxShadow') =>
    key(name).evaluate((el, p) => getComputedStyle(el)[p], prop)
  const unlit = await style('C♯4', 'backgroundColor')
  expect(
    contrast(await style('F♯3', 'backgroundColor'), unlit),
  ).toBeGreaterThanOrEqual(3)
  // the ring is the inset one of the key's shadows
  const ring = (await style('A♯3', 'boxShadow'))
    .split(/,(?![^(]*\))/)
    .find((shadow) => shadow.includes('inset'))!
  expect(contrast(ring, unlit)).toBeGreaterThanOrEqual(3)
})

test('keyboard focus shows the accent ring', async ({ page }) => {
  // reach the button with Tab so the browser treats the focus as keyboard focus
  const first = page.getByRole('button', { name: 'Start practising' }).first()
  await first.focus()
  await page.keyboard.press('Shift+Tab')
  await page.keyboard.press('Tab')
  await expect(first).toBeFocused()
  const outline = await first.evaluate((el) => {
    const style = getComputedStyle(el)
    return {
      width: style.outlineWidth,
      style: style.outlineStyle,
      offset: style.outlineOffset,
    }
  })
  expect(outline).toEqual({ width: '2px', style: 'solid', offset: '2px' })
})
