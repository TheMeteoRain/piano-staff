import { expect, test, type Page } from './test'
import { countSounds } from './fake-midi'

// The Notes on the staff sheet (FEATURES.md › Notes on the staff): the
// Treble | Bass | Grand staff switch, kept for next time; the chart; the learner's
// own landmarks; the phone layout.

test.describe.configure({ timeout: 90_000 })

const SHEET = '/exercises/cheat-sheets/notes-on-the-staff'
const column = (page: Page, note: string) =>
  page.locator(`[data-note="${note}"]`)
const staffSwitch = (page: Page) =>
  page.getByRole('radiogroup', { name: 'Staff' })
const landmarksLine = (page: Page) => page.getByTestId('landmarks-line')

test('opens on the staff it is given, switches, and keeps the choice', async ({
  page,
}) => {
  await page.goto(`${SHEET}?topic=notes-bass`)
  await expect(
    page.getByRole('heading', { name: 'Notes on the staff', level: 1 }),
  ).toBeVisible()
  await expect(
    staffSwitch(page).getByRole('radio', { name: 'Bass' }),
  ).toBeChecked()
  // bass: C2 to middle C
  await expect(page.getByRole('group', { name: /staff$/ }).getByRole('button')).toHaveCount(15)
  await expect(column(page, 'C2')).toBeAttached()
  await expect(landmarksLine(page)).toContainText('bass F, middle C')
  await expect(page.getByText('G B D F A')).toBeVisible()

  await staffSwitch(page).getByRole('radio', { name: 'Grand staff' }).click()
  await expect(page).toHaveURL(/\?topic=notes-mixed$/)
  await expect(page.getByRole('group', { name: /staff$/ }).getByRole('button')).toHaveCount(29)
  // both staves' lines and spaces
  await expect(page.getByText('Treble lines')).toBeVisible()
  await expect(page.getByText('Bass spaces')).toBeVisible()

  // opened without a staff, it starts on the one shown last
  await page.goto(SHEET)
  await expect(
    staffSwitch(page).getByRole('radio', { name: 'Grand staff' }),
  ).toBeChecked()
  await expect(page).toHaveURL(/\?topic=notes-mixed$/)

  await staffSwitch(page).getByRole('radio', { name: 'Treble' }).click()
  await expect(page.getByRole('group', { name: /staff$/ }).getByRole('button')).toHaveCount(15)
  await expect(column(page, 'C4')).toBeAttached()
  await expect(column(page, 'C6')).toBeAttached()
  await expect(page.getByText('E G B D F')).toBeVisible()
  await expect(page.getByText('F A C E')).toBeVisible()
})

test('the learner chooses and resets their landmarks, kept per staff', async ({
  page,
}) => {
  await page.goto(`${SHEET}?topic=notes-treble`)
  await expect(landmarksLine(page)).toHaveText(/Landmarks\s*middle C, treble G/)
  await expect(column(page, 'C4')).toHaveAccessibleName('C4, middle C')

  await page.getByRole('button', { name: 'Choose landmarks' }).click()
  await expect(page.getByTestId('choosing-landmarks')).toContainText(
    "Tap the notes you want as landmarks.",
  )
  await expect(page.getByTestId('landmark-circle')).toHaveCount(15)
  await expect(column(page, 'E5')).toHaveAttribute('aria-pressed', 'false')
  await column(page, 'E5').click()
  await expect(column(page, 'E5')).toHaveAttribute('aria-pressed', 'true')
  // and off again: any number, none included
  await column(page, 'G4').click()
  await expect(column(page, 'G4')).toHaveAttribute('aria-pressed', 'false')
  await page.getByRole('button', { name: 'Done' }).click()
  await expect(page.getByTestId('landmark-circle')).toHaveCount(0)
  await expect(landmarksLine(page)).toHaveText(/middle C, E5$/)
  await expect(column(page, 'E5')).toHaveAccessibleName('E5, landmark')

  // kept on the device, for this staff only
  await page.reload()
  await expect(landmarksLine(page)).toHaveText(/middle C, E5$/)
  await staffSwitch(page).getByRole('radio', { name: 'Bass' }).click()
  await expect(landmarksLine(page)).toHaveText(/bass F, middle C$/)
  await staffSwitch(page).getByRole('radio', { name: 'Treble' }).click()

  await page.getByRole('button', { name: 'Choose landmarks' }).click()
  await page.getByRole('button', { name: 'Reset' }).click()
  await expect(column(page, 'E5')).toHaveAttribute('aria-pressed', 'false')
  await expect(column(page, 'G4')).toHaveAttribute('aria-pressed', 'true')
  await page.getByRole('button', { name: 'Done' }).click()
  await expect(landmarksLine(page)).toHaveText(/middle C, treble G$/)
})

test('Both shares the treble and bass landmarks, by the staff each note is on', async ({
  page,
}) => {
  await page.goto(`${SHEET}?topic=notes-treble`)
  await page.getByRole('button', { name: 'Choose landmarks' }).click()
  await column(page, 'E5').click()
  await page.getByRole('button', { name: 'Done' }).click()

  // the treble staff's landmarks above, the bass staff's below
  await staffSwitch(page).getByRole('radio', { name: 'Grand staff' }).click()
  await expect(landmarksLine(page)).toHaveText(
    /bass F, middle C, treble G, E5$/,
  )

  // choosing on Both changes the set of the staff the note is drawn on
  await page.getByRole('button', { name: 'Choose landmarks' }).click()
  await column(page, 'A2').click()
  await column(page, 'G4').click()
  await page.getByRole('button', { name: 'Done' }).click()
  await expect(landmarksLine(page)).toHaveText(/A2, bass F, middle C, E5$/)
  await staffSwitch(page).getByRole('radio', { name: 'Bass' }).click()
  await expect(landmarksLine(page)).toHaveText(/A2, bass F, middle C$/)
  await staffSwitch(page).getByRole('radio', { name: 'Treble' }).click()
  await expect(landmarksLine(page)).toHaveText(/middle C, E5$/)
})

test('a note plays when tapped; arrows move along the notes', async ({
  page,
}) => {
  const sounds = await countSounds(page)
  await page.goto(`${SHEET}?topic=notes-treble`)
  await expect
    .poll(
      async () => {
        const s = await sounds()
        return s.decoded > 0 && s.decoding === 0
      },
      { timeout: 30_000 },
    )
    .toBe(true)
  const before = (await sounds()).started
  await column(page, 'D4').click()
  await expect(column(page, 'D4')).toHaveClass(/bg-accent-soft/)
  await expect(column(page, 'D4')).not.toHaveClass(/bg-accent-soft/)
  await expect.poll(async () => (await sounds()).started).toBe(before + 1)

  await column(page, 'D4').focus()
  await page.keyboard.press('ArrowRight')
  await expect(column(page, 'E4')).toBeFocused()
  await page.keyboard.press('Enter')
  await expect.poll(async () => (await sounds()).started).toBe(before + 2)
  // the chart is one focus stop
  await expect(column(page, 'F4')).toHaveAttribute('tabindex', '-1')
})

test('on phone the chart scrolls sideways from middle C', async ({ page }) => {
  await page.setViewportSize({ width: 390, height: 844 })
  await page.goto(`${SHEET}?topic=notes-treble`)
  await expect(
    page.getByRole('heading', { name: 'Treble staff notes', level: 1 }),
  ).toBeVisible()
  await expect(page.getByTestId('scroll-hint')).toBeVisible()
  // middle C's column comes right after the clef
  const chart = page.getByTestId('staff-chart')
  const box = (await chart.boundingBox())!
  const c4 = (await column(page, 'C4').boundingBox())!
  const clef = (await page.getByTestId('kept-clefs').locator('.clef').boundingBox())!
  expect(clef.x).toBeGreaterThanOrEqual(box.x)
  expect(clef.x + clef.width).toBeLessThanOrEqual(c4.x + 1)
  expect(c4.x).toBeLessThan(box.x + 90)

  await staffSwitch(page).getByRole('radio', { name: 'Grand staff' }).click()
  await expect(
    page.getByRole('heading', { name: 'Grand staff notes', level: 1 }),
  ).toBeVisible()
  // both clefs stay in view, and middle C is in the middle of the rest
  await expect(page.getByTestId('kept-clefs').locator('.clef')).toHaveCount(2)
  await expect(page.getByTestId('kept-clefs').locator('.clef').last()).toBeInViewport()
  await expect(column(page, 'C4')).toBeInViewport({ ratio: 0.99 })
  // the page itself never scrolls sideways
  expect(
    await page.evaluate(
      () => document.documentElement.scrollWidth <= window.innerWidth,
    ),
  ).toBe(true)
})

test('notes are open or filled; all, only landmarks or none are named, under or inside; it is kept', async ({
  page,
}) => {
  const letters = page.getByTestId('lettered-notes').locator('text')
  const pick = async (label: string, choice: string) => {
    await page.getByRole('button', { name: new RegExp(`^${label}: `) }).click()
    await page.getByRole('menuitemcheckbox', { name: choice }).click()
    await expect(page.getByRole('button', { name: `${label}: ${choice}` })).toBeVisible()
  }
  await page.goto(`${SHEET}?topic=notes-treble`)
  const chart = page.getByTestId('staff-chart')
  // it starts with filled notes, every name inside
  const stems = page.getByTestId('lettered-notes').locator('path')
  await expect(letters).toHaveText([...'CDEFGABCDEFGABC'])
  await expect(stems).toHaveCount(15)
  // each letter is on its own column
  await expect
    .poll(async () => {
      // measured in the page: WebKit's boundingBox ignores text-anchor
      const middle = (el: Element) => {
        const { left, width } = el.getBoundingClientRect()
        return left + width / 2
      }
      const note = await column(page, 'G4').evaluate(middle)
      return Math.abs((await letters.nth(4).evaluate(middle)) - note)
    })
    .toBeLessThan(2)

  await pick('Notes', 'Whole')
  await expect(stems).toHaveCount(0)
  await page.reload()
  await expect(page.getByRole('button', { name: 'Notes: Whole' })).toBeVisible()
  await expect(letters).toHaveCount(15)

  // only the landmarks named, inside the notes and under them
  await pick('Names', 'Only landmarks')
  await expect(letters).toHaveText(['C', 'G'])
  await pick('Place', 'Under the notes')
  await expect(letters).toHaveCount(0)
  const name = (note: string) => chart.getByText(note[0]!, { exact: true }).filter({ visible: true })
  await expect(name('G4')).toHaveCount(1)
  await expect(name('D4')).toHaveCount(0)

  // none: no letters, and nowhere to place them
  await pick('Names', 'None')
  await expect(name('G4')).toHaveCount(0)
  await expect(page.getByRole('button', { name: /^Place: / })).toBeDisabled()
})

test('the bass staff goes down from middle C, over a keyboard the usual way round', async ({
  page,
}) => {
  await page.setViewportSize({ width: 390, height: 844 })
  await page.goto(`${SHEET}?topic=notes-bass`)
  const chart = page.getByTestId('staff-chart')
  const notes = page.getByRole('group', { name: /staff$/ }).getByRole('button')
  await expect(notes.first()).toHaveAccessibleName('C4, middle C')
  await expect(notes.last()).toHaveAccessibleName('C2')
  const x = async (note: string, by: 'note' | 'key') =>
    (await chart.locator(`[data-${by}="${note}"]`).boundingBox())!.x
  expect(await x('C4', 'note')).toBeLessThan(await x('B3', 'note'))
  expect(await x('C2', 'key')).toBeLessThan(await x('D2', 'key'))
  // the whole keyboard shows, also where the notes scroll
  for (const key of ['C2', 'C4'])
    await expect(chart.locator(`[data-key="${key}"]`)).toBeInViewport({ ratio: 0.99 })
  // a note lights its key and a key its note
  await column(page, 'B3').click()
  await expect(chart.locator('[data-key="B3"]')).toHaveClass(/bg-accent/)
  await chart.locator('[data-key="A3"]').click({ position: { x: 8, y: 105 } })
  await expect(column(page, 'A3')).toHaveClass(/bg-accent-soft/)
})

for (const [topic, first, last] of [
  ['treble', 'C4', 'C6'],
  ['bass', 'C4', 'C2'],
  ['mixed', 'C2', 'C6'],
] as const)
  test(`${topic} fills a desktop's width with every note, names under or inside`, async ({
    page,
  }) => {
    await page.setViewportSize({ width: 1600, height: 1000 })
    await page.goto(`${SHEET}?topic=notes-${topic}`)
    const chart = page.getByTestId('staff-chart')
    for (const place of ['Inside the notes', 'Under the notes']) {
      if (place !== 'Inside the notes') {
        await page.getByRole('button', { name: /^Place: / }).click()
        await page.getByRole('menuitemcheckbox', { name: place }).click()
        await expect(page.getByTestId('lettered-notes').locator('text')).toHaveCount(0)
      }
      for (const note of [first, last])
        await expect(column(page, note)).toBeInViewport({ ratio: 0.99 })
      await expect(page.getByTestId('scroll-hint')).toHaveCount(0)
      // the last note is near the panel's right edge, and that near the page's
      await expect
        .poll(async () => {
          const panel = (await chart.boundingBox())!
          const note = (await column(page, last).boundingBox())!
          return Math.max(
            panel.x + panel.width - (note.x + note.width),
            1600 - (panel.x + panel.width),
          )
        })
        .toBeLessThan(90)
    }
  })

test('Print prints the sheet alone, on one page however the paper is turned', async ({
  page,
  browserName,
}) => {
  await page.addInitScript(() => {
    window.print = () => document.body.setAttribute('data-printed', '')
  })
  await page.goto(`${SHEET}?topic=notes-mixed`)
  await page.getByRole('button', { name: 'Print' }).click()
  await expect(page.locator('body[data-printed]')).toBeAttached()
  await page.emulateMedia({ media: 'print' })
  await expect(page.getByRole('heading', { name: 'Notes on the staff' })).toBeHidden()
  const sheet = (way: string) => page.locator(`[data-way="${way}"]`)
  // one grand staff with every note, either way
  for (const way of ['landscape', 'portrait']) {
    await expect(sheet(way).locator('.note')).toHaveCount(29)
    await expect(sheet(way).locator('.clef')).toHaveCount(2)
  }
  await page.setViewportSize({ width: 1030, height: 702 })
  await expect(sheet('landscape')).toBeVisible()
  await expect(sheet('portrait')).toBeHidden()
  await page.setViewportSize({ width: 702, height: 1030 })
  await expect(sheet('portrait')).toBeVisible()
  await expect(sheet('landscape')).toBeHidden()
  // only Chromium makes PDFs
  if (browserName !== 'chromium') return
  for (const landscape of [true, false]) {
    const pdf = await page.pdf({ format: 'A4', landscape })
    expect(pdf.toString('latin1').match(/\/Type\s*\/Page\b/g)).toHaveLength(1)
  }
})

test('the range slider moves both ends of the grand staff at once, is shared by the staves and kept', async ({
  page,
}) => {
  await page.goto(`${SHEET}?topic=notes-mixed`)
  const notes = page.getByRole('group', { name: /staff$/ }).getByRole('button')
  const first = page.getByRole('slider', { name: 'First note' })
  const last = page.getByRole('slider', { name: 'Last note' })
  await expect(notes).toHaveCount(29)
  await page.getByRole('button', { name: 'Range: C2 to C6' }).click()
  // one note less at either end takes one off the other
  await first.press('ArrowRight')
  await expect(first).toHaveAttribute('aria-valuetext', 'D2')
  await expect(last).toHaveAttribute('aria-valuetext', 'B5')
  await last.press('ArrowLeft')
  await expect(first).toHaveAttribute('aria-valuetext', 'E2')
  await expect(last).toHaveAttribute('aria-valuetext', 'A5')
  await expect(notes).toHaveCount(25)

  // dragged past the middle it stops around middle C
  const from = (await first.boundingBox())!
  await page.mouse.move(from.x + 9, from.y + 9)
  await page.mouse.down()
  await page.mouse.move(from.x + 80, from.y + 9, { steps: 12 })
  await page.mouse.move(from.x + 260, from.y + 9, { steps: 12 })
  await page.mouse.up()
  await expect(notes.first()).toHaveAccessibleName('F3, bass F')
  await expect(notes.last()).toHaveAccessibleName('G4, treble G')
  await page.keyboard.press('Escape')
  await expect(first).toHaveCount(0)

  // the bass staff begins at middle C and ends as low as the grand staff
  await staffSwitch(page).getByRole('radio', { name: 'Bass' }).click()
  await expect(notes).toHaveCount(5)
  await page.getByRole('button', { name: 'Range: C4 to F3' }).click()
  await expect(first).toHaveCount(0)
  await last.press('ArrowRight')
  await expect(notes).toHaveCount(6)
  await page.reload()
  await expect(notes.last()).toHaveAccessibleName('E3')
  await page.getByRole('button', { name: 'Range: C4 to E3' }).click()
  await last.press('End')
  await expect(notes).toHaveCount(15)
})
