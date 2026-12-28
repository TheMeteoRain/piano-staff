import { createHash } from 'node:crypto'
import { deflateSync } from 'node:zlib'
import { expect, test, type Page } from './test'
import { longPiece, PIECES, player, storedPieces, tile } from './pieces'

// A piece added from Shared whose score is another there by now: Update
// available, Update, Undo, and the question for an edited piece.
const TITLE = 'Little March'
const old = Buffer.from(longPiece(8))
const next = Buffer.from(longPiece(4))
const fingerprint = (file: Buffer) => createHash('sha256').update(file).digest('hex').slice(0, 10)

/** Shared with one score, whose file is `file`. */
async function serve(page: Page, file: Buffer) {
  const bars = file === old ? 8 : 4
  // Node's deflate wraps the raw stream the app reads
  const opening = deflateSync(file).subarray(2, -4)
  const name = fingerprint(file)
  const score = ['t:1', 1, bars, 'pdmx', 0, opening.length, 0, file.length, '', name, file === old ? 1_798_974_000 : 1_801_652_400]
  await page.unrouteAll()
  await page.route('**/v1/shared/*', (route) => {
    const asked = route.request().url()
    return asked.endsWith('.json')
      ? route.fulfill({
          json: {
            version: 1,
            files: { openings: `openings.${name}.bin`, scores: `scores.${name}.bin` },
            pieces: [[TITLE, 'A. Composer', 'Classical', 'C major', '4/4', [], [score]]],
          },
        })
      : route.fulfill({ body: asked.includes('openings') ? opening : file })
  })
}

/** The old score in the Library, then Shared as it is later. */
async function addThenServe(page: Page, file: Buffer) {
  await serve(page, old)
  await page.goto('/shared?all=1')
  await press(page)
  await player(page).getByRole('button', { name: 'Add to library' }).click()
  await expect(page.getByTestId('stage-toast')).toContainText(`${TITLE} added to Backlog`)
  await serve(page, file)
}
const press = (page: Page) =>
  tile(page, TITLE).getByRole('button', { name: new RegExp(`^${TITLE}`) }).click()
const notice = (page: Page) => page.getByRole('status').filter({ hasText: 'Update available' })
const measures = (page: Page) =>
  page.getByRole('region', { name: `Page of ${TITLE}` }).getByText('Measures', { exact: true }).locator('..')

// in WebKit, what the service worker asks for doesn't reach page.route
test.use({ serviceWorkers: 'block' })
test.beforeEach(({ page }) => page.setViewportSize({ width: 1280, height: 820 }))

test('a piece says its score has an update; Update takes it and Undo brings the old one back', async ({ page }) => {
  await addThenServe(page, next)
  await page.goto('/?stage=backlog')
  await expect(tile(page, TITLE)).toContainText('Update available')
  await press(page)
  await player(page).getByRole('button', { name: 'Preview', exact: true }).click()
  await expect(measures(page)).toHaveText('Measures8')
  await notice(page).getByRole('button', { name: 'Update' }).click()

  const toast = page.getByTestId('stage-toast')
  await expect(toast).toContainText(`${TITLE} updated`)
  // held under the pointer, the toast stays
  await toast.hover()
  await expect(measures(page)).toHaveText('Measures4')
  await expect(notice(page)).toHaveCount(0)
  await expect(tile(page, TITLE)).not.toContainText('Update available')
  // still in Backlog, and undone from there
  await toast.getByRole('button', { name: 'Undo' }).click()
  await expect(measures(page)).toHaveText('Measures8')
  await expect(tile(page, TITLE)).toContainText('Update available')

  // from its menu, and it stays after a reload
  await tile(page, TITLE).hover()
  await page.getByRole('button', { name: `More for ${TITLE}` }).click()
  await page.getByRole('menuitem', { name: 'Update score' }).click()
  await expect(measures(page)).toHaveText('Measures4')
  await page.reload()
  await expect(tile(page, TITLE)).toBeVisible()
  await expect(tile(page, TITLE)).not.toContainText('Update available')
})

test('an edited piece asks first: Keep mine changes nothing, and Undo brings the edits back', async ({ page }) => {
  await addThenServe(page, next)
  await page.goto('/?stage=backlog')
  await tile(page, TITLE).hover()
  await page.getByRole('button', { name: `More for ${TITLE}` }).click()
  await page.getByRole('menuitem', { name: 'Details…' }).click()
  const details = page.getByRole('dialog', { name: 'Details' })
  await details.getByLabel('Tempo').fill('90')
  await details.getByRole('button', { name: 'Save' }).click()
  await expect(details).toHaveCount(0)

  // in practice, on the last measure of the old score
  await press(page)
  await player(page).getByRole('button', { name: 'Open', exact: true }).click()
  await expect(page.locator('.score-page svg').first()).toBeVisible({ timeout: 60_000 })
  const about = page.getByRole('dialog', { name: 'About this score' })
  const edits = about.getByText('Saved edits', { exact: true }).locator('..')
  const title = page.getByRole('button', { name: new RegExp(`^${TITLE}`) }).first()
  await title.click()
  await expect(edits).toHaveText('Saved edits1')
  await notice(page).getByRole('button', { name: 'Update' }).click()
  const question = page.getByRole('dialog', { name: 'Update and lose your edits?' })
  await question.getByRole('button', { name: 'Keep mine' }).click()
  await expect(question).toHaveCount(0)

  await title.click()
  await expect(edits).toHaveText('Saved edits1')
  await notice(page).getByRole('button', { name: 'Update' }).click()
  await question.getByRole('button', { name: 'Update' }).click()
  const toast = page.getByTestId('stage-toast')
  await expect(toast).toContainText(`${TITLE} updated`)
  // held under the pointer, the toast stays
  await toast.hover()
  await expect(page.locator('.score-page g.measure')).toHaveCount(4)
  await toast.getByRole('button', { name: 'Undo' }).click()
  await expect(page.locator('.score-page g.measure')).toHaveCount(8)
  await title.click()
  await expect(edits).toHaveText('Saved edits1')
  await expect(notice(page)).toBeVisible()
})

test('offline, or when the score is no longer in Shared, nothing is said', async ({ page }) => {
  await addThenServe(page, next)
  await page.route('**/v1/shared/catalogue.json', (route) =>
    route.fulfill({ json: { version: 1, files: { openings: 'o.bin', scores: 's.bin' }, pieces: [] } }),
  )
  const read = page.waitForResponse('**/v1/shared/catalogue.json')
  await page.goto('/?stage=backlog')
  await read
  await expect(tile(page, TITLE)).toContainText('Added')
  await expect(page.getByText('Update available')).toHaveCount(0)

  await page.route('**/v1/shared/*', (route) => route.abort())
  const failed = page.waitForEvent('requestfailed')
  await page.reload()
  await failed
  await expect(tile(page, TITLE)).toContainText('Added')
  await expect(page.getByText('Update available')).toHaveCount(0)
})

test.describe('beside the learner’s own pieces', () => {
  test.use(storedPieces)

  test('pieces are tagged Public or Private, and Visibility shows only one of them', async ({ page }) => {
    await addThenServe(page, old)
    await page.goto('/?stage=all')
    const tag = (title: string, source: string) => tile(page, title).getByText(source, { exact: true })
    await expect(tag(TITLE, 'Public')).toBeVisible()
    await expect(tag(PIECES.short.title, 'Private')).toBeVisible()

    const visibility = page.getByRole('button', { name: 'Visibility', exact: true })
    const choice = (name: RegExp) => page.getByRole('option', { name })
    await visibility.click()
    await choice(/^Public/).click()
    await expect(tile(page, TITLE)).toBeVisible()
    await expect(tile(page, PIECES.short.title)).toHaveCount(0)
    // the menu stays for a second choice
    await choice(/^Private/).click()
    await expect(tile(page, PIECES.short.title)).toBeVisible()
    await expect(page.getByRole('button', { name: 'Visibility · 2' })).toBeVisible()
    await choice(/^Public/).click()
    await expect(tile(page, TITLE)).toHaveCount(0)
    await choice(/^Any visibility/).click()
    await expect(tile(page, TITLE)).toBeVisible()
    await expect(choice(/^Any visibility/)).toHaveAttribute('aria-selected', 'true')
  })
})
