import { expect, test, type Page } from './test'
import { countSounds } from './fake-midi'

// The Notes on the staff sheet (FEATURES.md › Notes on the staff): the
// Treble | Bass | Both switch, kept for next time; the chart; the learner's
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
  // bass: E2 to middle C
  await expect(page.getByRole('group', { name: /staff$/ }).getByRole('button')).toHaveCount(13)
  await expect(column(page, 'E2')).toBeAttached()
  await expect(landmarksLine(page)).toContainText('bass F, middle C')
  await expect(page.getByText('G B D F A')).toBeVisible()

  await staffSwitch(page).getByRole('radio', { name: 'Both' }).click()
  await expect(page).toHaveURL(/\?topic=notes-mixed$/)
  await expect(page.getByRole('group', { name: /staff$/ }).getByRole('button')).toHaveCount(27)
  // both staves' lines and spaces
  await expect(page.getByText('Treble lines')).toBeVisible()
  await expect(page.getByText('Bass spaces')).toBeVisible()

  // opened without a staff, it starts on the one shown last
  await page.goto(SHEET)
  await expect(
    staffSwitch(page).getByRole('radio', { name: 'Both' }),
  ).toBeChecked()
  await expect(page).toHaveURL(/\?topic=notes-mixed$/)

  await staffSwitch(page).getByRole('radio', { name: 'Treble' }).click()
  await expect(page.getByRole('group', { name: /staff$/ }).getByRole('button')).toHaveCount(17)
  await expect(column(page, 'A3')).toBeAttached()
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
    "Tap the notes you want as landmarks. They're kept on this device.",
  )
  await expect(page.getByTestId('landmark-circle')).toHaveCount(17)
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
  await staffSwitch(page).getByRole('radio', { name: 'Both' }).click()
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
  // middle C's column starts the window; the notes below it are off to the left
  const chart = page.getByTestId('staff-chart')
  const box = (await chart.boundingBox())!
  const c4 = (await column(page, 'C4').boundingBox())!
  expect(c4.x).toBeGreaterThanOrEqual(box.x)
  expect(c4.x).toBeLessThan(box.x + 40)
  const a3 = (await column(page, 'A3').boundingBox())!
  expect(a3.x + a3.width).toBeLessThanOrEqual(box.x + 17)

  await staffSwitch(page).getByRole('radio', { name: 'Both' }).click()
  await expect(
    page.getByRole('heading', { name: 'Grand staff notes', level: 1 }),
  ).toBeVisible()
  // the page itself never scrolls sideways
  expect(
    await page.evaluate(
      () => document.documentElement.scrollWidth <= window.innerWidth,
    ),
  ).toBe(true)
})
