import { expect, test, type Page } from './test'
import { fakeMidi } from './fake-midi'
import { newPieceBy } from './pieces'

// engraving takes a while on a cold start
test.describe.configure({ timeout: 120_000 })

/** A new empty piece (4/4 at 100, piano) open in the editor; the page's
 * clock is installed first, so the count-in can be skipped. */
async function newPiece(page: Page) {
  await page.clock.install()
  await page.setViewportSize({ width: 1180, height: 820 })
  await page.goto('/')
  await newPieceBy(page, 'write')
  const dialog = page.getByRole('dialog', { name: 'New score' })
  await dialog.getByRole('textbox', { name: 'Title' }).fill('Played')
  await dialog.getByRole('button', { name: 'Create' }).click()
  await expect(page.getByTestId('caret')).toBeVisible({ timeout: 60_000 })
}

const pill = (page: Page) => page.getByTestId('recording-pill')
const status = (page: Page) => page.getByTestId('status-line')
const notes = (page: Page) => page.locator('.score-page g.note')

/** Play it in from its popover, through the count-in (a measure of 4/4
 * at 100 is 2.4 s on the page's clock). */
async function record(page: Page) {
  await page.getByTestId('play-it-in').click()
  // pressed again it closes, and once more opens it
  await page.getByTestId('play-it-in').click()
  await expect(page.getByTestId('play-it-in-popover')).toHaveCount(0)
  await page.getByTestId('play-it-in').click()
  await page.getByTestId('play-in-start').click()
  await expect(pill(page)).toContainText('Count-in')
  await expect(page.getByTestId('play-it-in')).toHaveAttribute('aria-pressed', 'true')
  await page.clock.fastForward(2_500)
  await expect(pill(page)).toContainText('Recording · measure 1')
}

/** Keys played one beat each from beat `first`: each goes up once the
 * line reaches the next beat. */
async function playBeats(
  page: Page,
  keys: { down: (k: number) => Promise<unknown>; up: (k: number) => Promise<unknown> },
  pitches: number[],
  first = 1,
) {
  for (const [i, pitch] of pitches.entries()) {
    await keys.down(pitch)
    await expect(status(page)).toContainText(`beat ${((first + i) % 4) + 1} ·`, {
      timeout: 10_000,
    })
    await keys.up(pitch)
  }
}

/** MIDI messages ([status, key] pairs) sent in the page the frame the
 * status line reaches `beat` of the measure (or a later beat), so a busy
 * machine can't make them land later: a wait polled from the test can see
 * the beat half a beat late, and a key pressed then snaps to the next. */
function onBeat(page: Page, beat: number, messages: [number, number][]) {
  return page.evaluate(
    async ([beat, messages]) => {
      const line = document.querySelector('[data-testid="status-line"]')
      await new Promise<void>(function reached(resolve) {
        const at = Number(/beat (\d) ·/.exec(line?.textContent ?? '')?.[1] ?? 0)
        if (at >= beat) resolve()
        else requestAnimationFrame(() => reached(resolve))
      })
      const { testMidi } = window as unknown as {
        testMidi: (s: number, p: number, v: number) => void
      }
      for (const [status, key] of messages) testMidi(status, key, status === 0x90 ? 80 : 0)
    },
    [beat, messages] as const,
  )
}

test('plays in four notes from a MIDI keyboard, snaps them, keeps them, undoes and saves', async ({
  page,
}) => {
  const midi = await fakeMidi(page)
  await newPiece(page)
  await record(page)
  await expect(status(page)).toContainText('Playing in · measure 1 · beat 1')
  // a held key lights on the piano
  await midi.press(60)
  await expect(page.getByRole('button', { name: 'C4', exact: true })).toHaveClass(
    /ring-piano-correct/,
  )
  // each key goes up as the next goes down, on the next beat; the last
  // goes up straight away, so nothing is held past the barline
  const [on, off] = [0x90, 0x80]
  await onBeat(page, 2, [[off, 60], [on, 62]])
  await onBeat(page, 3, [[off, 62], [on, 64]])
  await onBeat(page, 4, [[off, 64], [on, 65], [off, 65]])
  // what is played shows as the draft while recording
  await expect(page.locator('.score-page .draft-note').first()).toBeVisible()
  await expect(page.getByTestId('recording-line')).toBeVisible()
  await page.keyboard.press(' ')

  // review: the draft in the accent, nothing in the piece yet
  const bar = page.getByTestId('review-bar')
  await expect(bar).toBeVisible()
  await expect(page.getByTestId('save-line')).toHaveText('Played in · not kept yet')
  await expect(status(page)).toContainText('Measure 1 · played in · 4 notes')
  await bar.getByRole('radio', { name: '16th' }).click()
  await expect(bar.getByRole('radio', { name: '16th' })).toHaveAttribute('aria-checked', 'true')
  // the draft drawn again on the 16th grid: four notes (a note snapped
  // across a beat may show as two tied heads)
  const played = page.locator('.score-page .just-added')
  await expect.poll(() => played.count()).toBeGreaterThanOrEqual(4)
  const count = await played.count()
  await page.keyboard.press('Enter')

  // kept: in the piece, as one edit
  await expect(bar).toBeHidden()
  await expect(notes(page)).toHaveCount(count)
  await expect(page.getByTestId('save-line')).toHaveText('Editing · unsaved changes')
  await page.keyboard.press('Control+z')
  await expect(notes(page)).toHaveCount(0)
  await page.keyboard.press('Control+Shift+z')
  await expect(notes(page)).toHaveCount(count)

  // saved, it is there after a reload
  await page.keyboard.press('Control+s')
  await expect(page).toHaveURL(/\/edit\/[\w-]{36}$/)
  await page.reload()
  await expect(page.getByTestId('caret')).toBeVisible({ timeout: 60_000 })
  await expect(notes(page)).toHaveCount(count)
})

test('Try again clears the draft and counts in again', async ({ page }) => {
  const midi = await fakeMidi(page)
  await newPiece(page)
  await record(page)
  await playBeats(page, { down: midi.press, up: midi.release }, [67])
  await page.getByTestId('recording-stop').click()
  const bar = page.getByTestId('review-bar')
  await expect(page.locator('.score-page .just-added').first()).toBeVisible()
  await bar.getByRole('button', { name: 'Try again' }).click()
  await expect(pill(page)).toContainText('Count-in')
  await expect(bar).toBeHidden()
  await expect(notes(page)).toHaveCount(0)
  // Esc in review drops the draft too
  await page.clock.fastForward(2_500)
  await playBeats(page, { down: midi.press, up: midi.release }, [69])
  await page.keyboard.press(' ')
  await expect(bar).toBeVisible()
  await page.keyboard.press('Escape')
  await expect(bar).toBeHidden()
  await expect(notes(page)).toHaveCount(0)
  await expect(page.getByTestId('caret')).toBeVisible()
})

test('Esc cancels recording and leaves the piece as it was', async ({ page }) => {
  const midi = await fakeMidi(page)
  await newPiece(page)
  await record(page)
  await playBeats(page, { down: midi.press, up: midi.release }, [72, 74])
  await page.keyboard.press('Escape')
  await expect(pill(page)).toBeHidden()
  await expect(page.getByTestId('review-bar')).toHaveCount(0)
  await expect(page.getByTestId('recording-line')).toHaveCount(0)
  await expect(notes(page)).toHaveCount(0)
  await expect(page.getByRole('button', { name: 'Undo' })).toBeDisabled()
  await expect(page.getByTestId('play-it-in')).toHaveAttribute('aria-pressed', 'false')
})

test('without MIDI it records from the on-screen piano, and says so', async ({ page }) => {
  await newPiece(page)
  await page.getByTestId('play-it-in').click()
  await expect(page.getByTestId('play-in-no-midi')).toContainText(
    'it records from the on-screen piano',
  )
  // the tempo can be slower than the piece's
  await page.getByRole('group', { name: 'Tempo' }).getByLabel('Decrease').click()
  await expect(page.getByTestId('play-in-tempo-line')).toHaveText('95% of the score’s')
  await page.getByRole('group', { name: 'Tempo' }).getByLabel('Increase').click()
  await page.getByTestId('play-in-start').click()
  await page.clock.fastForward(2_500)
  await expect(pill(page)).toContainText('Recording')
  const key = (name: string) => page.getByRole('button', { name, exact: true })
  await playBeats(
    page,
    { down: (k) => key(k === 60 ? 'C4' : 'E4').click(), up: async () => undefined },
    [60, 64],
  )
  await page.keyboard.press(' ')
  await expect(page.getByTestId('review-bar')).toBeVisible()
  await expect(status(page)).toContainText('played in · 2 notes')
  await page.getByTestId('review-keep').click()
  await expect(notes(page).first()).toBeVisible()
})
