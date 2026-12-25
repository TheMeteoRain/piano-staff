import { expect, test, type Page } from './test'
import { PIECES, storedPieces } from './pieces'

// The score editor's symbols (DESIGN.md, Score editor › Find a symbol,
// Palettes). The stored piece "short" has eight 4/4 measures of quarter
// notes in C major, C5 E5 G5 E5 over C3 E3 G3 E3.

test.describe.configure({ timeout: 120_000 })
test.use(storedPieces)

async function openEditor(page: Page) {
  await page.setViewportSize({ width: 1180, height: 820 })
  await page.goto('/')
  await page.getByRole('button', { name: `More for ${PIECES.short.title}` }).first().click()
  await page.getByRole('menuitem', { name: 'Edit' }).click()
  await expect(page.getByTestId('caret')).toBeVisible({ timeout: 60_000 })
}

const score = (page: Page) => page.locator('.score-page')
const measure = (page: Page, n: number) => score(page).locator('g.measure').nth(n - 1)
const staff = (page: Page, n: number, s = 1) => measure(page, n).locator('g.staff').nth(s - 1)
const status = (page: Page) => page.getByTestId('status-line')

/** Selects measures `from`–`to` of the upper staff with Shift arrows. */
async function selectMeasures(page: Page, from: number, to: number) {
  for (let i = 1; i < from; i++) await page.keyboard.press('Control+ArrowRight')
  await expect(status(page)).toContainText(`Measure ${from} · beat 1`)
  for (let i = from; i <= to; i++) await page.keyboard.press('Shift+ArrowRight')
  await page.keyboard.press('Shift+ArrowLeft')
  await expect(page.getByTestId('selection-label')).toHaveText(`Measures ${from}–${to}`)
}

async function saveAndReload(page: Page) {
  await page.keyboard.press('Control+s')
  await expect(page.getByTestId('save-line')).toHaveText(/saved at/)
  await page.reload()
  await expect(page.getByTestId('caret')).toBeVisible({ timeout: 60_000 })
}

test('Ctrl K finds a hairpin, previews it and adds it, then a key; Esc closes; each undoes; Save keeps them', async ({
  page,
}) => {
  await openEditor(page)
  await selectMeasures(page, 2, 3)

  await page.keyboard.press('Control+k')
  const find = page.getByTestId('find-symbol')
  await expect(find).toBeFocused()
  await find.fill('cre')
  const results = page.getByRole('listbox', { name: 'Symbols' })
  await expect(results.getByRole('option').first()).toContainText('Crescendo')
  await expect(results.getByRole('option').first()).toHaveAttribute('aria-selected', 'true')
  await expect(page.getByText('Adds to measures 2–3')).toBeVisible()
  await expect(page.getByText('Also in Palettes › Dynamics and Lines')).toBeVisible()
  await expect(status(page)).toContainText('Measures 2–3')
  // the chosen one shows on the score before it is added
  await expect(score(page).locator('g.hairpin.previewed')).toHaveCount(1)

  // Esc closes the list and the preview
  await find.press('Escape')
  await expect(results).toBeHidden()
  await expect(score(page).locator('.previewed')).toHaveCount(0)
  await expect(score(page).locator('g.hairpin')).toHaveCount(0)

  // ↓ chooses the next result, ↑ comes back; Enter adds
  await page.keyboard.press('Control+k')
  await find.fill('cre')
  await find.press('ArrowDown')
  await expect(results.getByRole('option').nth(1)).toHaveAttribute('aria-selected', 'true')
  await find.press('ArrowUp')
  await find.press('Enter')
  await expect(results).toBeHidden()
  await expect(score(page).locator('g.hairpin')).toHaveCount(1)
  await expect(score(page).locator('.previewed')).toHaveCount(0)

  // a key: D major from measure 2
  await page.keyboard.press('Control+k')
  await find.fill('d major')
  await expect(results.getByRole('option').first()).toContainText('D major')
  await expect(results.getByRole('option').first()).toContainText('Key signature · 2 sharps')
  await find.press('Enter')
  // two sharps on each staff
  await expect(measure(page, 2).locator('g.keyAccid')).toHaveCount(4)
  await expect(measure(page, 1).locator('g.keyAccid')).toHaveCount(0)

  await page.keyboard.press('Control+z')
  await expect(score(page).locator('g.keyAccid')).toHaveCount(0)
  await page.keyboard.press('Control+z')
  await expect(score(page).locator('g.hairpin')).toHaveCount(0)
  await page.keyboard.press('Control+Shift+z')
  await page.keyboard.press('Control+Shift+z')
  await expect(measure(page, 2).locator('g.keyAccid')).toHaveCount(4)
  await expect(score(page).locator('g.hairpin')).toHaveCount(1)

  await saveAndReload(page)
  await expect(measure(page, 2).locator('g.keyAccid')).toHaveCount(4)
  await expect(score(page).locator('g.hairpin')).toHaveCount(1)
})

test('a Palettes tile adds a dynamic at the caret; a dragged tile drops an articulation on a note; each undoes; Save keeps them', async ({
  page,
}) => {
  await openEditor(page)
  const button = page.getByTestId('palettes-button')
  await button.click()
  const panel = page.getByTestId('side-panel')
  await expect(panel.getByRole('heading', { name: 'Palettes' })).toBeVisible()
  await expect(button).toHaveAttribute('aria-pressed', 'true')
  await expect(page.getByText('search all symbols')).toBeVisible()

  // the caret is on measure 1's first note: mp goes under it
  await panel.getByTestId('tile-dynamic-mp').click()
  await expect(measure(page, 1).locator('g.dynam')).toHaveCount(1)

  // staccato dropped on measure 3's second note
  const head = staff(page, 3).locator('g.note .notehead').nth(1)
  await panel.getByTestId('tile-articulation-staccato').dragTo(head)
  await expect(measure(page, 3).locator('g.artic')).toHaveCount(1)
  await expect(status(page)).toContainText('E5 · quarter note · measure 3 · beat 2')

  await page.keyboard.press('Control+z')
  await expect(score(page).locator('g.artic')).toHaveCount(0)
  await page.keyboard.press('Control+z')
  await expect(score(page).locator('g.dynam')).toHaveCount(0)
  await page.keyboard.press('Control+Shift+z')
  await page.keyboard.press('Control+Shift+z')
  await expect(measure(page, 1).locator('g.dynam')).toHaveCount(1)
  await expect(measure(page, 3).locator('g.artic')).toHaveCount(1)

  // the search narrows the tiles; Esc closes the panel
  await panel.getByRole('searchbox', { name: 'Search palettes' }).fill('treble')
  await expect(panel.getByTestId('tile-clef-Treble clef')).toBeVisible()
  await expect(panel.getByTestId('tile-dynamic-mp')).toBeHidden()
  await panel.getByRole('searchbox', { name: 'Search palettes' }).blur()
  await page.keyboard.press('Escape')
  await expect(panel).toBeHidden()
  await expect(button).toHaveAttribute('aria-pressed', 'false')

  await saveAndReload(page)
  await expect(measure(page, 1).locator('g.dynam')).toHaveCount(1)
  await expect(measure(page, 3).locator('g.artic')).toHaveCount(1)
})
