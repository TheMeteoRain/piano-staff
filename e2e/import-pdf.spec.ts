import { readFileSync } from 'node:fs'
import { expect, test, type Page } from './test'
import { newPieceBy } from './pieces'

// Import from PDF: the PDF's pages are drawn by the real PDF.js adapter, then
// read on the fake photo reader (packages/platform-fake; see
// import-photos.spec.ts), which reads three lines from two images, the last
// one unsure, with measure 4 short and one repeated line left out.
//
// The fixture is page 1 of Schumann's "Wenn ich in deine Augen seh'"
// (OpenScore Lieder, CC0; packages/engine/test/fixtures), engraved by
// Verovio on A4 and printed to PDF by Chromium, followed by a blank page.
const PDF = 'e2e/fixtures/schumann-op48-04-page-1.pdf'
const NAME = 'schumann-op48-04-page-1.pdf'

const ok = (lines: number) => ({
  lines: Array.from({ length: lines }, () => ({
    corners: [
      [0, 0],
      [10, 0],
      [10, 10],
      [0, 10],
    ],
  })),
  warning: null,
})
const NO_MUSIC = { lines: [], warning: 'no-music' }

// checks answer call by call, in Arrange's order
async function useFakeReader(page: Page, checks: object[]) {
  await page.addInitScript(
    (o) => localStorage.setItem('dev:fake-photo-reader', JSON.stringify(o)),
    { stepMs: 100, checks },
  )
}

async function openImport(page: Page, width: number) {
  await page.setViewportSize({ width, height: width < 700 ? 844 : 820 })
  await page.goto('/')
  await newPieceBy(page, 'import')
}

const photo = {
  name: 'photo-1.png',
  mimeType: 'image/png',
  // a 1×1 white PNG
  buffer: Buffer.from(
    'iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAIAAACQd1PeAAAADElEQVR4nGP4//8/AAX+Av4N70a4AAAAAElFTkSuQmCC',
    'base64',
  ),
}

test('reads a PDF: its pages in Arrange, a blank page left out until included', async ({
  page,
}) => {
  await useFakeReader(page, [ok(3), NO_MUSIC])
  await openImport(page, 1180)
  const entry = page.getByRole('dialog', { name: 'Import score' })
  await expect(entry).toContainText('Drop photos, screenshots or a PDF')
  await expect(entry.getByRole('button', { name: 'Choose files' })).toBeVisible()
  await page.getByTestId('photo-input').setInputFiles(PDF)

  const arrange = page.getByRole('dialog', { name: '2 pages' })
  const pages = arrange.getByRole('list', { name: `Pages of ${NAME}` })
  await expect(pages.getByRole('listitem')).toHaveText(
    [/Page 1 of 2.*3 lines found/, /Page 2 of 2.*No music · left out.*Include/, /Add photos/],
    { timeout: 15_000 },
  )
  await expect(arrange.getByRole('region', { name: `Pages of ${NAME}` })).toContainText(
    `${NAME} · 2 pages`,
  )
  await expect(arrange.getByText('Read on our server, then deleted')).toBeVisible()
  await expect(arrange.getByRole('button', { name: 'Transcribe 1 page with Maestro 8' })).toBeVisible()
  await arrange.getByRole('button', { name: 'Include Page 2 of 2' }).click()
  await expect(pages.getByRole('listitem').nth(1)).not.toContainText('left out')
  await arrange.getByRole('button', { name: 'Transcribe 2 pages' }).click()

  // named by the title on its first page
  const reading = page.getByRole('dialog', { name: /^Transcribing Wenn ich in deine Augen seh/ })
  await expect(reading).toContainText(/Page \d of 2/)
  const ready = page.getByRole('dialog', { name: 'Ready' })
  await expect(ready).toBeVisible({ timeout: 30_000 })

  // the title comes from the PDF's text: the largest line on its first page
  await ready.getByRole('radio', { name: 'Score details' }).click()
  const title = ready.getByLabel('Title')
  await expect(title).toHaveValue(/^Wenn ich in deine Augen seh.$/)
  await expect(title).toHaveAccessibleDescription('From page 1 · check the spelling')
  await expect(ready.getByLabel('Composer')).toHaveValue('')
  await expect(ready.getByLabel('Composer')).toHaveAccessibleDescription('Not found in the PDF')
  await title.fill('Wenn ich in deine Augen seh')

  // Open score adds it and opens it in the editor, To check at its first issue
  await ready.getByRole('button', { name: 'Open score' }).click()
  await expect(page).toHaveURL(/\/edit\//, { timeout: 30_000 })
  await expect(page.getByTestId('check-row')).toHaveText([/page 1, line 2/, /page 2, line 2/], { timeout: 60_000 })
  await page.getByRole('button', { name: 'Library' }).click()
  // a read score starts in Backlog; the Library shows it there, picked
  await expect(page.getByRole('group', { name: 'Stage' }).getByRole('button', { name: /^Backlog 1/ })).toHaveAttribute('aria-pressed', 'true')
  await expect(page.getByRole('button', { name: /^Preview ./ })).toContainText('Wenn ich in deine Augen seh')
  await expect(
    page.getByRole('button', { name: 'More for Wenn ich in deine Augen seh' }).first(),
  ).toBeVisible({ timeout: 30_000 })
})

test('a PDF and a photo in one import: pages first, photos in their own group', async ({
  page,
}) => {
  await useFakeReader(page, [ok(2), NO_MUSIC, ok(3)])
  await openImport(page, 1180)
  await page.getByTestId('photo-input').setInputFiles([
    photo,
    { name: NAME, mimeType: 'application/pdf', buffer: readFileSync(PDF) },
  ])

  const arrange = page.getByRole('dialog', { name: '2 pages and 1 photo' })
  await expect(
    arrange.getByRole('list', { name: `Pages of ${NAME}` }).getByRole('listitem'),
  ).toHaveText([/Page 1 of 2/, /Page 2 of 2.*left out/], { timeout: 15_000 })
  await expect(
    arrange.getByRole('list', { name: 'Photos' }).getByRole('listitem'),
  ).toHaveText([/Photo 1/, /Add photos/])
  await arrange.getByRole('button', { name: 'Transcribe 1 page and 1 photo' }).click()
  await page.getByRole('dialog', { name: 'Ready' }).getByRole('button', { name: 'Open score' }).click({ timeout: 30_000 })
  // each line named by the page or photo it came from
  await expect(page.getByTestId('check-row')).toHaveText([/page 1, line 2/, /photo 1, line 2/], { timeout: 60_000 })
})

test("a file that isn't a PDF can't be opened, and nothing is added", async ({ page }) => {
  await useFakeReader(page, [ok(3)])
  await openImport(page, 1180)
  await page.getByTestId('photo-input').setInputFiles({
    name: 'Clair de lune.pdf',
    mimeType: 'application/pdf',
    buffer: Buffer.from('PK\u0003\u0004 a zip file, renamed'),
  })
  const cant = page.getByRole('dialog', { name: 'Can’t open this PDF' })
  await expect(cant.getByRole('alert')).toContainText(
    'Clair de lune.pdf is locked with a password or damaged. Nothing was added to your library.',
  )
  await expect(cant.getByRole('button', { name: 'Choose another' })).toBeVisible()
  await cant.getByRole('button', { name: 'Cancel' }).click()
  await expect(page.getByRole('dialog')).toHaveCount(0)
})

test('phone: Choose a PDF is its own row and opens Arrange with the pages', async ({
  page,
}) => {
  await useFakeReader(page, [ok(3), NO_MUSIC])
  await openImport(page, 390)
  const entry = page.getByRole('dialog', { name: 'Import score' })
  await expect(entry).toContainText('A MusicXML file, a PDF, or photos of printed music.')
  await expect(entry.getByRole('button', { name: /Choose a PDF/ })).toBeVisible()
  await page.getByTestId('pdf-input').setInputFiles(PDF)

  const arrange = page.getByRole('dialog', { name: '2 pages' })
  await expect(
    arrange.getByRole('list', { name: `Pages of ${NAME}` }).getByRole('listitem'),
  ).toHaveText([/Page 1 of 2.*3 lines found/, /Page 2 of 2.*No music · left out/], {
    timeout: 15_000,
  })
  await expect(arrange.getByRole('button', { name: 'Include Page 2 of 2' })).toBeVisible()
  await expect(arrange.getByRole('button', { name: 'Add a PDF' })).toBeVisible()
  await expect(page.getByRole('button', { name: 'Transcribe 1 page' })).toBeVisible()
  // removing the PDF leaves nothing to read
  await arrange.getByRole('button', { name: `Remove ${NAME}` }).click()
  await expect(page.getByRole('button', { name: 'Transcribe 0 photos' })).toBeDisabled()
})

test.describe('tablet with touch', () => {
  test.use({ hasTouch: true, viewport: { width: 834, height: 1194 } })

  test('Choose a PDF is its own row; its pages are six to a row', async ({ page }) => {
    await useFakeReader(page, [ok(3), NO_MUSIC])
    await page.goto('/')
    await newPieceBy(page, 'import')
    await expect(
      page.getByRole('dialog', { name: 'Import score' }).getByRole('button', { name: /Choose a PDF/ }),
    ).toBeVisible()
    await page.getByTestId('pdf-input').setInputFiles(PDF)
    const arrange = page.getByRole('dialog', { name: '2 pages' })
    const pages = arrange.getByRole('list', { name: `Pages of ${NAME}` }).getByRole('listitem')
    await expect(pages).toHaveText([/Page 1 of 2/, /Page 2 of 2/, /Add photos/], { timeout: 15_000 })
    // six to a row in the 738px dialog
    expect(Math.round((await pages.first().boundingBox())!.width)).toBe(105)
    // the whole name shows: no remove button beside it on touch
    await expect(arrange.getByRole('button', { name: 'Remove Page 1 of 2' })).toBeHidden()
    await expect(arrange.getByText('Read on our server, then deleted')).toBeVisible()
  })
})
