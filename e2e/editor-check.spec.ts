import { expect, test, type Page } from './test'
import { newPieceBy } from './pieces'

// To check in the score editor (DESIGN.md, Score editor › To check, The
// printed original), on a piece read by the fake photo reader
// (packages/platform-fake): six measures of 4/4 from two photos, where
// measure 4 (photo 1, line 2) holds three beats and the line of measures
// 5–6 (photo 2, line 2) was read with low confidence.

test.describe.configure({ timeout: 120_000 })

// small photos of printed music: staff lines drawn on a canvas in the page
async function photos(page: Page, n: number) {
  const urls = await page.evaluate((count) => {
    return Array.from({ length: count }, () => {
      const c = document.createElement('canvas')
      c.width = 240
      c.height = 300
      const g = c.getContext('2d')!
      g.fillStyle = '#fff'
      g.fillRect(0, 0, 240, 300)
      g.fillStyle = '#222'
      for (let s = 0; s < 2; s++)
        for (let l = 0; l < 5; l++) g.fillRect(16, 30 + s * 90 + l * 7, 208, 1)
      return c.toDataURL('image/png')
    })
  }, n)
  return urls.map((url, i) => ({
    name: `photo-${i + 1}.png`,
    mimeType: 'image/png',
    buffer: Buffer.from(url.split(',')[1]!, 'base64'),
  }))
}

/** Reads two photos to Ready, with the title typed in Score details unless `title` is empty. */
async function ready(page: Page, title = 'Read from photos') {
  await page.addInitScript(() =>
    localStorage.setItem('dev:fake-photo-reader', '{}'),
  )
  await page.setViewportSize({ width: 1180, height: 820 })
  await page.goto('/')
  await newPieceBy(page, 'import')
  await page.getByTestId('photo-input').setInputFiles(await photos(page, 2))
  await page
    .getByRole('dialog', { name: '2 photos' })
    .getByRole('button', { name: 'Transcribe 2 photos' })
    .click()
  // Maestro at work ends at Ready
  const dialog = page.getByRole('dialog', { name: 'Ready' })
  await expect(dialog).toBeVisible({ timeout: 30_000 })
  if (title) {
    await dialog.getByRole('radio', { name: 'Score details' }).click()
    await dialog.getByLabel('Title').fill(title)
  }
  return dialog
}

/** Opens the read score: Open score adds it and opens it in the editor. */
async function openRead(page: Page) {
  const dialog = await ready(page)
  await dialog.getByRole('button', { name: 'Open score' }).click()
  await expect(page).toHaveURL(/\/edit\/[\w-]+$/, { timeout: 30_000 })
  await expect(page.getByTestId('caret')).toBeVisible({ timeout: 60_000 })
}

const panel = (page: Page) => page.getByTestId('side-panel')
const openRows = (page: Page) => page.getByTestId('check-row')
const fixedRows = (page: Page) => page.getByTestId('fixed-row')
const status = (page: Page) => page.getByTestId('status-line')

test('a piece Maestro read opens with To check at its first issue, and the printed original shows and hides', async ({
  page,
}) => {
  await openRead(page)
  await expect(panel(page).getByRole('radio', { name: 'To check · 2' })).toBeChecked()
  await expect(page.getByTestId('to-check-count')).toHaveText('2')
  await expect(openRows(page)).toHaveText([
    /Measure 4 doesn’t add up\s*3 of 4 beats · photo 1, line 2/,
    /Maestro 8 was less confident\s*Measures 5–6 · photo 2, line 2/,
  ])
  // the caret starts at the first issue, in the accent wash, with its
  // measure in ember
  await expect(openRows(page).first()).toHaveAttribute('aria-current', 'true')
  await expect(status(page)).toHaveText('Measure 4 · 3 of 4 beats · one beat short')
  await expect(page.getByTestId('off-band')).toHaveCount(1)
  await expect(page.getByTestId('measure-fill')).toHaveText('3 of 4 beats')
  await expect(page.getByTestId('measure-fill')).toHaveClass(/text-warn/)

  const original = page.getByTestId('printed-original')
  await expect(original).toContainText('Printed original · photo 1, line 2')
  await expect(original.getByRole('img')).toBeVisible()
  await original.getByRole('button', { name: 'Hide' }).click()
  await expect(original).toBeHidden()
  const toggle = panel(page).getByRole('switch', { name: 'Printed original' })
  await expect(toggle).not.toBeChecked()
  await toggle.click()
  await expect(original).toBeVisible()
  await toggle.click()
  await expect(original).toBeHidden()

  // closed, it comes back from the To check button
  await panel(page).getByRole('button', { name: 'Close' }).click()
  await expect(panel(page)).toBeHidden()
  await page.getByTestId('to-check-button').click()
  await expect(panel(page).getByRole('radio', { name: 'To check · 2' })).toBeChecked()
})

test('Alt ↓ goes to the next issue; fixing a measure moves its row under the divider', async ({
  page,
}) => {
  await openRead(page)
  await page.keyboard.press('Alt+ArrowDown')
  await expect(openRows(page).nth(1)).toHaveAttribute('aria-current', 'true')
  await expect(status(page)).toContainText('Measure 5')
  await expect(page.getByTestId('printed-original')).toContainText('photo 2, line 2')
  // a less confident line is marked as right from its row
  await panel(page).getByRole('button', { name: 'Mark them as right' }).click()
  await expect(fixedRows(page)).toHaveText([/Measures 5–6 checked\s*You marked them as right/])
  await expect(page.getByTestId('to-check-count')).toHaveText('1')

  // back to measure 4: a half note on beat 3 makes it add up
  await page.keyboard.press('Alt+ArrowDown')
  await expect(status(page)).toContainText('Measure 4')
  await page.keyboard.press('ArrowRight')
  await page.keyboard.press('ArrowRight')
  await page.keyboard.press('6')
  await page.keyboard.press('n')
  await page.keyboard.press('c')
  await expect(openRows(page)).toHaveCount(0)
  await expect(fixedRows(page).first()).toHaveText(/Measure 4 fixed\s*You changed 1 note/)
  await expect(page.getByTestId('off-band')).toHaveCount(0)
  await expect(panel(page)).toContainText('All checked')
  await expect(panel(page).getByRole('radio', { name: 'To check', exact: true })).toBeChecked()
  await expect(page.getByTestId('to-check-count')).toBeHidden()
  // undone, it is open again
  await page.keyboard.press('Control+z')
  await expect(openRows(page)).toHaveText([/Measure 4 doesn’t add up/])
})

test('Open score with no title adds it as Untitled score and opens the editor at its first issue', async ({
  page,
}) => {
  const dialog = await ready(page, '')
  await dialog.getByRole('button', { name: 'Open score' }).click()
  await expect(page).toHaveURL(/\/edit\/[\w-]+$/, { timeout: 30_000 })
  await expect(page.getByTestId('caret')).toBeVisible({ timeout: 60_000 })
  await expect(status(page)).toContainText('Measure 4')
  await expect(panel(page).getByRole('radio', { name: 'To check · 2' })).toBeChecked()
  await expect(page.getByText('Untitled score').first()).toBeVisible()
  // the piece is in the library, and the reading is done
  await page.getByRole('button', { name: 'Library' }).click()
  // a read score starts in Backlog; the Library shows it there, picked
  await expect(page.getByRole('group', { name: 'Stage' }).getByRole('button', { name: /^Backlog 1/ })).toHaveAttribute('aria-pressed', 'true')
  await expect(page.getByRole('button', { name: /^Preview ./ })).toContainText('Untitled score')
  await expect(
    page.getByRole('button', { name: 'More for Untitled score' }).first(),
  ).toBeVisible({ timeout: 30_000 })
  await expect(page.getByRole('region', { name: 'Import from photos' })).toBeHidden()
})

test.describe('on a touch screen', () => {
  test.use({ hasTouch: true })

  test('To check floats over the page on portrait tablet and opens as a bottom sheet on phone', async ({
    page,
  }) => {
    await openRead(page)
    await page.setViewportSize({ width: 834, height: 1194 })
    await expect(panel(page)).toBeVisible()
    expect(Math.round((await panel(page).boundingBox())!.width)).toBe(332)
    await panel(page).getByRole('button', { name: 'Close' }).click()
    await page.getByRole('button', { name: 'To check, 2 open' }).click()
    await expect(panel(page).getByRole('radio', { name: 'To check · 2' })).toBeChecked()

    await page.setViewportSize({ width: 390, height: 844 })
    const sheet = page.getByRole('dialog', { name: 'To check' })
    await expect(sheet.getByRole('radio', { name: 'To check · 2' })).toBeChecked()
    await expect(openRows(page)).toHaveCount(2)
    await sheet.getByRole('button', { name: 'Close' }).click()
    await expect(sheet).toBeHidden()
    const button = page.getByRole('button', { name: 'To check, 2 open' })
    expect(Math.round((await button.boundingBox())!.width)).toBe(44)
    await button.click()
    await expect(sheet).toBeVisible()
  })
})
