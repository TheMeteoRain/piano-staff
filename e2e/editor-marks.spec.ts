import { expect, test, type Locator, type Page } from './test'
import { PIECES, storedPieces } from './pieces'

// The score editor's select mode (DESIGN.md, Score editor › Select by
// default, Marks): a click never writes, Write notes (N) turns note input
// on, and marks are selected, dragged, lengthened, swapped, flipped and
// deleted. The stored piece "short" has eight 4/4 measures of quarter
// notes, C5 E5 G5 E5 over C3 E3 G3 E3.

test.describe.configure({ timeout: 120_000 })
test.use(storedPieces)

async function openEditor(page: Page) {
  await page.setViewportSize({ width: 1180, height: 820 })
  await page.goto('/')
  await page.getByRole('button', { name: `More for ${PIECES.short.title}` }).first().click()
  await page.getByRole('menuitem', { name: 'Edit' }).click()
  await expect(page.getByTestId('caret')).toBeVisible({ timeout: 60_000 })
}

const measure = (page: Page, n: number) => page.locator('.score-page g.measure').nth(n - 1)
const staff = (page: Page, n: number, s = 1) => measure(page, n).locator('g.staff').nth(s - 1)
const status = (page: Page) => page.getByTestId('status-line')
const markBar = (page: Page) => page.getByTestId('mark-bar')
const dynam = (page: Page) => page.locator('.score-page g.dynam')
const hairpin = (page: Page) => page.locator('.score-page g.hairpin')

/** A point on a staff: over its `note`th note (0-based), `steps` half staff
 * spaces down from its top line. */
async function onStaff(page: Page, n: number, note: number, steps: number, s = 1) {
  const lines = staff(page, n, s).locator(':scope > path')
  let point = { x: 0, y: 0 }
  await expect(async () => {
    const top = (await lines.first().boundingBox({ timeout: 1000 }))!
    const bottom = (await lines.last().boundingBox({ timeout: 1000 }))!
    const head = (await staff(page, n, s)
      .locator('g.note .notehead')
      .nth(note)
      .boundingBox({ timeout: 1000 }))!
    const space = (bottom.y - top.y) / 4
    point = { x: head.x + head.width / 2, y: top.y + top.height / 2 + (steps * space) / 2 }
  }).toPass()
  return point
}

/** The middle of what a locator finds, once it is drawn. */
async function middle(target: Locator) {
  let point = { x: 0, y: 0 }
  await expect(async () => {
    const b = (await target.boundingBox({ timeout: 1000 }))!
    point = { x: b.x + b.width / 2, y: b.y + b.height / 2 }
  }).toPass()
  return point
}

/** Drags with the mouse from one point to another, letting go unless
 * `hold`. */
async function drag(page: Page, from: { x: number; y: number }, to: { x: number; y: number }, hold = false) {
  await page.mouse.move(from.x, from.y)
  await page.mouse.down()
  await page.mouse.move(from.x + 12, from.y, { steps: 2 })
  await page.mouse.move(to.x, to.y, { steps: 6 })
  if (!hold) await page.mouse.up()
}

/** mf at the start of measure 2 and a crescendo over measures 2–3, added
 * from the selection bar; then the selection is dropped. */
async function withMarks(page: Page) {
  await drag(page, await onStaff(page, 2, 0, 6), await onStaff(page, 3, 2, 6))
  await page.getByTestId('menu-dynamics').click()
  await page.getByRole('dialog', { name: 'Dynamics' }).getByRole('button', { name: 'mf' }).click()
  await page.getByTestId('menu-hairpins').click()
  await page
    .getByRole('dialog', { name: 'Hairpins' })
    .getByRole('button', { name: 'Crescendo' })
    .click()
  await page.keyboard.press('Escape')
  await expect(page.getByTestId('selection-bar')).toBeHidden()
  await expect(dynam(page)).toHaveCount(1)
  await expect(hairpin(page)).toHaveCount(1)
}

test('a click in select mode never writes; N turns on note input, then a click adds a note', async ({
  page,
}) => {
  await openEditor(page)
  const write = page.getByTestId('write-notes')
  await expect(write).toHaveText(/Write notes/)
  await expect(write).toHaveAttribute('aria-pressed', 'false')
  // above the staff over measure 2's second note: no ghost, and a click
  // only places the caret
  const a5 = await onStaff(page, 2, 1, -2)
  await page.mouse.move(a5.x, a5.y)
  await expect(page.getByTestId('ghost-card')).toBeHidden()
  await page.mouse.click(a5.x, a5.y)
  await expect(status(page)).toContainText('Measure 2 · beat 2')
  await expect(page.getByTestId('open')).toBeVisible()
  // letters write nothing either
  await page.keyboard.press('d')
  await expect(page.getByTestId('open')).toBeVisible()

  await page.keyboard.press('n')
  await expect(write).toHaveText(/Writing notes/)
  await expect(write).toHaveAttribute('aria-pressed', 'true')
  await page.mouse.move(a5.x + 1, a5.y)
  await expect(page.getByTestId('ghost-card')).toHaveText('A5 · quarter')
  await expect(status(page)).toContainText('Writing notes · measure 2 · beat 2 · A5 · quarter note')
  await page.mouse.click(a5.x, a5.y)
  await expect(page.locator('.score-page .just-added')).toHaveCount(1)
  await expect(page.getByTestId('save')).toBeEnabled()
  // Esc leaves note input
  await page.keyboard.press('Escape')
  await expect(write).toHaveAttribute('aria-pressed', 'false')
})

test('a hairpin is selected with a click and lengthened by its handle; undo', async ({ page }) => {
  await openEditor(page)
  await withMarks(page)
  const at = await middle(hairpin(page))
  // the pointer over it shows the accent at 60% before the click
  await page.mouse.move(at.x, at.y)
  await expect(page.locator('.score-page g.hairpin.hover-target')).toHaveCount(1)
  await page.mouse.click(at.x, at.y)
  await expect(page.getByTestId('mark-name')).toHaveText('Crescendo')
  await expect(status(page)).toContainText('Crescendo · measures 2–3 · under the staff')
  await expect(page.locator('.score-page g.hairpin.just-added')).toHaveCount(1)
  await expect(page.getByTestId('mark-handle-start')).toBeVisible()

  // the end onto measure 4's third note
  const end = await middle(page.getByTestId('mark-handle-stop'))
  const to = await onStaff(page, 4, 2, 6)
  await drag(page, end, { x: to.x, y: end.y })
  await expect(status(page)).toContainText('Crescendo · measures 2–4')
  await page.keyboard.press('Control+z')
  await expect(status(page)).toContainText('Crescendo · measures 2–3')
})

test('mf is dragged to another beat; Esc puts a drag back; undo', async ({ page }) => {
  await openEditor(page)
  await withMarks(page)
  const from = await middle(dynam(page))
  const to = await onStaff(page, 3, 1, 6)
  await drag(page, from, { x: to.x, y: from.y }, true)
  await expect(page.getByTestId('mark-card')).toHaveText('Measure 3 · beat 2')
  await expect(page.getByTestId('mark-lead')).toBeVisible()
  await expect(status(page)).toContainText('mf → measure 3 · beat 2 · under the staff')
  await expect(page.locator('.score-page .mark-source')).toHaveCount(1)
  await page.mouse.up()
  await expect(status(page)).toContainText('mf · measure 3 · beat 2')
  await expect(measure(page, 3).locator('g.dynam')).toHaveCount(1)

  // a drag put back with Esc changes nothing
  const again = await middle(dynam(page))
  const away = await onStaff(page, 4, 2, 6)
  await drag(page, again, { x: away.x, y: again.y }, true)
  await expect(page.getByTestId('mark-card')).toHaveText('Measure 4 · beat 3')
  await page.keyboard.press('Escape')
  await page.mouse.up()
  await expect(page.getByTestId('mark-card')).toBeHidden()
  await expect(status(page)).toContainText('mf · measure 3 · beat 2')
  await expect(page.locator('.score-page .mark-source')).toHaveCount(0)

  await page.keyboard.press('Control+z')
  await expect(measure(page, 2).locator('g.dynam')).toHaveCount(1)
})

test('the mark bar swaps mf for f; X flips; Del deletes; each undoes; Save keeps them after a reload', async ({
  page,
}) => {
  await openEditor(page)
  await withMarks(page)
  const at = await middle(dynam(page))
  await page.mouse.click(at.x, at.y)
  await expect(page.getByTestId('mark-name')).toHaveText('mf · dynamic')
  await markBar(page).getByTestId('menu-dynamics').click()
  await page.getByRole('dialog', { name: 'Dynamics' }).getByRole('button', { name: 'f', exact: true }).click()
  await expect(page.getByTestId('mark-name')).toHaveText('f · dynamic')
  await page.keyboard.press('Control+z')
  await expect(page.getByTestId('mark-name')).toHaveText('mf · dynamic')
  await page.keyboard.press('Control+Shift+z')
  await expect(page.getByTestId('mark-name')).toHaveText('f · dynamic')

  await page.keyboard.press('x')
  await expect(status(page)).toContainText('f · measure 2 · beat 1 · above the staff')

  // the hairpin goes with Del, and comes back with undo
  await expect(async () => {
    // it moves as the flipped f is engraved
    const pin = await middle(hairpin(page))
    await page.mouse.click(pin.x, pin.y)
    await expect(page.getByTestId('mark-name')).toHaveText('Crescendo', { timeout: 1_500 })
  }).toPass()
  await page.keyboard.press('Delete')
  await expect(hairpin(page)).toHaveCount(0)
  await expect(markBar(page)).toBeHidden()
  await page.keyboard.press('Control+z')
  await expect(hairpin(page)).toHaveCount(1)
  await page.keyboard.press('Control+Shift+z')
  await expect(hairpin(page)).toHaveCount(0)

  await page.keyboard.press('Control+s')
  await expect(page.getByTestId('save-line')).toHaveText(/saved at/)
  await page.reload()
  await expect(page.getByTestId('caret')).toBeVisible({ timeout: 60_000 })
  await expect(hairpin(page)).toHaveCount(0)
  const kept = await middle(dynam(page))
  await page.mouse.click(kept.x, kept.y)
  await expect(page.getByTestId('mark-name')).toHaveText('f · dynamic')
  await expect(status(page)).toContainText('above the staff')
})

test.describe('on a touch screen', () => {
  test.use({ hasTouch: true })

  /** Sends a finger's pointer event at a page point. */
  const finger = (
    page: Page,
    type: 'pointerdown' | 'pointermove' | 'pointerup',
    at: { x: number; y: number },
  ) =>
    page.evaluate(
      ([type, x, y]) => {
        document.elementFromPoint(x, y)!.dispatchEvent(
          new PointerEvent(type, {
            pointerType: 'touch',
            pointerId: 7,
            isPrimary: true,
            clientX: x,
            clientY: y,
            bubbles: true,
          }),
        )
      },
      [type, at.x, at.y] as const,
    )

  test('a tap selects a mark, a drag moves it, and a finger writing notes adds one', async ({
    page,
  }) => {
    await openEditor(page)
    await withMarks(page)
    const at = await middle(dynam(page))
    await finger(page, 'pointerdown', at)
    await finger(page, 'pointerup', at)
    await expect(page.getByTestId('mark-name')).toHaveText('mf · dynamic')

    // a drag that starts on the selected mark moves it
    const to = await onStaff(page, 3, 1, 6)
    await finger(page, 'pointerdown', at)
    await finger(page, 'pointermove', { x: at.x + 20, y: at.y })
    await finger(page, 'pointermove', { x: to.x, y: at.y })
    await expect(page.getByTestId('mark-card')).toHaveText('Measure 3 · beat 2')
    await finger(page, 'pointerup', { x: to.x, y: at.y })
    await expect(status(page)).toContainText('mf · measure 3 · beat 2')

    // with Write notes on, a finger aims the note and lifting adds it
    await page.getByTestId('write-notes').click()
    const a5 = await onStaff(page, 5, 1, -2)
    await finger(page, 'pointerdown', a5)
    await expect(page.getByTestId('ghost-card')).toHaveText('A5 · quarter')
    await finger(page, 'pointermove', { x: a5.x, y: a5.y + 1 })
    await finger(page, 'pointerup', { x: a5.x, y: a5.y + 1 })
    await expect(page.getByTestId('ghost-card')).toBeHidden()
    await expect(page.locator('.score-page .just-added')).toHaveCount(1)
    await expect(staff(page, 5).locator('g.note')).toHaveCount(4)
  })
})
