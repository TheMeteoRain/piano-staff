import { expect, passUntil, test, type Page } from './test'
import { newPieceBy } from './pieces'

// A reading of photos is kept on the device and picked up after a reload
// (DESIGN.md, Import from photos › Kept across a refresh or a restart). It
// runs on the fake photo reader (packages/platform-fake), switched on by
// `dev:fake-photo-reader` in localStorage: two photos holding four lines
// (photo 1 lines 1–2, photo 2 lines 1–2), each read a step at a time.

/** The fake reader's options, set before every page load from here on (a
 * later call wins). */
async function useFakeReader(page: Page, options: object) {
  await page.addInitScript(
    (o) => localStorage.setItem('dev:fake-photo-reader', JSON.stringify(o)),
    { stepMs: 400, ...options },
  )
}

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
      for (let l = 0; l < 5; l++) g.fillRect(16, 30 + l * 7, 208, 1)
      return c.toDataURL('image/png')
    })
  }, n)
  return urls.map((url, i) => ({
    name: `photo-${i + 1}.png`,
    mimeType: 'image/png',
    buffer: Buffer.from(url.split(',')[1]!, 'base64'),
  }))
}

const pending = (page: Page) => page.getByRole('region', { name: 'Import from photos' })
const reading = (page: Page) => page.getByRole('dialog', { name: 'Transcribing 2 photos' })
const current = (page: Page) => reading(page).getByRole('list', { name: 'Steps' }).locator('[aria-current=step]')

/** Starts reading two photos and waits until `lines` lines are finished
 * (Maestro is on the next one). */
async function readUntil(page: Page, lines: number) {
  await page.clock.install()
  await page.setViewportSize({ width: 1180, height: 820 })
  await page.goto('/')
  await newPieceBy(page, 'import')
  await page.getByTestId('photo-input').setInputFiles(await photos(page, 2))
  await page.getByRole('dialog', { name: '2 photos' }).getByRole('button', { name: 'Transcribe 2 photos' }).click()
  await passUntil(page, () =>
    expect(current(page)).toContainText(`Line ${lines + 1} of 4`, { timeout: 100 }),
  )
}

/** Records every meta the current step shows, to look back at. */
async function recordSteps(page: Page) {
  await page.evaluate(() => {
    const w = window as unknown as { steps: string[] }
    w.steps = []
    new MutationObserver(() => {
      const text = document.querySelector('[role=dialog] [aria-current=step]')?.textContent?.trim()
      if (text && text !== w.steps.at(-1)) w.steps.push(text)
    }).observe(document.body, { subtree: true, childList: true, characterData: true, attributes: true })
  })
}

test('reloaded mid-reading, it carries on by itself from the kept line', async ({ page }) => {
  test.setTimeout(90_000)
  // slow enough that line 3 is still being read when the page reloads
  await useFakeReader(page, { stepMs: 1200 })
  await readUntil(page, 2)
  await page.reload()

  // nothing pops up; the card picks up at the kept line, its ring at the kept share
  const card = pending(page)
  await expect(card.getByTestId('picking-up')).toHaveText('Picking up where it left off · line 3 of 4')
  await expect(page.getByRole('dialog')).toHaveCount(0)
  await recordSteps(page)
  await card.getByRole('button').click()
  await expect(reading(page)).toContainText('Maestro went on while the app was closed.')
  await expect(current(page)).toContainText('Writing the notes')
  await expect(current(page)).toContainText('Line 3 of 4')
  // the steps before are done, with their results
  await expect(reading(page).getByRole('list', { name: 'Steps' })).toContainText('4 lines in 2 photos')

  await passUntil(page, () =>
    expect(page.getByTestId('stage')).toContainText(/^Ready ·/, { timeout: 100 }),
  )
  // the lines kept were never read again
  const steps = await page.evaluate(() => (window as unknown as { steps: string[] }).steps)
  expect(steps.filter((s) => /Line [12] of 4/.test(s))).toEqual([])
  expect(steps.some((s) => /Line 4 of 4/.test(s))).toBe(true)
})

test('Ready stays across a reload as its card until it is opened', async ({ page }) => {
  await useFakeReader(page, { stepMs: 250 })
  await readUntil(page, 0)
  await reading(page).getByRole('button', { name: 'Close' }).last().click()
  await expect(pending(page)).toContainText('Ready', { timeout: 20_000 })
  await page.reload()

  await expect(pending(page)).toContainText('Ready3 lines from 2 photos')
  await pending(page).getByRole('button', { name: 'Open score' }).click()
  await expect(page).toHaveURL(/\/edit\//, { timeout: 30_000 })
  await expect(page.getByTestId('caret')).toBeVisible({ timeout: 60_000 })
  await page.goto('/')
  await expect(page.getByRole('heading', { name: 'Library', exact: true })).toBeVisible()
  await expect(pending(page)).toBeHidden()
})

test('photos cleared from the device: the card says so; Remove has Undo', async ({ page }) => {
  await useFakeReader(page, {})
  await readUntil(page, 1)
  // the browser clears the kept photos
  await page.evaluate(
    () =>
      new Promise<void>((done) => {
        const open = indexedDB.open('musical-sight')
        open.onsuccess = () => {
          const tx = open.result.transaction('readings', 'readwrite')
          tx.objectStore('readings').delete('photos')
          tx.oncomplete = () => {
            open.result.close()
            done()
          }
        }
      }),
  )
  await page.reload()

  const card = page.getByTestId('kept-reading')
  await expect(card).toContainText('Transcribing 2 photos stopped')
  await expect(card).toContainText('The photos it kept were cleared from this device.')
  await expect(card.getByRole('button', { name: 'Choose photos' })).toBeVisible()
  // nothing is being read: no sign on the Library item
  const library = page.getByRole('navigation', { name: 'Main' }).getByRole('link', { name: /Library/ })
  await expect(library).not.toContainText('transcribing photos')

  await card.getByRole('button', { name: 'Remove' }).click()
  await expect(card).toBeHidden()
  const toast = page.getByTestId('kept-removed-toast')
  await expect(toast).toContainText('Transcribing 2 photos removed')
  await toast.getByRole('button', { name: 'Undo' }).click()
  await expect(card).toBeVisible()

  await card.getByRole('button', { name: 'Remove' }).click()
  await expect(toast).toBeHidden({ timeout: 10_000 })
  await page.reload()
  await expect(page.getByRole('heading', { name: 'Library', exact: true })).toBeVisible()
  await expect(card).toBeHidden()
})

test('signed out: the card waits for a sign-in, then carries on', async ({ page }) => {
  test.setTimeout(90_000)
  await useFakeReader(page, { stepMs: 1200 })
  await readUntil(page, 2)
  await useFakeReader(page, { stepMs: 400, signedIn: false })
  await page.reload()

  const card = page.getByTestId('kept-reading')
  await expect(card).toContainText('Transcribing 2 photos is waiting for you to sign in')
  await expect(card).toContainText('Your photos and 2 lines are kept.')
  await card.getByRole('button', { name: 'Sign in' }).click()
  await expect(reading(page)).toContainText('Maestro went on while the app was closed.', { timeout: 20_000 })
  await passUntil(page, () =>
    expect(page.getByTestId('stage')).toContainText(/^Ready ·/, { timeout: 100 }),
  )
})

test('Stop transcribing asks once when lines are read, then stops and forgets the kept reading', async ({ page }) => {
  // slow enough that it is still reading when the question is answered
  await useFakeReader(page, { stepMs: 1200 })
  await readUntil(page, 1)
  const dialog = reading(page)
  await dialog.getByRole('button', { name: 'Stop transcribing' }).click()
  await expect(dialog).toContainText(/Stop and lose the (line|\d+ lines) read so far\? Your photos stay\./)
  await dialog.getByRole('button', { name: 'Keep transcribing' }).click()
  await expect(dialog.getByRole('button', { name: 'Close' }).last()).toBeVisible()

  await dialog.getByRole('button', { name: 'Stop transcribing' }).click()
  await dialog.getByRole('button', { name: 'Stop transcribing' }).click()
  await expect(page.getByRole('dialog', { name: '2 photos' })).toBeVisible()
  // the store forgets it a moment after the dialog changes
  await expect
    .poll(() =>
      page.evaluate(
        () =>
          new Promise<number>((done) => {
            const open = indexedDB.open('musical-sight')
            open.onsuccess = () => {
              const count = open.result.transaction('readings').objectStore('readings').count('reading')
              count.onsuccess = () => {
                open.result.close()
                done(count.result)
              }
            }
          }),
      ),
    )
    .toBe(0)
  // its photos are still in Import, and Cancel lets them go
  await page.reload()
  const arrange = page.getByRole('dialog', { name: '2 photos' })
  await arrange.getByRole('button', { name: 'Cancel' }).click()
  await expect(page.getByRole('heading', { name: 'Library', exact: true })).toBeVisible()
  await expect(pending(page)).toBeHidden()
})

test('while a reading is kept, Import takes MusicXML only', async ({ page }) => {
  await useFakeReader(page, {})
  await readUntil(page, 0)
  await reading(page).getByRole('button', { name: 'Close' }).last().click()
  await newPieceBy(page, 'import')
  const entry = page.getByRole('dialog', { name: 'Import score' })
  await expect(entry.getByTestId('busy')).toHaveText(
    'Maestro is busy with Transcribing 2 photos. Finish or remove it first.',
  )
  await expect(entry.getByRole('button', { name: 'Choose files' })).toBeEnabled()
  await expect(page.getByTestId('import-input')).not.toHaveAttribute('accept', /image|pdf/)
  await expect(entry.getByText('paste a screenshot')).toBeHidden()
})
