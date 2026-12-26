import { expect, test, type Page } from './test'
import { PIECES, storedPieces } from './pieces'

// The score editor's mouse input and selection (DESIGN.md, Score editor ›
// Mouse, Selection). The stored piece "short" has eight 4/4 measures of
// quarter notes, C5 E5 G5 E5 over C3 E3 G3 E3.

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
const bar = (page: Page) => page.getByTestId('selection-bar')

/** A point on a staff: over its `note`th note (0-based), `steps` half staff
 * spaces down from its top line. */
async function onStaff(page: Page, n: number, note: number, steps: number, s = 1) {
  const lines = staff(page, n, s).locator(':scope > path')
  // the page is swapped while an edit is engraved again: read it once it's in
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

/** Drags across measures from one point to another. */
async function drag(page: Page, from: { x: number; y: number }, to: { x: number; y: number }) {
  await page.mouse.move(from.x, from.y)
  await page.mouse.down()
  await page.mouse.move(from.x + 20, from.y, { steps: 2 })
  await page.mouse.move(to.x, to.y, { steps: 4 })
  await page.mouse.up()
}

test('the pointer shows the note a click adds; Shift-click adds to the chord, right-click a rest', async ({
  page,
}) => {
  await openEditor(page)
  // with note input on (N)
  await page.keyboard.press('n')
  // a space above the staff, over measure 2's second note: A5
  const a5 = await onStaff(page, 2, 1, -2)
  await page.mouse.move(a5.x, a5.y)
  await expect(page.getByTestId('ghost-card')).toHaveText('A5 · quarter')
  await expect(status(page)).toContainText('Writing notes · measure 2 · beat 2 · A5 · quarter note')
  await expect(page.getByTestId('measure-hover')).toBeVisible()
  await page.mouse.click(a5.x, a5.y)
  await expect(page.locator('.score-page .just-added')).toHaveCount(1)
  await expect(page.getByRole('button', { name: 'A5', exact: true })).toHaveClass(/ring-piano-correct/)
  await expect(staff(page, 2).locator('g.note')).toHaveCount(4)

  // Shift-click a third higher at the same place: C6 joins it
  const c6 = await onStaff(page, 2, 1, -4)
  await page.keyboard.down('Shift')
  await page.mouse.click(c6.x, c6.y)
  await page.keyboard.up('Shift')
  await expect(page.locator('.score-page .just-added')).toHaveCount(2)
  await expect(staff(page, 2).locator('g.note')).toHaveCount(5)

  // right-click over the third note: a rest in its place
  const third = await onStaff(page, 2, 3, -3)
  await page.mouse.click(third.x, third.y, { button: 'right' })
  await expect(staff(page, 2).locator('g.rest')).toHaveCount(1)

  // each undoes on its own
  await page.keyboard.press('Control+z')
  await expect(staff(page, 2).locator('g.rest')).toHaveCount(0)
  await page.keyboard.press('Control+z')
  await expect(staff(page, 2).locator('g.note')).toHaveCount(4)
  await page.keyboard.press('Control+z')
  await expect(page.getByTestId('save')).toBeDisabled()
})

test('a click selects a note; a drag selects measures, Ctrl every staff, Shift arrows extend', async ({
  page,
}) => {
  await openEditor(page)
  const head = await onStaff(page, 3, 1, 1)
  await page.mouse.click(head.x, head.y)
  await expect(status(page)).toContainText('Measure 3 · beat 2')
  await expect(page.locator('.score-page .just-added')).toHaveCount(1)
  await expect(bar(page)).toBeHidden()

  await drag(page, await onStaff(page, 2, 0, 6), await onStaff(page, 3, 2, 6))
  await expect(page.getByTestId('selection-label')).toHaveText('Measures 2–3')
  await expect(status(page)).toContainText('Measures 2–3 · treble · 8 notes selected')
  await expect(page.locator('.score-page .just-added')).toHaveCount(8)
  await expect(page.getByTestId('range-wash')).toHaveCount(1)
  await page.keyboard.press('Shift+ArrowRight')
  await expect(page.getByTestId('selection-label')).toHaveText('Measures 2–4')
  // the bar floats above the range and never covers it
  const wash = (await page.getByTestId('range-wash').boundingBox())!
  const above = (await bar(page).boundingBox())!
  expect(above.y + above.height).toBeLessThan(wash.y)
  await page.keyboard.press('Escape')
  await expect(bar(page)).toBeHidden()

  await page.keyboard.down('Control')
  await drag(page, await onStaff(page, 5, 0, 6), await onStaff(page, 6, 2, 6))
  await page.keyboard.up('Control')
  await expect(status(page)).toContainText('Measures 5–6 · both staves · 16 notes selected')
})

test('the dynamics menu adds mf and S slurs; each undoes; Save keeps them after a reload', async ({
  page,
}) => {
  await openEditor(page)
  await drag(page, await onStaff(page, 2, 0, 6), await onStaff(page, 3, 2, 6))
  await expect(bar(page)).toBeVisible()
  await page.getByTestId('menu-dynamics').click()
  const menu = page.getByRole('dialog', { name: 'Dynamics' })
  await expect(menu).toContainText('Adds at the start of measure 2, under the staff')
  await expect(status(page)).toContainText('choose a dynamic')
  await menu.getByRole('button', { name: 'mf' }).click()
  await expect(menu).toBeHidden()
  await expect(page.locator('.score-page g.dynam')).toHaveCount(1)
  await page.getByTestId('menu-dynamics').click()
  await expect(menu.getByRole('button', { name: 'mf' })).toHaveAttribute('aria-pressed', 'true')
  await page.keyboard.press('Escape')
  await expect(menu).toBeHidden()
  await expect(bar(page)).toBeVisible()

  await page.keyboard.press('s')
  await expect(page.locator('.score-page g.slur')).toHaveCount(1)
  await page.keyboard.press('Control+z')
  await expect(page.locator('.score-page g.slur')).toHaveCount(0)
  await page.keyboard.press('Control+z')
  await expect(page.locator('.score-page g.dynam')).toHaveCount(0)
  await page.keyboard.press('Control+Shift+z')
  await page.keyboard.press('Control+Shift+z')
  await expect(page.locator('.score-page g.slur')).toHaveCount(1)
  await expect(page.locator('.score-page g.dynam')).toHaveCount(1)

  await page.keyboard.press('Control+s')
  await expect(page.getByTestId('save-line')).toHaveText(/saved at/)
  await page.reload()
  await expect(page.getByTestId('caret')).toBeVisible({ timeout: 60_000 })
  await expect(page.locator('.score-page g.slur')).toHaveCount(1)
  await expect(page.locator('.score-page g.dynam')).toHaveCount(1)
})

test('copies measures and pastes them at the caret; undo; Save keeps them after a reload', async ({
  page,
}) => {
  await openEditor(page)
  // measure 1's upper staff: an eighth D and an eighth rest over the C
  await page.keyboard.press('4')
  await page.keyboard.press('n')
  await page.keyboard.press('d')
  await expect(staff(page, 1).locator('g.rest')).toHaveCount(1)
  await page.keyboard.press('Control+ArrowLeft')
  await page.keyboard.press('Shift+ArrowRight')
  await page.keyboard.press('Shift+ArrowLeft')
  await expect(page.getByTestId('selection-label')).toHaveText('Measure 1')
  await page.keyboard.press('Control+c')
  await page.keyboard.press('Escape')
  for (let i = 0; i < 3; i++) await page.keyboard.press('Control+ArrowRight')
  await expect(status(page)).toContainText(/measure 4 · beat 1/i)
  await page.keyboard.press('Control+v')
  await expect(staff(page, 4).locator('g.rest')).toHaveCount(1)
  await expect(page.getByTestId('selection-label')).toHaveText('Measure 4')
  await page.keyboard.press('Control+z')
  await expect(staff(page, 4).locator('g.rest')).toHaveCount(0)
  await page.keyboard.press('Control+Shift+z')
  await expect(staff(page, 4).locator('g.rest')).toHaveCount(1)

  await page.keyboard.press('Control+s')
  await expect(page.getByTestId('save-line')).toHaveText(/saved at/)
  await page.reload()
  await expect(page.getByTestId('caret')).toBeVisible({ timeout: 60_000 })
  await expect(staff(page, 4).locator('g.rest')).toHaveCount(1)
})

test('a click over a rest adds the note there; over a notehead it selects, with no bar', async ({
  page,
}) => {
  await openEditor(page)
  // with note input on (N)
  await page.keyboard.press('n')
  // right-click the second note of measure 2: a rest in its place
  const second = await onStaff(page, 2, 1, 1)
  await page.mouse.click(second.x, second.y, { button: 'right' })
  const rest = staff(page, 2).locator('g.rest')
  await expect(rest).toHaveCount(1)
  // over the rest, a C5: the ghost shows, and a click adds it in place of the rest
  const c5 = { x: 0, y: (await onStaff(page, 2, 0, 3)).y }
  // read again while the page is swapped, as in onStaff
  await expect(async () => {
    const box = (await rest.boundingBox({ timeout: 1000 }))!
    c5.x = box.x + box.width / 2
  }).toPass()
  await page.mouse.move(c5.x, c5.y)
  await expect(page.getByTestId('ghost-card')).toHaveText('C5 · quarter')
  await page.mouse.click(c5.x, c5.y)
  await expect(rest).toHaveCount(0)
  await expect(staff(page, 2).locator('g.note')).toHaveCount(4)

  // over a notehead the ghost hides; a click selects that note, with no bar
  const head = await onStaff(page, 3, 0, 3)
  await page.mouse.move(head.x, head.y)
  await expect(page.getByTestId('ghost-card')).toBeHidden()
  await page.mouse.click(head.x, head.y)
  await expect(status(page)).toContainText('measure 3 · beat 1')
  await expect(staff(page, 3).locator('g.note')).toHaveCount(4)
  await expect(bar(page)).toBeHidden()
  // Shift-click a second note: the measures between take the bar
  const later = await onStaff(page, 5, 1, 1)
  await page.keyboard.down('Shift')
  await page.mouse.click(later.x, later.y)
  await page.keyboard.up('Shift')
  await expect(page.getByTestId('selection-label')).toHaveText('Measures 3–5')
  await expect(status(page)).toContainText('treble')
})

test('copy and paste carry the slur and the dynamic', async ({ page }) => {
  await openEditor(page)
  await drag(page, await onStaff(page, 2, 0, 6), await onStaff(page, 3, 2, 6))
  await page.getByTestId('menu-dynamics').click()
  await page
    .getByRole('dialog', { name: 'Dynamics' })
    .getByRole('button', { name: 'f', exact: true })
    .click()
  await page.keyboard.press('s')
  await expect(page.locator('.score-page g.slur')).toHaveCount(1)
  await expect(page.locator('.score-page g.dynam')).toHaveCount(1)
  await page.keyboard.press('Control+c')
  await drag(page, await onStaff(page, 5, 0, 6), await onStaff(page, 6, 2, 6))
  await expect(page.getByTestId('selection-label')).toHaveText('Measures 5–6')
  await page.keyboard.press('Control+v')
  // the pasted slur starts in measure 5 (drawn in two pieces where the line
  // breaks after it)
  await expect(measure(page, 5).locator('g.slur')).toHaveCount(1)
  await expect(measure(page, 2).locator('g.slur')).toHaveCount(1)
  await expect(page.locator('.score-page g.dynam')).toHaveCount(2)
  await expect(measure(page, 5).locator('g.dynam')).toHaveCount(1)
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
  const tap = async (page: Page, at: { x: number; y: number }) => {
    await finger(page, 'pointerdown', at)
    await finger(page, 'pointerup', at)
  }
  const middle = async (page: Page, testId: string) => {
    const b = (await page.getByTestId(testId).boundingBox())!
    return { x: b.x + b.width / 2, y: b.y + b.height / 2 }
  }

  test('a tap selects a note or places the caret, never adds; a drag selects nothing', async ({
    page,
  }) => {
    await openEditor(page)
    await tap(page, await onStaff(page, 3, 1, 1))
    await expect(status(page)).toContainText('Measure 3 · beat 2')
    await expect(page.locator('.score-page .just-added')).toHaveCount(1)
    // above the staff, between notes: the caret goes there, no note is added
    await tap(page, await onStaff(page, 4, 2, -3))
    await expect(status(page)).toContainText('Measure 4')
    await expect(staff(page, 4).locator('g.note')).toHaveCount(4)
    await expect(page.locator('.score-page .just-added')).toHaveCount(0)
    await expect(page.getByTestId('ghost-card')).toBeHidden()
    // a drag is a scroll, not a selection
    const from = await onStaff(page, 2, 0, 6)
    await finger(page, 'pointerdown', from)
    await finger(page, 'pointermove', { x: from.x + 120, y: from.y })
    await finger(page, 'pointerup', { x: from.x + 120, y: from.y })
    await expect(bar(page)).toBeHidden()
  })

  test('a long press selects the measure; its handles extend it; a tap outside clears it', async ({
    page,
  }) => {
    await openEditor(page)
    const two = await onStaff(page, 2, 1, 6)
    await finger(page, 'pointerdown', two)
    await expect(page.getByTestId('selection-label')).toHaveText('Measure 2')
    await finger(page, 'pointerup', two)
    await expect(page.getByTestId('range-handle-from')).toBeVisible()
    // the end handle onto measure 4: measures 2–4
    await finger(page, 'pointerdown', await middle(page, 'range-handle-to'))
    const four = await onStaff(page, 4, 3, 6)
    await finger(page, 'pointermove', four)
    await finger(page, 'pointerup', four)
    await expect(page.getByTestId('selection-label')).toHaveText('Measures 2–4')
    await expect(status(page)).toContainText('treble')
    // onto the lower staff: both staves
    await finger(page, 'pointerdown', await middle(page, 'range-handle-to'))
    const low = await onStaff(page, 4, 3, 4, 2)
    await finger(page, 'pointermove', low)
    await finger(page, 'pointerup', low)
    await expect(status(page)).toContainText('Measures 2–4 · both staves')
    // a tap inside keeps it, a tap outside clears it
    await tap(page, await onStaff(page, 3, 1, -3))
    await expect(bar(page)).toBeVisible()
    await tap(page, await onStaff(page, 6, 1, -3))
    await expect(bar(page)).toBeHidden()
    await expect(page.getByTestId('range-handle-from')).toBeHidden()
  })

  test('on a phone the bar docks over the input panel, its menus as sheets', async ({
    page,
  }) => {
    await openEditor(page)
    await page.setViewportSize({ width: 390, height: 844 })
    const one = await onStaff(page, 1, 1, 6)
    await finger(page, 'pointerdown', one)
    await expect(page.getByTestId('selection-label')).toHaveText('Measure 1')
    await finger(page, 'pointerup', one)
    const docked = bar(page)
    for (const name of [
      'Slur',
      'Dynamics',
      'Articulations',
      'Hairpins',
      'Copy',
      'More',
    ])
      await expect(
        docked.getByRole('button', { name, exact: true }),
      ).toBeVisible()
    await expect(status(page)).toBeHidden()
    // 8px from the screen's edges, never scrolling sideways
    const box = (await docked.boundingBox())!
    expect(Math.round(box.x)).toBe(8)
    expect(Math.round(box.x + box.width)).toBe(390 - 8)
    expect(
      await docked.evaluate((el) => el.scrollWidth <= el.clientWidth),
    ).toBe(true)

    await docked.getByRole('button', { name: 'More' }).click()
    const sheet = page.getByRole('dialog', { name: 'Measure 1' })
    await expect(sheet.getByRole('button').first()).toHaveText('Up a step')
    await sheet.getByRole('button', { name: 'Up a step' }).click()
    await expect(sheet).toBeHidden()
    await docked.getByRole('button', { name: 'Dynamics' }).click()
    await page
      .getByRole('dialog', { name: 'Dynamics' })
      .getByRole('button', { name: 'p', exact: true })
      .click()
    await expect(page.locator('.score-page g.dynam')).toHaveCount(1)

    await docked.getByRole('button', { name: 'Clear the selection' }).click()
    await expect(bar(page)).toBeHidden()
    await expect(status(page)).toBeVisible()
  })
})
