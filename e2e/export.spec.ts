import { readFile } from 'node:fs/promises'
import { storedPieces } from './pieces'
import { expect, test, type Download, type Page } from './test'

const FIXTURES = 'packages/engine/test/fixtures'
const SCHUMANN = 'schumann-op48-04-wenn-ich-in-deine-augen-seh.musicxml'
const BRAHMS = 'brahms-op19-2-scheiden-und-meiden.mxl'

async function importFixture(page: Page, file: string) {
  await page.getByTestId('import-input').setInputFiles(`${FIXTURES}/${file}`)
  await page.getByRole('button', { name: 'Add to library' }).click()
  await expect(page.getByRole('status')).toContainText('added to your library', {
    timeout: 30_000,
  })
}

/** Imports the fixtures and opens All (imports start in Backlog), so every
 * piece is a card in the grid. */
async function library(page: Page, ...files: string[]) {
  await page.setViewportSize({ width: 1180, height: 820 })
  await page.goto('/')
  for (const file of files) await importFixture(page, file)
  await page.goto('/?stage=all')
  await expect(page.getByRole('list', { name: 'Pieces' }).first()).toBeVisible()
}

/** The development switch that fails formats or slows each file. */
async function fakeExport(page: Page, options: { fail?: string[]; delayMs?: number }) {
  await page.evaluate((o) => localStorage.setItem('dev:fake-export', JSON.stringify(o)), options)
  await page.reload()
}

// WebKit's download names show spaces as underscores
const named = (download: Download) => download.suggestedFilename().replaceAll('_', ' ')

async function bytes(download: Download) {
  return readFile((await download.path())!)
}

function pieceMenu(page: Page, title: string) {
  return page.getByRole('button', { name: `More for ${title}` }).first()
}

test('exports one piece in each format from its menu', async ({ page }) => {
  test.setTimeout(120_000)
  await library(page, SCHUMANN)
  const title = "Wenn ich in deine Augen seh'"
  const dialog = page.getByRole('dialog', { name: `Export ${title}` })
  const formats = dialog.getByRole('list', { name: 'Formats' })

  const cases: { format: string; ext: string; magic: (b: Buffer) => boolean; image?: string }[] = [
    { format: 'PDF', ext: 'pdf', magic: (b) => b.subarray(0, 4).toString() === '%PDF' },
    {
      format: 'MusicXML',
      ext: 'musicxml',
      magic: (b) => b.toString().includes('<score-partwise'),
    },
    { format: 'Compressed MusicXML', ext: 'mxl', magic: (b) => b.subarray(0, 2).toString() === 'PK' },
    { format: 'MIDI', ext: 'mid', magic: (b) => b.subarray(0, 4).toString() === 'MThd' },
    { format: 'MEI', ext: 'mei', magic: (b) => b.toString().includes('<mei') },
    {
      format: 'Page images',
      ext: 'zip',
      image: 'PNG',
      // two pages, so a .zip of PNGs
      magic: (b) => b.subarray(0, 2).toString() === 'PK' && b.includes('page 2.png'),
    },
    {
      format: 'Page images',
      ext: 'zip',
      image: 'SVG',
      magic: (b) => b.subarray(0, 2).toString() === 'PK' && b.includes('page 1.svg'),
    },
  ]
  let ticked = 'PDF'
  for (const c of cases) {
    await pieceMenu(page, title).click()
    await page.getByRole('menuitem', { name: 'Export…' }).click()
    await expect(dialog).toBeVisible()
    // the choice is remembered: the last format is still ticked
    await expect(formats.getByRole('checkbox', { name: ticked, exact: true })).toBeChecked()
    if (ticked !== c.format)
      await formats.getByRole('checkbox', { name: ticked, exact: true }).click()
    const box = formats.getByRole('checkbox', { name: c.format, exact: true })
    if (!(await box.isChecked())) await box.click()
    if (c.image) await dialog.getByRole('radio', { name: c.image }).click()
    ticked = c.format
    // page images are a file per page: a .zip, never named after the piece
    const name = c.ext === 'zip' ? /^Music export \d{4}-\d{2}-\d{2}\.zip/ : `${title}.${c.ext}`
    await expect(dialog.getByText(name)).toBeVisible()

    const [download] = await Promise.all([
      page.waitForEvent('download', { timeout: 60_000 }),
      dialog.getByRole('button', { name: 'Download', exact: true }).click(),
    ])
    expect(named(download)).toMatch(name)
    expect(c.magic(await bytes(download))).toBe(true)
    // one piece: the download is all there is
    await expect(dialog).toBeHidden()
  }
})

test('chooses several pieces and exports them as one .zip with a folder each', async ({
  page,
}) => {
  test.setTimeout(120_000)
  await library(page, SCHUMANN, BRAHMS)
  await page.getByRole('button', { name: 'Select', exact: true }).click()

  // the header gives way to choosing
  await expect(page.getByText('Choose pieces', { exact: true }).first()).toBeVisible()
  await expect(page.getByRole('button', { name: 'New piece', exact: true })).toBeHidden()
  const bar = page.getByRole('toolbar', { name: 'Chosen pieces' })
  await expect(bar).toContainText('Choose pieces')
  await expect(bar.getByRole('button', { name: 'Export…' })).toBeDisabled()

  const card = page.getByRole('checkbox', { name: /Scheiden und Meiden/ })
  await card.click()
  await expect(card).toHaveAttribute('aria-checked', 'true')
  await expect(bar).toContainText('1 piece selected')
  await page.getByRole('button', { name: 'Select all 2' }).click()
  await expect(bar).toContainText('2 pieces selected')

  await bar.getByRole('button', { name: 'Export…' }).click()
  const dialog = page.getByRole('dialog', { name: 'Export 2 pieces' })
  await dialog.getByRole('checkbox', { name: 'MusicXML', exact: true }).click()
  const zip = /^Music export \d{4}-\d{2}-\d{2}\.zip$/
  // no share panel in this browser: the file goes to the downloads
  await expect(
    dialog.getByText(/^Music export \d{4}-\d{2}-\d{2}\.zip · 4 files · goes to your downloads$/),
  ).toBeVisible()
  const [download] = await Promise.all([
    page.waitForEvent('download', { timeout: 60_000 }),
    dialog.getByRole('button', { name: 'Download', exact: true }).click(),
  ])
  expect(named(download)).toMatch(zip)
  const files = await bytes(download)
  for (const name of [
    "Wenn ich in deine Augen seh'/Wenn ich in deine Augen seh'.pdf",
    "Wenn ich in deine Augen seh'/Wenn ich in deine Augen seh'.musicxml",
    'Scheiden und Meiden/Scheiden und Meiden.pdf',
    'Scheiden und Meiden/Scheiden und Meiden.musicxml',
  ])
    expect(files.includes(name)).toBe(true)
  // all went well: the dialog closes on the download, choosing has ended
  await expect(dialog).toBeHidden()
  await expect(bar).toBeHidden()
  await expect(page.getByRole('button', { name: 'New piece', exact: true })).toBeVisible()
})

test('shows progress while several pieces export, in the Library when closed, and what failed', async ({
  page,
}) => {
  test.setTimeout(120_000)
  await library(page, SCHUMANN, BRAHMS)
  await fakeExport(page, { fail: ['pdf'], delayMs: 600 })
  await page.getByRole('button', { name: 'Select', exact: true }).click()
  await page.getByRole('button', { name: 'Select all 2' }).click()
  await page.getByRole('toolbar', { name: 'Chosen pieces' }).getByRole('button', { name: 'Export…' }).click()
  const choose = page.getByRole('dialog', { name: 'Export 2 pieces' })
  await choose.getByRole('checkbox', { name: 'MEI', exact: true }).click()
  await choose.getByRole('button', { name: 'Download', exact: true }).click()

  const exporting = page.getByRole('dialog', { name: 'Exporting 2 pieces' })
  await expect(exporting.getByRole('progressbar', { name: 'Exporting' })).toBeVisible()
  await expect(exporting).toContainText(/1 of 2 · .+ · (PDF|MEI)/)
  // closed, exporting goes on and the Library shows it
  const download = page.waitForEvent('download', { timeout: 60_000 })
  await exporting.getByRole('contentinfo').getByRole('button', { name: 'Close' }).click()
  const item = page.getByRole('region', { name: 'Export', exact: true })
  await expect(item).toContainText('Exporting 2 pieces')
  await download

  // the PDFs failed; the .zip holds the MEI files
  await expect(item).toContainText('Exported 0 of 2 pieces')
  await item.getByRole('button').click()
  const done = page.getByRole('dialog', { name: 'Exported 0 of 2 pieces' })
  await expect(done).toContainText(/Downloaded · 2 files · \d+ KB/)
  await expect(done.getByText('Scheiden und Meiden · PDF')).toBeVisible()
  await expect(done).toContainText('Its MEI is in the .zip; try the PDF again on its own.')
  await expect(done.getByRole('button', { name: 'Export 2 pieces again' })).toBeVisible()
  await done.getByRole('button', { name: 'Done' }).click()
  await expect(done).toBeHidden()
  await expect(item).toBeHidden()
})

test('one piece that fails keeps the dialog open with the way out', async ({ page }) => {
  await library(page, BRAHMS)
  await fakeExport(page, { fail: ['pdf'] })
  await pieceMenu(page, 'Scheiden und Meiden').click()
  await page.getByRole('menuitem', { name: 'Export…' }).click()
  const dialog = page.getByRole('dialog', { name: 'Export Scheiden und Meiden' })
  await dialog.getByRole('button', { name: 'Download', exact: true }).click()
  await expect(dialog.getByRole('alert')).toContainText(
    'The PDF couldn’t be made: its pages couldn’t be drawn. Try again, or export page images.',
  )
  await expect(dialog.getByText('Couldn’t export')).toBeVisible()
  // a format that works downloads on its own
  await dialog.getByRole('checkbox', { name: 'PDF', exact: true }).click()
  await dialog.getByRole('checkbox', { name: 'Compressed MusicXML', exact: true }).click()
  const [download] = await Promise.all([
    page.waitForEvent('download'),
    dialog.getByRole('button', { name: 'Try again' }).click(),
  ])
  expect(named(download)).toBe('Scheiden und Meiden.mxl')
  // the stored .mxl, as it was imported
  expect(await bytes(download)).toEqual(await readFile(`${FIXTURES}/${BRAHMS}`))
})

test('Escape and Cancel end choosing; nothing to select is disabled', async ({ page }) => {
  await page.setViewportSize({ width: 1180, height: 820 })
  await page.goto('/')
  // the empty Library keeps its header, with nothing to select
  const selectButton = page.getByRole('button', { name: 'Select', exact: true })
  await expect(selectButton).toBeDisabled()
  await expect(page.getByRole('button', { name: 'New piece', exact: true })).toBeEnabled()

  await importFixture(page, BRAHMS)
  await page.goto('/?stage=all')
  await selectButton.click()
  const bar = page.getByRole('toolbar', { name: 'Chosen pieces' })
  await expect(bar).toBeVisible()
  await page.keyboard.press('Escape')
  await expect(bar).toBeHidden()

  await selectButton.click()
  await page.getByRole('button', { name: 'Cancel' }).click()
  await expect(bar).toBeHidden()

  // the dialog's Cancel and Escape close it; nothing ticked, nothing to export
  await selectButton.click()
  await page.getByRole('button', { name: 'Select all 1' }).click()
  await bar.getByRole('button', { name: 'Export…' }).click()
  const dialog = page.getByRole('dialog', { name: 'Export Scheiden und Meiden' })
  await dialog.getByRole('checkbox', { name: 'PDF', exact: true }).click()
  await expect(dialog.getByRole('button', { name: 'Download', exact: true })).toBeDisabled()
  await page.keyboard.press('Escape')
  await expect(dialog).toBeHidden()
  // Escape closed the dialog only: still choosing
  await expect(bar).toBeVisible()
  await bar.getByRole('button', { name: 'Export…' }).click()
  await dialog.getByRole('button', { name: 'Cancel' }).click()
  await expect(dialog).toBeHidden()

  // a search that finds nothing leaves nothing to select
  await page.getByRole('button', { name: 'Cancel' }).click()
  await page.getByRole('searchbox', { name: 'Search yours and shared' }).fill('Rachmaninoff')
  await expect(selectButton).toBeDisabled()
})

/** Stands in for the system share panel: `canShare` says whether it takes
 * files, and what it is given is kept in `window.shared`. `expired` refuses
 * the first share as a browser does once the tap that allows it is too long
 * ago. */
async function sharePanel(page: Page, canShare: boolean, { expired = false } = {}) {
  await page.addInitScript(
    ({ can, expired }) => {
      const w = window as unknown as { shared: string[] }
      w.shared = []
      let late = expired
      Object.defineProperty(navigator, 'canShare', { value: () => can, configurable: true })
      Object.defineProperty(navigator, 'share', {
        value: async ({ files }: { files: File[] }) => {
          if (late) {
            late = false
            throw new DOMException('The tap is too long ago', 'NotAllowedError')
          }
          w.shared.push(...files.map((f) => f.name))
        },
        configurable: true,
      })
    },
    { can: canShare, expired },
  )
}
const shared = (page: Page) =>
  page.evaluate(() => (window as unknown as { shared: string[] }).shared)

test.describe('on phone and tablet', () => {
  test.use({ ...storedPieces, hasTouch: true })

  test('phone: chooses pieces from the ⋯ menu and shares them as one .zip', async ({ page }) => {
    await sharePanel(page, true)
    await page.setViewportSize({ width: 390, height: 844 })
    await page.goto('/')
    await page.getByRole('button', { name: 'More', exact: true }).click()
    await page.getByRole('menuitem', { name: /^Select/ }).click()

    // Cancel replaces the header buttons; the summary offers Select all
    await expect(page.getByText('Choose pieces ·')).toBeVisible()
    await expect(page.getByRole('button', { name: 'New piece', exact: true })).toBeHidden()
    const bar = page.getByRole('toolbar', { name: 'Chosen pieces' })
    const short = page.getByRole('checkbox', { name: /^short/ })
    const long = page.getByRole('checkbox', { name: /^long/ })
    await short.click()
    await long.click()
    await expect(short).toHaveAttribute('aria-checked', 'true')
    await expect(bar).toContainText('2 selected')
    // the rows' ⋯ hide while choosing
    await expect(page.getByRole('button', { name: 'More for short' })).toBeHidden()

    await bar.getByRole('button', { name: 'Export…' }).click()
    const sheet = page.getByRole('dialog', { name: 'Export 2 pieces' })
    await expect(sheet).toContainText('The files stay on this device until you send them.')
    await expect(sheet.getByText(/· send it with Mail, or save it to Files$/)).toBeVisible()
    await expect(sheet.getByRole('button', { name: 'Download' })).toHaveCount(0)
    await sheet.getByRole('button', { name: 'Share…' }).click()
    await expect
      .poll(() => shared(page))
      .toEqual([expect.stringMatching(/^Music export \d{4}-\d{2}-\d{2}\.zip$/)])
    await expect(sheet).toBeHidden()
    await expect(bar).toBeHidden()
  })

  test('phone: a piece’s ⋯ sheet exports it; without sharing it downloads', async ({ page }) => {
    await sharePanel(page, false)
    await page.setViewportSize({ width: 390, height: 844 })
    await page.goto('/')
    await page.getByRole('button', { name: 'More for short' }).click()
    const actions = page.getByRole('dialog', { name: 'short' })
    await expect(actions.getByRole('button')).toHaveText([
      'Practice',
      'Edit',
      'Select',
      'Details…',
      'Export…',
      /^Move to\s*Learning$/,
      'Change place',
      /^Add to collection\s*0$/,
      'Delete',
    ])
    await actions.getByRole('button', { name: 'Export…' }).click()
    const sheet = page.getByRole('dialog', { name: 'Export short' })
    await expect(sheet.getByText('short.pdf · goes to your downloads')).toBeVisible()
    await expect(sheet.getByRole('button', { name: 'Share…' })).toHaveCount(0)
    const [download] = await Promise.all([
      page.waitForEvent('download', { timeout: 60_000 }),
      sheet.getByRole('button', { name: 'Download' }).click(),
    ])
    expect(named(download)).toBe('short.pdf')
    await expect(sheet).toBeHidden()
  })

  test('tablet: formats that fail are listed with Try again; the rest download', async ({
    page,
  }) => {
    await sharePanel(page, false)
    await page.setViewportSize({ width: 834, height: 1194 })
    await page.goto('/')
    await page.evaluate(() => localStorage.setItem('dev:fake-export', '{"fail":["pdf"]}'))
    await pieceMenu(page, 'short').click()
    await page.getByRole('menuitem', { name: 'Export…' }).click()
    const dialog = page.getByRole('dialog', { name: 'Export short' })
    await dialog.getByRole('checkbox', { name: 'MusicXML', exact: true }).click()
    await expect(
      dialog.getByText(/^Music export .+\.zip · 2 files · goes to your downloads$/),
    ).toBeVisible()

    // the MusicXML worked: it downloads on its own, and the dialog stays
    const [first] = await Promise.all([
      page.waitForEvent('download', { timeout: 60_000 }),
      dialog.getByRole('button', { name: 'Download' }).click(),
    ])
    expect(named(first)).toBe('short.musicxml')
    await expect(dialog.getByRole('alert')).toContainText(
      'The PDF couldn’t be made: its pages couldn’t be drawn. The MusicXML downloaded; try the PDF again, or untick it.',
    )
    await expect(
      dialog.getByRole('listitem').filter({ hasText: 'Couldn’t export' }),
    ).toContainText('PDF')
    await expect(dialog.getByText('short.pdf · goes to your downloads')).toBeVisible()

    // Try again makes only what is still missing
    await page.evaluate(() => localStorage.removeItem('dev:fake-export'))
    const [again] = await Promise.all([
      page.waitForEvent('download', { timeout: 60_000 }),
      dialog.getByRole('button', { name: 'Try again' }).click(),
    ])
    expect(named(again)).toBe('short.pdf')
    await expect(dialog).toBeHidden()
  })

  test('phone: an export that outlives the tap is ready to share on the next', async ({ page }) => {
    await sharePanel(page, true, { expired: true })
    await page.setViewportSize({ width: 390, height: 844 })
    await page.goto('/')
    await page.getByRole('button', { name: 'More', exact: true }).click()
    await page.getByRole('menuitem', { name: /^Select/ }).click()
    await page.getByRole('checkbox', { name: /^short/ }).click()
    await page.getByRole('checkbox', { name: /^long/ }).click()
    await page.getByRole('toolbar', { name: 'Chosen pieces' }).getByRole('button', { name: 'Export…' }).click()
    await page.getByRole('dialog', { name: 'Export 2 pieces' }).getByRole('button', { name: 'Share…' }).click()

    // nothing downloads: the file waits for a fresh tap
    const sheet = page.getByRole('dialog', { name: 'Ready to share' })
    await expect(sheet).toContainText(/Music export \d{4}-\d{2}-\d{2}\.zip2 pieces · 2 files · [\d.]+ (KB|MB)/)
    await expect(sheet).toContainText('Tap Share to send it with Mail or save it to Files.')
    await expect(sheet.getByRole('button', { name: 'Cancel' })).toBeVisible()
    const share = sheet.getByRole('button', { name: 'Share…' })
    const width = (await sheet.boundingBox())!.width
    expect((await share.boundingBox())!.width).toBeGreaterThan(width - 60)
    await share.click()
    await expect
      .poll(() => shared(page))
      .toEqual([expect.stringMatching(/^Music export \d{4}-\d{2}-\d{2}\.zip$/)])
    await expect(sheet).toBeHidden()
  })

  test('tablet: Share… is the one action where the system shares files', async ({ page }) => {
    await sharePanel(page, true)
    await page.setViewportSize({ width: 834, height: 1194 })
    await page.goto('/')
    await page.getByRole('button', { name: 'Select', exact: true }).click()
    await page.getByRole('checkbox', { name: /^short/ }).click()
    await page
      .getByRole('toolbar', { name: 'Chosen pieces' })
      .getByRole('button', { name: 'Export…' })
      .click()
    const dialog = page.getByRole('dialog', { name: 'Export short' })
    const footer = dialog.getByRole('contentinfo')
    await expect(footer.getByRole('button')).toHaveText(['Cancel', 'Share…'])
    await footer.getByRole('button', { name: 'Share…' }).click()
    await expect.poll(() => shared(page)).toEqual(['short.pdf'])
    await expect(dialog).toBeHidden()
  })
})

test('desktop: Share… sits beside Download where the system shares files', async ({ page }) => {
  await sharePanel(page, true)
  await library(page, BRAHMS)
  await pieceMenu(page, 'Scheiden und Meiden').click()
  await page.getByRole('menuitem', { name: 'Export…' }).click()
  const footer = page
    .getByRole('dialog', { name: 'Export Scheiden und Meiden' })
    .getByRole('contentinfo')
  await expect(footer.getByRole('button')).toHaveText(['Cancel', 'Share…', 'Download'])
  await expect(footer).toContainText(/^Scheiden und Meiden\.pdf/)
  await expect(footer).not.toContainText('goes to your downloads')
})

test('desktop: Share… after a slow export is ready to share on a fresh tap', async ({ page }) => {
  await sharePanel(page, true, { expired: true })
  await library(page, BRAHMS)
  await pieceMenu(page, 'Scheiden und Meiden').click()
  await page.getByRole('menuitem', { name: 'Export…' }).click()
  await page.getByRole('dialog', { name: 'Export Scheiden und Meiden' }).getByRole('button', { name: 'Share…' }).click()
  const dialog = page.getByRole('dialog', { name: 'Ready to share' })
  await expect(dialog).toContainText('Scheiden und Meiden.pdf1 file ·')
  await expect(dialog).toContainText(
    'It took a moment to make, so the browser needs another tap to open the share panel.',
  )
  await expect(dialog.getByRole('contentinfo').getByRole('button')).toHaveText(['Download', 'Share…'])
  await dialog.getByRole('button', { name: 'Share…' }).click()
  await expect.poll(() => shared(page)).toEqual(['Scheiden und Meiden.pdf'])
  await expect(dialog).toBeHidden()
})

test('desktop: Ready to share keeps the file with Download, and × drops it', async ({ page }) => {
  await sharePanel(page, true, { expired: true })
  await library(page, BRAHMS)
  const ready = async () => {
    await pieceMenu(page, 'Scheiden und Meiden').click()
    await page.getByRole('menuitem', { name: 'Export…' }).click()
    await page.getByRole('dialog', { name: 'Export Scheiden und Meiden' }).getByRole('button', { name: 'Share…' }).click()
    return page.getByRole('dialog', { name: 'Ready to share' })
  }
  let dialog = await ready()
  const [download] = await Promise.all([
    page.waitForEvent('download'),
    dialog.getByRole('button', { name: 'Download' }).click(),
  ])
  expect(named(download)).toBe('Scheiden und Meiden.pdf')
  await expect(dialog).toBeHidden()

  // the fake share panel refuses the first share after each load
  await page.reload()
  dialog = await ready()
  await dialog.getByRole('button', { name: 'Close' }).click()
  await expect(dialog).toBeHidden()
  // dropped: the Library keeps no file waiting
  await expect(page.getByRole('region', { name: 'Export' })).toBeHidden()
  expect(await shared(page)).toEqual([])
})
