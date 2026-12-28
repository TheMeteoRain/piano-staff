import { expect, test, type Page } from './test'
import { longPiece, newPieceBy, tile } from './pieces'

// A score imported again in place of a piece's own: compared first, refused
// when it is worse (FEATURES.md › Import again).
const TITLE = 'Etude'
const file = (measures: number) => ({
  name: `${TITLE}.musicxml`,
  mimeType: 'application/xml',
  buffer: Buffer.from(longPiece(measures)),
})
const compare = (page: Page) => page.getByTestId('compare')
const row = (page: Page, name: string) => compare(page).getByRole('row', { name: new RegExp(`^${name}`) })

/** A piece of eight measures in the Library, named Etude. */
async function library(page: Page) {
  await page.setViewportSize({ width: 1280, height: 820 })
  await page.goto('/')
  await newPieceBy(page, 'import')
  await page.getByTestId('import-input').setInputFiles(file(8))
  const preview = page.getByRole('dialog', { name: 'Import score' })
  await preview.getByLabel('Title').fill(TITLE)
  await preview.getByRole('button', { name: 'Add to library' }).click()
  await expect(tile(page, TITLE)).toBeVisible()
}
async function importAgain(page: Page) {
  await tile(page, TITLE).hover()
  await page.getByRole('button', { name: `More for ${TITLE}` }).click()
  // with no photo reader, the file picker comes at once
  const picker = page.waitForEvent('filechooser')
  await page.getByRole('menuitem', { name: 'Import again…' }).click()
  await picker
}

test('a score as good replaces the piece’s own, and Undo brings it back', async ({ page }) => {
  await library(page)
  await importAgain(page)
  await page.getByTestId('import-input').setInputFiles(file(12))
  const ask = page.getByRole('dialog', { name: `Replace ${TITLE}?` })
  await expect(row(page, 'Measures')).toHaveText(/8\s*12/)
  await expect(ask).toContainText('The new one has more measures.')
  await ask.getByRole('button', { name: 'Replace' }).click()
  await expect(ask).toBeHidden()
  const toast = page.getByTestId('stage-toast')
  await expect(toast).toContainText(`${TITLE} replaced`)
  await expect(tile(page, TITLE)).toHaveCount(1)
  await toast.getByRole('button', { name: 'Undo' }).click()

  // eight measures again, compared with the same file
  await importAgain(page)
  await page.getByTestId('import-input').setInputFiles(file(8))
  await expect(row(page, 'Measures')).toHaveText(/8\s*8/)
  await page.getByRole('button', { name: 'Keep the old one' }).click()
  await expect(compare(page)).toHaveCount(0)
})

test('a worse one is refused, and can be added beside it', async ({ page }) => {
  await library(page)
  await importAgain(page)
  await page.getByTestId('import-input').setInputFiles(file(5))
  const no = page.getByRole('dialog', { name: `${TITLE} was not replaced` })
  await expect(no).toContainText('fewer measures')
  await expect(no.getByRole('button', { name: 'Replace' })).toHaveCount(0)
  await no.getByRole('button', { name: 'Add as a separate score' }).click()
  const preview = page.getByRole('dialog', { name: 'Import score' })
  await preview.getByLabel('Title').fill('Second')
  await preview.getByRole('button', { name: 'Add to library' }).click()
  await expect(tile(page, 'Second')).toBeVisible()
  await expect(tile(page, TITLE)).toBeVisible()
})

test('from the editor, with photos: the reading knows its piece after a reload', async ({ page, browserName }) => {
  test.skip(browserName === 'webkit', 'WebKit stores no pictures in the temporary profile tests run in')
  await page.addInitScript(() => localStorage.setItem('dev:fake-photo-reader', JSON.stringify({ stepMs: 100 })))
  await library(page)
  await tile(page, TITLE).hover()
  await page.getByRole('button', { name: `More for ${TITLE}` }).click()
  await page.getByRole('menuitem', { name: 'Edit' }).click()
  await expect(page.locator('.score-page').first()).toBeVisible()
  await page.getByTestId('title-menu').click()
  await page.getByRole('menuitem', { name: 'Import again…' }).click()
  await expect(page.getByRole('dialog', { name: `Import ${TITLE} again` })).toBeVisible()

  const photo = await page.evaluate(() => {
    const c = document.createElement('canvas')
    c.width = c.height = 200
    return c.toDataURL('image/png').split(',')[1]!
  })
  await page
    .getByTestId('photo-input')
    .setInputFiles({ name: 'photo.png', mimeType: 'image/png', buffer: Buffer.from(photo, 'base64') })
  // the photos waiting to be read know it too
  await expect(page.getByRole('dialog', { name: '1 photo' })).toBeVisible()
  await page.waitForTimeout(300)
  await page.reload()
  await page.getByRole('button', { name: /^Transcribe 1 photo/ }).click()
  await expect(page.getByRole('dialog', { name: 'Ready' })).toBeVisible({ timeout: 20_000 })
  await page.waitForTimeout(300)
  await page.reload()
  await page.getByRole('button', { name: 'Compare' }).click()

  // six measures against eight
  const no = page.getByRole('dialog', { name: `${TITLE} was not replaced` })
  await expect(row(page, 'Transcribed by')).toContainText('Maestro')
  await no.getByRole('button', { name: 'Done' }).click()
  await expect(page.getByRole('region', { name: 'Import from photos' })).toHaveCount(0)
  await expect(tile(page, TITLE)).toHaveCount(1)
})
