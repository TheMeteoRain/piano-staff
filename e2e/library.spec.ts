import { readFileSync } from 'node:fs'
import type { FileChooser } from '@playwright/test'
import { expect, test, type Page } from './test'
import { player, tile, newPieceBy } from './pieces'
import { expectNoPlatformNames } from './wording'

const FIXTURES = 'packages/engine/test/fixtures'

const stage = (page: Page, name: RegExp) =>
  page.getByRole('group', { name: 'Stage' }).getByRole('button', { name })

/** Imports a fixture; it starts in Backlog, so unless `backlog` is set it
 * is moved to Learning there, as these tests list and practise pieces in
 * Learning. */
async function importFixture(page: Page, file: string, backlog = false) {
  await page.getByTestId('import-input').setInputFiles(`${FIXTURES}/${file}`)
  // every width previews the score before saving it
  await page.getByRole('button', { name: 'Add to library' }).click()
  await expect(page.getByRole('status')).toContainText(
    'added to your library',
    {
      timeout: 30_000,
    },
  )
  if (backlog) return
  await stage(page, /^Backlog/).click()
  const title = await player(page).getByRole('button', { name: /^Preview ./ }).innerText()
  await page.getByRole('button', { name: `More for ${title.split('\n')[0]}` }).filter({ visible: true }).click()
  if (page.viewportSize()!.width < 700) {
    await page.getByRole('dialog').getByRole('button', { name: /^Move to/ }).click()
    await page
      .getByRole('dialog', { name: 'Move to' })
      .getByRole('menuitemradio', { name: /^Learning/ })
      .click()
  } else {
    await page.getByRole('menuitem', { name: /^Move to/ }).click()
    await page.getByRole('menuitemcheckbox', { name: 'Learning' }).click()
  }
  await expect(page.getByTestId('stage-toast').last()).toContainText('moved to Learning')
  await stage(page, /^Learning/).click()
}

test('without a photo reader only score files are offered', async ({ page }) => {
  await page.setViewportSize({ width: 1180, height: 820 })
  await page.goto('/')
  const hero = page.getByRole('region', {
    name: 'Start building your library',
  })
  await expect(hero.getByRole('heading', { level: 3 })).toHaveText([
    'MusicXML or .mxl file',
    'Write a new score',
  ])
  const chooser = page.waitForEvent('filechooser')
  await newPieceBy(page, 'import')
  expect(await (await chooser).element().getAttribute('data-testid')).toBe(
    'import-input',
  )
  await page.goto('/settings')
  await expect(
    page.getByRole('heading', { name: 'App', exact: true }),
  ).toBeVisible()
  await expect(page.getByRole('heading', { name: 'AI models' })).toHaveCount(0)
})

test('an empty library offers the first import', async ({ page }) => {
  await page.addInitScript(() =>
    localStorage.setItem(
      'dev:fake-photo-reader',
      '{}',
    ),
  )
  await page.goto('/')
  await expect(
    page.getByRole('heading', { name: 'Start building your library' }),
  ).toBeVisible()
  const hero = page.getByRole('region', {
    name: 'Start building your library',
  })
  await expect(hero.getByRole('heading', { level: 3 })).toHaveText([
    'MusicXML or .mxl file',
    'Photos of printed music',
    'A PDF',
    'Paste a screenshot',
    'Write a new score',
  ])
  // the cards only tell; New piece in the header does all of it
  await expect(hero.getByRole('button')).toHaveCount(0)
  await expect(
    hero.getByText(/^(Ctrl\+V|⌘V)$/).filter({ visible: true }),
  ).toBeVisible()
  // a card for each other place opens it
  for (const [title, path] of [
    ['Exercise music reading', '/exercises'],
    ['Track your progress', '/progress'],
    ['Organise scores into collections', '/collections'],
  ] as const) {
    await page.getByRole('region', { name: title }).getByRole('link').click()
    await expect(page).toHaveURL(new RegExp(`${path}$`))
    await page.goBack()
  }
})

test('imports scores, lists them with title and composer, and searches', async ({
  page,
}) => {
  await page.goto('/')
  await importFixture(page, 'brahms-op19-2-scheiden-und-meiden.mxl')
  await importFixture(
    page,
    'schumann-op48-04-wenn-ich-in-deine-augen-seh.musicxml',
  )

  // the piece just imported is in the player bar, with what its score states
  await expect(player(page)).toContainText("Wenn ich in deine Augen seh'")
  await expect(player(page)).toContainText('Robert Schumann')
  await expect(player(page)).toContainText(/\d+ measures/)
  const pieces = page.getByRole('list', { name: 'Scores', exact: true })
  await expect(pieces).toContainText('Scheiden und Meiden')
  await expect(pieces).toContainText('Johannes Brahms')
  await expect(page.getByText('2 scores')).toBeVisible()
  // the sidebar counts the pieces; the newest practised comes first, then
  // the rest newest first
  await expect(
    page.getByRole('navigation', { name: 'Main' }).getByRole('link', {
      name: 'Library',
    }),
  ).toContainText('2')
  await expect(page.locator('select').filter({ visible: true })).toHaveValue(
    'practised',
  )
  // as first lines, the piece's is engraved notation
  await page.getByRole('radio', { name: 'First lines' }).click()
  await expect(pieces.locator('svg .note').first()).toBeAttached({
    timeout: 30_000,
  })

  const search = page.getByRole('searchbox', {
    name: 'Search yours and shared',
  })
  await search.fill('brahms')
  await expect(pieces).toContainText('Scheiden und Meiden')
  await expect(pieces).not.toContainText('Wenn ich')

  await search.fill('Rachmaninoff')
  await expect(page.getByText('No matches')).toBeVisible()
  await expect(
    page.getByRole('heading', { name: 'No scores match “Rachmaninoff”' }),
  ).toBeVisible()
  await page
    .getByRole('button', { name: 'Clear search', exact: true })
    .last()
    .click()
  await expect(search).toHaveValue('')
  await expect(pieces).toContainText('Scheiden und Meiden')

  // the library is kept on the device
  await page.reload()
  await expect(page.getByText('2 scores')).toBeVisible()

  // offline changes nothing for the learner, so nothing says so
  await page.context().setOffline(true)
  await expect(page.getByText('2 scores')).toBeVisible()
  await expect(page.getByText('Offline')).toHaveCount(0)
  await page.context().setOffline(false)
})

test('previews a score before adding it, with the details to change', async ({
  page,
}) => {
  await page.goto('/')
  await page
    .getByTestId('import-input')
    .setInputFiles(`${FIXTURES}/brahms-op19-2-scheiden-und-meiden.mxl`)
  const dialog = page.getByRole('dialog', { name: 'Import score' })
  await expect(dialog.getByText('Preview')).toBeVisible({ timeout: 30_000 })
  await expect(dialog.locator('figure .note').first()).toBeAttached()
  const title = dialog.getByLabel('Title')
  await expect(title).toHaveValue('Scheiden und Meiden')
  await expect(dialog.getByLabel('Composer')).toHaveValue('Johannes Brahms')
  await expect(dialog.getByText('Piano · RH, LH + 1 staff')).toBeVisible()
  await expect(dialog.getByText('F major or D minor')).toBeVisible()
  await expect(
    dialog.locator('dd', { hasText: '3/4' }).getByTestId('beat-unit'),
  ).toHaveAttribute('data-quarters', '1')
  await expect(dialog.locator('dd', { hasText: '3/4' })).toHaveText(
    '3/4 · quarter = 80',
  )
  // nothing is saved until Add to library
  await dialog.getByRole('button', { name: 'Cancel' }).click()
  await expect(
    page.getByRole('heading', { name: 'Start building your library' }),
  ).toBeVisible()

  await page
    .getByTestId('import-input')
    .setInputFiles(`${FIXTURES}/brahms-op19-2-scheiden-und-meiden.mxl`)
  await title.fill('Scheiden und Meiden, Op. 19 No. 2')
  await dialog.getByRole('button', { name: 'Add to library' }).click()
  await expect(player(page)).toContainText('Scheiden und Meiden, Op. 19 No. 2')
})

test('a MusicXML file pre-fills the title and composer it states', async ({
  page,
}) => {
  await page.goto('/')
  await page
    .getByTestId('import-input')
    .setInputFiles(`${FIXTURES}/schumann-op48-04-wenn-ich-in-deine-augen-seh.musicxml`)
  const dialog = page.getByRole('dialog', { name: 'Import score' })
  // the song's movement title over the cycle's work title, and its composer, not the lyricist
  await expect(dialog.getByLabel('Title')).toHaveValue("Wenn ich in deine Augen seh'", { timeout: 30_000 })
  await expect(dialog.getByLabel('Composer')).toHaveValue('Robert Schumann')
})

test('a file that is not a score shows the error and changes nothing', async ({
  page,
}) => {
  await page.goto('/')
  await page.getByTestId('import-input').setInputFiles({
    name: 'Nocturne.mxl',
    mimeType: 'application/octet-stream',
    buffer: Buffer.from('PK not really a zip'),
  })
  const dialog = page.getByRole('dialog', { name: 'Import score' })
  await expect(dialog.getByRole('alert')).toContainText(
    'This file couldn’t be opened',
  )
  await expect(dialog).toContainText('Nothing in your library was changed')
  await expect(
    dialog.getByRole('button', { name: 'Choose another file' }),
  ).toBeVisible()
  await expect(dialog).toContainText(
    'In your notation app, choose Export, then MusicXML (.musicxml or .mxl).',
  )
  await expectNoPlatformNames(page)
  await dialog.getByRole('button', { name: 'Cancel' }).click()
  await expect(dialog).toBeHidden()
  await expect(
    page.getByRole('heading', { name: 'Start building your library' }),
  ).toBeVisible()
})

test('each way in on the empty Library starts its flow', async ({ page }) => {
  await page.addInitScript(() =>
    localStorage.setItem(
      'dev:fake-photo-reader',
      '{}',
    ),
  )
  await page.setViewportSize({ width: 1180, height: 820 })
  await page.goto('/')
  // one button finds any of the files
  const chosen = async (files: Parameters<FileChooser['setFiles']>[0]) => {
    await newPieceBy(page, 'import')
    const chooser = page.waitForEvent('filechooser')
    await page.getByRole('dialog', { name: 'Import score' }).getByRole('button', { name: 'Choose files' }).click()
    const accept = await (await chooser).element().getAttribute('accept')
    for (const kind of ['.mxl', '.musicxml', 'image/*', '.pdf']) expect(accept).toContain(kind)
    await (await chooser).setFiles(files)
  }
  await chosen({
    name: 'photo.png',
    mimeType: 'image/png',
    buffer: Buffer.from('iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mNk+M9QDwADhgGAWjR9awAAAABJRU5ErkJggg==', 'base64'),
  })
  const photo = page.getByRole('dialog', { name: '1 photo' })
  await photo.getByRole('button', { name: 'Cancel' }).click()
  await expect(photo).toBeHidden()
  await chosen(`${FIXTURES}/brahms-op19-2-scheiden-und-meiden.mxl`)
  const dialog = page.getByRole('dialog', { name: 'Import score' })
  await expect(
    dialog.getByRole('button', { name: 'Add to library' }),
  ).toBeVisible({
    timeout: 30_000,
  })
  await dialog.getByRole('button', { name: 'Cancel' }).click()
  await expect(dialog).toBeHidden()

  // a pasted screenshot goes to Arrange
  await page.evaluate(async () => {
    const c = document.createElement('canvas')
    const blob = await new Promise<Blob>((done) => c.toBlob((b) => done(b!)))
    const data = new DataTransfer()
    data.items.add(new File([blob], 'image.png', { type: 'image/png' }))
    document.body.dispatchEvent(
      new ClipboardEvent('paste', { clipboardData: data, bubbles: true }),
    )
  })
  const arrange = page.getByRole('dialog', { name: '1 photo' })
  await expect(arrange).toContainText('Pasted screenshot')
  await page.keyboard.press('Escape')
  await expect(arrange).toBeHidden()

  // New piece: the editor's New piece, or the guide that steers to Import
  await newPieceBy(page, 'write')
  await expect(
    page.getByRole('dialog', {
      name: /^(New score|Bring in a score to practise)$/,
    }),
  ).toBeVisible()
})

test('a file dropped anywhere on the empty Library is imported', async ({
  page,
}) => {
  await page.goto('/')
  const xml = readFileSync(
    `${FIXTURES}/schumann-op48-04-wenn-ich-in-deine-augen-seh.musicxml`,
    'utf8',
  )
  const data = await page.evaluateHandle((text) => {
    const transfer = new DataTransfer()
    transfer.items.add(
      new File([text], 'augen.musicxml', { type: 'application/xml' }),
    )
    return transfer
  }, xml)
  // on a card that has nothing to do with importing
  await page
    .getByRole('region', { name: 'Track your progress' })
    .dispatchEvent('drop', { dataTransfer: data })
  await page.getByRole('button', { name: 'Add to library' }).click()
  await expect(player(page)).toContainText("Wenn ich in deine Augen seh'", { timeout: 30_000 })
})

test('the empty Library and Import name no other app or website', async ({
  page,
}) => {
  await page.addInitScript(() =>
    localStorage.setItem(
      'dev:fake-photo-reader',
      '{}',
    ),
  )
  for (const width of [390, 1180]) {
    await page.setViewportSize({ width, height: width < 700 ? 844 : 820 })
    await page.goto('/')
    await expect(
      page.getByRole('heading', { name: 'Start building your library' }),
    ).toBeVisible()
    await expectNoPlatformNames(page)
    await newPieceBy(page, 'import')
    await expect(
      page.getByRole('dialog', { name: 'Import score' }),
    ).toBeVisible()
    await expectNoPlatformNames(page)
  }
})

test('an imported piece starts in Backlog and is picked in the player bar', async ({
  page,
}) => {
  await page.setViewportSize({ width: 1180, height: 820 })
  await page.goto('/')
  await importFixture(page, 'brahms-op19-2-scheiden-und-meiden.mxl', true)
  const stages = page.getByRole('group', { name: 'Stage' })
  await expect(stages.getByRole('button', { name: /^Backlog 1/ })).toBeVisible()
  await expect(stages.getByRole('button', { name: /^Learning 0/ })).toBeVisible()
  await expect(page.getByRole('button', { name: 'More for Scheiden und Meiden' }).first()).toBeVisible()
  await expect(player(page)).toContainText('Scheiden und Meiden')
  await expect(player(page)).toContainText('Not started yet')
  await expect(player(page).getByRole('button', { name: 'Open', exact: true })).toBeVisible()
})

test('phone width imports from the header and shows rows', async ({ page }) => {
  await page.setViewportSize({ width: 390, height: 844 })
  await page.goto('/')
  await importFixture(page, 'brahms-op19-2-scheiden-und-meiden.mxl')
  await importFixture(page, 'schumann-op25-18-venetianische-lieder-2.mxl')
  await expect(
    page.getByRole('button', { name: 'New score', exact: true }),
  ).toBeVisible()
  await expect(page.getByRole('list', { name: 'Scores' }).last()).toContainText(
    'Scheiden und Meiden',
  )
})

test('a narrow phone shows the whole header and the whole view switch', async ({ page }) => {
  await page.setViewportSize({ width: 360, height: 700 })
  await page.goto('/')
  await importFixture(page, 'brahms-op19-2-scheiden-und-meiden.mxl')
  const box = async (at: ReturnType<Page['locator']>) => (await at.boundingBox())!
  const shared = await box(page.getByRole('link', { name: 'Shared', exact: true }))
  const profile = await box(page.getByRole('link', { name: 'Profile' }).first())
  expect(shared.x + shared.width).toBeLessThanOrEqual(profile.x)
  const names = await box(page.getByRole('radio', { name: 'Names' }))
  expect(names.x + names.width).toBeLessThanOrEqual(360 - 16)
})

/** Practice records for stored pieces, by title: where each was left and
 * when, as practising saves them. */
async function seedPractice(
  page: Page,
  records: {
    title: string
    bar: string
    daysAgo?: number
    loop?: { from: number; to: number; label: string }
  }[],
) {
  await page.evaluate(async (records) => {
    const db = await new Promise<IDBDatabase>((resolve, reject) => {
      const open = indexedDB.open('musical-sight')
      open.onsuccess = () => resolve(open.result)
      open.onerror = () => reject(open.error)
    })
    const read = db.transaction('pieces').objectStore('pieces').getAll()
    const pieces = await new Promise<{ id: string; title: string }[]>(
      (resolve) => (read.onsuccess = () => resolve(read.result)),
    )
    const store = db.transaction('practice', 'readwrite')
    for (const r of records) {
      const at = new Date(Date.now() - (r.daysAgo ?? 0) * 86_400_000).toISOString()
      store.objectStore('practice').put({
        id: `seed-${r.title}`,
        pieceId: pieces.find((p) => p.title === r.title)!.id,
        practisedAt: at,
        positionMs: 0,
        bar: r.bar,
        lastBar: '40',
        progress: 0.25,
        loop: r.loop ?? null,
        playedMs: {},
        playedIn: {},
        createdAt: at,
        updatedAt: at,
        deleted: false,
        schemaVersion: 1,
      })
    }
    await new Promise((resolve) => (store.oncomplete = resolve))
    db.close()
  }, records)
}

test('the player bar shows what the score states: composer, key, time and tempo', async ({
  page,
}) => {
  await page.setViewportSize({ width: 1180, height: 820 })
  await page.goto('/')
  await importFixture(page, 'brahms-op19-2-scheiden-und-meiden.mxl')
  await page.getByTestId('import-input').setInputFiles({
    name: 'Sketch.musicxml',
    mimeType: 'application/xml',
    buffer: Buffer.from(
      '<?xml version="1.0"?><score-partwise version="4.0"><part-list><score-part id="P1"><part-name>Piano</part-name></score-part></part-list><part id="P1"><measure number="1"><attributes><divisions>1</divisions><clef><sign>G</sign><line>2</line></clef></attributes><note><pitch><step>C</step><octave>5</octave></pitch><duration>4</duration><type>whole</type></note></measure></part></score-partwise>',
    ),
  })
  await page.getByRole('button', { name: 'Add to library' }).click()
  await expect(page.getByRole('status')).toContainText('Sketch was added to your library')
  // a score that states none of them shows none
  await expect(player(page)).toContainText(/Not started yet\s*1 measure\s*Preview/)
  await stage(page, /^All/).click()
  await tile(page, 'Scheiden und Meiden').getByRole('button', { name: /^Scheiden/ }).click()
  await expect(player(page)).toContainText('Johannes Brahms')
  await expect(player(page)).toContainText('measures · D minor · 3/4 · 80 bpm')
})

test('an imported score gets a level from its notes, to filter by', async ({ page }) => {
  await page.setViewportSize({ width: 1600, height: 820 })
  await page.goto('/')
  await importFixture(page, 'brahms-op19-2-scheiden-und-meiden.mxl')
  await page.getByRole('button', { name: 'Level', exact: true }).click()
  const level = page.getByRole('option', { name: /^(Beginner|Easy|Medium|Hard|Expert)/ })
  await expect(level).toHaveCount(1)
  await level.click()
  await expect(level).toHaveAttribute('aria-selected', 'true')
  await expect(page.getByRole('list', { name: 'Scores', exact: true })).toContainText('Scheiden und Meiden')
})

test('a practised piece says where it was left, and Open takes the learner there', async ({
  page,
}) => {
  await page.setViewportSize({ width: 1180, height: 820 })
  await page.goto('/')
  await importFixture(page, 'brahms-op19-2-scheiden-und-meiden.mxl')
  await importFixture(page, 'schumann-op48-04-wenn-ich-in-deine-augen-seh.musicxml')
  await seedPractice(page, [{ title: 'Scheiden und Meiden', bar: '10' }])
  await page.reload()
  // the last practised comes first, with the day
  const pieces = page.getByRole('list', { name: 'Scores', exact: true }).getByRole('listitem')
  await expect(pieces).toHaveText([/Scheiden und Meiden.*Today/, /Wenn ich/])
  await pieces.nth(1).getByRole('button', { name: /^Wenn ich/ }).click()
  await expect(player(page).getByRole('button', { name: 'Open', exact: true })).toBeVisible()
  await pieces.first().getByRole('button', { name: /^Scheiden/ }).click()
  await expect(player(page)).toContainText('Measure 10 of 40')

  // on a phone the bar is above the tabs
  await page.setViewportSize({ width: 390, height: 844 })
  const tabs = page.getByRole('navigation', { name: 'Main' }).filter({ visible: true })
  await expect
    .poll(async () => {
      const [bar, nav] = [(await player(page).boundingBox())!, (await tabs.boundingBox())!]
      return Math.round(bar.y + bar.height - nav.y)
    })
    .toBeLessThanOrEqual(1)
  await player(page).getByRole('button', { name: 'Open', exact: true }).click()
  await expect(page).toHaveURL(/\/practice\/[\w-]+$/)
  await page.goBack()

  // pressing a piece twice opens it too
  await page.setViewportSize({ width: 1180, height: 820 })
  await pieces.first().getByRole('button', { name: /^Scheiden/ }).dblclick()
  await expect(page).toHaveURL(/\/practice\/[\w-]+$/)
})

test('an import being read stands above the pieces', async ({ page }) => {
  await page.addInitScript(() =>
    localStorage.setItem(
      'dev:fake-photo-reader',
      JSON.stringify({
        stepMs: 60_000,
        checks: [{ lines: [{ corners: [[0, 0], [10, 0], [10, 10], [0, 10]] }], warning: null }],
      }),
    ),
  )
  await page.setViewportSize({ width: 1180, height: 820 })
  await page.goto('/')
  await importFixture(page, 'brahms-op19-2-scheiden-und-meiden.mxl')
  await seedPractice(page, [{ title: 'Scheiden und Meiden', bar: '10' }])
  await page.reload()
  const photo = await page.evaluate(() => {
    const c = document.createElement('canvas')
    c.width = 240
    c.height = 120
    const g = c.getContext('2d')!
    g.fillStyle = '#fff'
    g.fillRect(0, 0, 240, 120)
    g.fillStyle = '#222'
    for (let l = 0; l < 5; l++) g.fillRect(16, 30 + l * 7, 208, 1)
    return c.toDataURL('image/png')
  })
  await newPieceBy(page, 'import')
  await page.getByTestId('photo-input').setInputFiles({
    name: 'photo-1.png',
    mimeType: 'image/png',
    buffer: Buffer.from(photo.split(',')[1]!, 'base64'),
  })
  await page
    .getByRole('dialog', { name: '1 photo' })
    .getByRole('button', { name: 'Transcribe 1 photo' })
    .click()
  await page
    .getByRole('dialog', { name: 'Transcribing 1 photo' })
    .getByRole('button', { name: 'Close' })
    .last()
    .click()
  const pending = page.getByRole('region', { name: 'Import from photos' })
  const pieces = page.getByRole('list', { name: 'Scores', exact: true })
  await expect(pending).toBeVisible()
  await expect(pieces).toBeVisible()
  expect((await pending.boundingBox())!.y).toBeLessThan(
    (await pieces.boundingBox())!.y,
  )
})

test('phone width previews the score in a sheet before adding it', async ({
  page,
}) => {
  await page.setViewportSize({ width: 390, height: 844 })
  await page.goto('/')
  const choose = () =>
    page
      .getByTestId('import-input')
      .setInputFiles(`${FIXTURES}/brahms-op19-2-scheiden-und-meiden.mxl`)
  await choose()
  const sheet = page.getByRole('dialog', { name: 'Import score' })
  await expect(sheet.getByText('Preview')).toBeVisible({ timeout: 30_000 })
  await expect(sheet.locator('figure .note').first()).toBeAttached()
  await expect(sheet.getByLabel('Title')).toHaveValue('Scheiden und Meiden')
  await expect(sheet.getByLabel('Composer')).toHaveValue('Johannes Brahms')
  // Key and Time over Measures and Parts
  const facts = sheet.locator('dl > div')
  await expect(facts).toHaveText([
    'KeyF major or D minor',
    'Time3/4 · 80 bpm',
    /^Measures\d+$/,
    'PartsPiano · RH, LH + 1 staff',
  ])
  const [key, time, bars] = await Promise.all(
    [0, 1, 2].map(async (i) => (await facts.nth(i).boundingBox())!),
  )
  expect(time!.y).toBe(key!.y)
  expect(time!.x).toBeGreaterThan(key!.x)
  expect(bars!.y).toBeGreaterThan(key!.y)

  // Cancel saves nothing
  await sheet.getByRole('button', { name: 'Cancel' }).click()
  await expect(sheet).toBeHidden()
  await expect(
    page.getByRole('heading', { name: 'Start building your library' }),
  ).toBeVisible()

  await choose()
  await sheet.getByLabel('Title').fill('Scheiden und Meiden, Op. 19 No. 2')
  await sheet.getByRole('button', { name: 'Add to library' }).click()
  await expect(page.getByRole('status')).toContainText(
    'added to your library',
    { timeout: 30_000 },
  )
  await expect(
    page.getByText('Scheiden und Meiden, Op. 19 No. 2').first(),
  ).toBeVisible()
})

test('a score file that was cut off is refused, not kept as a shorter score', async ({ page }) => {
  const whole = readFileSync(`${FIXTURES}/chopin-prelude-20.musicxml`, 'utf8')
  await page.goto('/')
  await page.getByTestId('import-input').setInputFiles({
    name: 'half.musicxml',
    mimeType: 'application/xml',
    buffer: Buffer.from(whole.slice(0, whole.length / 2)),
  })
  await expect(page.getByText('This file couldn’t be opened')).toBeVisible({ timeout: 30_000 })
  await expect(page.getByRole('button', { name: 'Add to library' })).toHaveCount(0)
})
