import { expect, test, type Page } from './test'
import { PIECES, storedPieces } from './pieces'

// The score editor below the top bar on portrait tablet and phone
// (DESIGN.md, Score editor › Tablet and phone), on touch screens. The
// stored piece "short" has eight 4/4 measures of quarter notes.

test.describe.configure({ timeout: 120_000 })
test.use({ ...storedPieces, hasTouch: true })

/** Opens "short" from the Library's piece menu, then turns the screen to
 * the size given. */
async function openEditor(page: Page, width: number, height: number) {
  await page.setViewportSize({ width: 1180, height: 820 })
  await page.goto('/')
  await page.getByRole('button', { name: `More for ${PIECES.short.title}` }).first().click()
  await page.getByRole('menuitem', { name: 'Edit' }).click()
  await expect(page.getByTestId('caret')).toBeVisible({ timeout: 60_000 })
  await page.setViewportSize({ width, height })
}

const toolbar = (page: Page) => page.getByRole('toolbar', { name: 'Note input' })

/** The bar is whole on screen and nothing in it scrolls sideways. */
async function whole(page: Page, width: number) {
  const bar = toolbar(page)
  // once the page is laid out at its new size
  await expect.poll(() => bar.evaluate((el) => el.scrollWidth <= el.clientWidth)).toBe(true)
  const box = (await bar.boundingBox())!
  expect(box.x).toBeGreaterThanOrEqual(0)
  expect(box.x + box.width).toBeLessThanOrEqual(width)
  for (const button of await bar.getByRole('button').all()) {
    const b = (await button.boundingBox())!
    expect(b.x + b.width).toBeLessThanOrEqual(box.x + box.width)
  }
}

test('portrait tablet: the input bar in two rows, Palettes over the page, a three-octave piano', async ({
  page,
}) => {
  await openEditor(page, 834, 1194)
  await whole(page, 834)
  const bar = toolbar(page)
  expect(Math.round((await bar.boundingBox())!.height)).toBe(107)
  const write = bar.getByTestId('write-notes')
  const find = bar.getByTestId('find-symbol')
  // row 1 writes, row 2 finds; the find box fills its row
  expect((await find.boundingBox())!.y).toBeGreaterThan((await write.boundingBox())!.y + 44)
  expect((await find.boundingBox())!.width).toBeGreaterThan(400)
  for (const length of ['32nd', 'quarter', 'whole'])
    expect((await bar.getByTestId(`length-${length}`).boundingBox())!.height).toBe(44)
  await write.click()
  await expect(write).toHaveAttribute('aria-pressed', 'true')
  await write.click()

  // the panel's piano runs C3–B5, without key hints on touch
  const panel = page.getByRole('region', { name: 'Input' })
  expect(Math.round((await panel.boundingBox())!.height)).toBe(220)
  await expect(panel.getByText('C3', { exact: true })).toBeVisible()
  await expect(panel.getByText('C2', { exact: true })).toHaveCount(0)
  await expect(panel.getByRole('list', { name: 'Keys' })).toBeHidden()

  // Palettes floats over the page, which stays where it was
  const sheet = page.locator('.score-page').first()
  const before = (await sheet.boundingBox())!
  await bar.getByTestId('palettes-button').click()
  const side = page.getByTestId('side-panel')
  const box = (await side.boundingBox())!
  expect(Math.round(box.width)).toBe(332)
  expect(Math.round(box.x + box.width)).toBe(834 - 16)
  expect(await sheet.boundingBox()).toEqual(before)
  await side.getByRole('button', { name: 'Close' }).click()
  await expect(side).toBeHidden()
})

test('phone: one bar; the Note length sheet sets a length; the octave switch moves the piano', async ({
  page,
}) => {
  await openEditor(page, 390, 844)
  await whole(page, 390)
  const bar = toolbar(page)
  expect(Math.round((await bar.boundingBox())!.height)).toBe(56)
  for (const name of ['Write notes', 'Palettes', 'Add a symbol, key, time…'])
    await expect(bar.getByRole('button', { name, exact: true })).toBeVisible()

  // the length button opens the Note length sheet
  const length = bar.getByTestId('length-button')
  await expect(length).toHaveAccessibleName('Note length: Quarter note')
  await length.click()
  const sheet = page.getByRole('dialog', { name: 'Note length' })
  await expect(sheet.getByTestId('length-quarter')).toHaveAttribute('aria-pressed', 'true')
  await sheet.getByTestId('length-eighth').click()
  await expect(sheet).toBeHidden()
  await expect(length).toHaveAccessibleName('Note length: Eighth note')

  // an eighth written at the caret leaves an eighth rest after it
  await bar.getByTestId('write-notes').click()
  await page.keyboard.press('d')
  await expect(
    page.locator('.score-page g.measure').first().locator('g.staff').first().locator('g.rest'),
  ).toHaveCount(1)

  // the piano starts at C4–B5 and moves an octave either way
  const octaves = page.getByTestId('octaves')
  await expect(octaves).toHaveText('C4–B5')
  const panel = page.getByRole('region', { name: 'Input' })
  await panel.getByRole('button', { name: 'Octave down' }).click()
  await expect(octaves).toHaveText('C3–B4')
  await expect(panel.getByText('C3', { exact: true })).toBeVisible()
  await panel.getByRole('button', { name: 'Octave down' }).click()
  await expect(panel.getByRole('button', { name: 'Octave down' })).toBeDisabled()
  await panel.getByRole('button', { name: 'Octave up' }).click()
  await expect(octaves).toHaveText('C3–B4')
})

test('phone: Palettes in a bottom sheet adds a symbol; find from the top adds one', async ({
  page,
}) => {
  await openEditor(page, 390, 844)
  const bar = toolbar(page)
  await bar.getByTestId('palettes-button').click()
  const sheet = page.getByRole('dialog', { name: 'Palettes' })
  await expect(sheet).toBeVisible()
  expect(Math.round((await sheet.boundingBox())!.height)).toBeLessThanOrEqual(530)
  await sheet.getByTestId('tile-dynamic-mp').click()
  await expect(page.locator('.score-page g.dynam')).toHaveCount(1)
  await sheet.getByRole('button', { name: 'Close' }).click()
  await expect(sheet).toBeHidden()

  // find opens over the top bar; a result adds its symbol
  await bar.getByRole('button', { name: 'Add a symbol, key, time…' }).click()
  const top = page.getByTestId('find-top')
  await expect(top.getByTestId('find-symbol')).toBeFocused()
  await page.keyboard.type('stacc')
  await expect(top.getByText('Adds at the caret · measure 1')).toBeVisible()
  await top.getByTestId('find-result').first().click()
  await expect(top).toBeHidden()
  await expect(page.locator('.score-page g.artic')).toHaveCount(1)
})
