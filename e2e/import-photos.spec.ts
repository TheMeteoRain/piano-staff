import { readdirSync } from 'node:fs'
import { expect, passUntil, test, type Page } from './test'
import { expectNoMusicalBars } from './wording'
import { newPieceBy } from './pieces'

// Import from photos runs on the fake photo reader (packages/platform-fake):
// with DEVELOPMENT_TOOLS on, the composition root swaps it in when
// localStorage holds `dev:fake-photo-reader` (JSON FakePhotoReaderOptions;
// apps/web/src/app/fake-photo-reader.ts). Its reading is three lines of a
// 4/4 piece of six bars from two photos, where bar 4 holds three beats,
// one repeated line is left out and one line is read with low confidence.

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
const CHECKS = [
  ok(3),
  ok(2),
  { ...ok(3), warning: 'blurry' },
  { ...ok(2), warning: 'cut-off' },
]

// the reader downloaded and three lines in every photo, unless a test says
// otherwise
async function useFakeReader(page: Page, options: object) {
  await page.addInitScript(
    (o) => localStorage.setItem('dev:fake-photo-reader', JSON.stringify(o)),
    { checks: [ok(3)], ...options },
  )
}

// small photos of printed music: staff lines drawn on a canvas in the page
async function photos(page: Page, n: number) {
  const urls = await page.evaluate((count) => {
    return Array.from({ length: count }, (_, i) => {
      const c = document.createElement('canvas')
      c.width = 240
      c.height = 300
      const g = c.getContext('2d')!
      g.fillStyle = '#fff'
      g.fillRect(0, 0, 240, 300)
      g.fillStyle = '#222'
      for (let s = 0; s < 2 + (i % 2); s++)
        for (let l = 0; l < 5; l++) g.fillRect(16, 30 + s * 90 + l * 7, 208, 1)
      return c.toDataURL('image/png')
    })
  }, n)
  return urls.map((url, i) => ({
    name: `photo-${i + 1}.png`,
    mimeType: 'image/png',
    buffer: Buffer.from(url.split(',')[1]!, 'base64'),
  }))
}

async function paste(page: Page) {
  await page.evaluate(async () => {
    const c = document.createElement('canvas')
    c.width = 200
    c.height = 120
    const blob = await new Promise<Blob>((done) => c.toBlob((b) => done(b!)))
    const data = new DataTransfer()
    data.items.add(new File([blob], 'image.png', { type: 'image/png' }))
    document.body.dispatchEvent(
      new ClipboardEvent('paste', { clipboardData: data, bubbles: true }),
    )
  })
}

test('reads photos into a score: sign-in, arrange, reading in the background, Open score', async ({
  page,
}) => {
  await useFakeReader(page, { signedIn: false, stepMs: 250, checks: CHECKS })
  await page.setViewportSize({ width: 1180, height: 820 })
  await page.goto('/')
  await newPieceBy(page, 'import')

  // what can be imported, and the paste shortcut
  const entry = page.getByRole('dialog', { name: 'Import score' })
  await expect(entry.getByRole('list', { name: 'What you can import' }).getByRole('listitem')).toHaveText([/^MusicXML/, /^Photos/, /^PDF/])
  await expect(entry.getByText('paste a screenshot')).toBeVisible()
  await page.getByTestId('photo-input').setInputFiles(await photos(page, 4))

  // Maestro reads on the backend, for signed-in people
  const ask = page.getByRole('dialog', { name: 'Sign in to transcribe' })
  await expect(ask).toContainText('on our servers and deletes them once they’re read')
  await ask.getByRole('button', { name: 'Sign in' }).click()

  // Arrange: the photos in reading order with their quality hints
  const arrange = page.getByRole('dialog', { name: '4 photos' })
  const list = arrange.getByRole('list', { name: 'Photos' })
  await expect(list.getByRole('listitem')).toHaveText([
    /Photo 1.*3 lines found/,
    /Photo 2.*2 lines found/,
    /Photo 3.*Blurry · retake/,
    /Photo 4.*Cut off at the edge/,
    /Add photos/,
  ], { timeout: 10_000 })
  // reordered from the keyboard, and announced
  await arrange.getByRole('button', { name: 'Move Photo 1', exact: true }).press('ArrowRight')
  await expect(list.getByRole('listitem').first()).toContainText('2 lines found')
  await expect(arrange.getByRole('status')).toHaveText(
    'Photo 2 moved to place 2 of 4',
  )
  await expect(arrange.getByText('Photos are read on our servers, then deleted')).toBeVisible()
  await arrange.getByRole('button', { name: 'Transcribe 4 photos' }).click()

  // reading: the steps on a rail, the current one marked
  const reading = page.getByRole('dialog', { name: 'Transcribing 4 photos' })
  await expect(
    reading.getByRole('list', { name: 'Steps' }).locator('[aria-current=step]'),
  ).toContainText('Finding the music')
  await expect(reading).toContainText(/Photo \d of 4/)
  // closing never stops it
  await reading.getByRole('button', { name: 'Close' }).last().click()
  await expect(reading).toBeHidden()

  // the Library shows where it is, and the navigation carries a sign
  const pending = page.getByRole('region', { name: 'Import from photos' })
  await expect(pending).toContainText('Transcribing 4 photos')
  await expect(pending).toContainText(/· photo \d of 4/)
  const library = page
    .getByRole('navigation', { name: 'Main' })
    .getByRole('link', { name: /Library/ })
  await expect(library).toContainText('transcribing photos')

  // done: Ready, without a pop-up
  await expect(pending).toContainText('Ready', { timeout: 15_000 })
  await expect(pending).toContainText('3 lines from 4 photos')
  await expect(page.getByRole('dialog')).toHaveCount(0)
  await expectNoMusicalBars(page)
  await pending.getByRole('button', { name: 'Open score' }).click()

  // no title read or typed: Untitled score, in the editor with To check open
  await expect(page).toHaveURL(/\/edit\//, { timeout: 30_000 })
  await expect(page.getByTestId('to-check-count')).toHaveText('2', { timeout: 60_000 })
  await expect(page.getByText('Untitled score').first()).toBeVisible()
  await page.getByRole('button', { name: 'Library' }).click()
  // a read score starts in Backlog; the Library shows it picked
  await expect(page.getByRole('group', { name: 'Stage' }).getByRole('button', { name: /^Backlog 1/ })).toBeVisible()
  await expect(page.getByRole('button', { name: /^Preview ./ })).toContainText('Untitled score')
  await expect(page.getByRole('button', { name: 'More for Untitled score' }).first()).toBeVisible({ timeout: 30_000 })
  await expect(pending).toBeHidden()
  await expect(library).not.toContainText('transcribing photos')
})

test.describe('in a narrow window on a computer', () => {
  test.use({ deviceView: 'auto', viewport: { width: 640, height: 800 } })

  test('the menu button says photos are being transcribed', async ({ page }) => {
    await useFakeReader(page, { stepMs: 250 })
    await page.goto('/')
    const menu = page.getByRole('button', { name: /^Menu/ })
    await expect(menu).toHaveAccessibleName('Menu')
    await page.getByTestId('photo-input').setInputFiles(await photos(page, 1))
    await page.getByRole('button', { name: /^Transcribe/ }).click()
    await page.getByRole('dialog').getByRole('button', { name: 'Close' }).last().click()
    await expect(menu).toHaveAccessibleName('Menu, transcribing photos')
  })
})

test('Score details: each field waits for Maestro, then is editable, found or not', async ({
  page,
}) => {
  // a reader that reads the title and composer on photo 1 while it finds its lines
  await useFakeReader(page, { stepMs: 1000, text: { title: 'Menuet en sol', composer: 'Christian Petzold' } })
  await page.clock.install()
  await page.setViewportSize({ width: 1180, height: 820 })
  await page.goto('/')
  await page.getByTestId('photo-input').setInputFiles(await photos(page, 2))
  // only the test moves the reading on
  await expect(page.getByRole('dialog', { name: '2 photos' })).toBeVisible()
  await page.clock.pauseAt(await page.evaluate(() => Date.now() + 1_000))
  await page
    .getByRole('dialog', { name: '2 photos' })
    .getByRole('button', { name: 'Transcribe 2 photos' })
    .click()

  const reading = page.getByRole('dialog', { name: /^Transcribing/ })
  await reading.getByRole('radio', { name: 'Score details' }).click()
  const field = (name: string) => reading.getByLabel(name, { exact: true })
  // waiting: not editable, a pulsing bar, the same line under every field
  for (const name of ['Title', 'Composer', 'Key', 'Time', 'Tempo']) {
    await expect(field(name)).toHaveAttribute('readonly', '')
    await expect(field(name)).toHaveAccessibleDescription('Waiting for Maestro…')
  }
  await expect(reading.getByTestId('detail-reading')).toHaveCount(5)
  await expect(reading).toContainText('Maestro keeps transcribing while you type.')
  // the stage stays in view above the tabs
  await expect(reading.getByText(/^Finding the music · \d+%$/)).toBeVisible()

  // found: the value, with where it was read, and editable
  const title = field('Title')
  await passUntil(page, () => expect(title).toHaveValue('Menuet en sol', { timeout: 100 }))
  await expect(title).toHaveAccessibleDescription('From photo 1 · check the spelling')
  await expect(title).not.toHaveAttribute('readonly')
  await expect(field('Composer')).toHaveValue('Christian Petzold')
  await expect(field('Composer')).toHaveAccessibleDescription('From photo 1')
  // key and time from line 1; line 1 has no metronome mark, so no tempo
  await passUntil(page, () => expect(field('Key')).toHaveValue('C major', { timeout: 100 }))
  await expect(field('Key')).toHaveAccessibleDescription('From line 1')
  await expect(field('Time')).toHaveValue('4/4')
  const tempo = field('Tempo')
  await expect(tempo).toHaveValue('')
  await expect(tempo).toHaveAttribute('placeholder', 'Type the tempo')
  await expect(tempo).toHaveAccessibleDescription('Not found in the photos')
  await expect(tempo).not.toHaveAttribute('readonly')
  await expect(reading.getByTestId('detail-reading')).toHaveCount(0)

  // typing renames the dialog and stays; what was read is offered
  await title.fill('Minuet in G')
  await expect(page.getByRole('dialog', { name: 'Transcribing Minuet in G' })).toBeVisible()
  await expect(title).toHaveAccessibleDescription('Maestro read “Menuet en sol” · Use it')
  await tempo.fill('96')
  await expect(tempo).toHaveValue('96')

  // at Ready the closing line drops its last sentence; Open score takes the title typed
  const ready = page.getByRole('dialog', { name: 'Ready' })
  await passUntil(page, () => expect(ready).toBeVisible({ timeout: 100 }))
  await expect(ready).toContainText('Maestro fills in what it can read; anything you type stays as you typed it.')
  await expect(ready).not.toContainText('Maestro keeps transcribing')
  await expect(ready.getByLabel('Title', { exact: true })).toHaveValue('Minuet in G')
  await ready.getByRole('button', { name: 'Open score' }).click()
  await expect(page).toHaveURL(/\/edit\//, { timeout: 30_000 })
  await expect(page.getByText('Minuet in G').first()).toBeVisible({ timeout: 30_000 })
})

test('correcting a misread key while importing makes the notes sound in it', async ({ page }) => {
  await useFakeReader(page, { stepMs: 50 })
  await page.setViewportSize({ width: 1180, height: 820 })
  await page.goto('/')
  await newPieceBy(page, 'import')
  await page.getByTestId('photo-input').setInputFiles(await photos(page, 1))
  await page.getByRole('button', { name: /^Transcribe 1 photo/ }).click()
  const ready = page.getByRole('dialog', { name: 'Ready' })
  await expect(ready).toBeVisible({ timeout: 30_000 })
  await ready.getByRole('radio', { name: 'Score details' }).click()
  await expect(ready.getByLabel('Key', { exact: true })).toHaveValue('C major')
  await ready.getByLabel('Key', { exact: true }).fill('G major')
  await ready.getByRole('button', { name: 'Open score' }).click()
  await expect(page).toHaveURL(/\/edit\//, { timeout: 30_000 })
  const sheet = page.locator('.score-page')
  await expect(sheet.locator('g.system').first().locator('g.keySig g.keyAccid')).toHaveCount(2, { timeout: 60_000 })
  // the F's read in C major are F sharps now: none shows a natural
  await expect(sheet.locator('g.note g.accid use')).toHaveCount(0)
})

test('offline, signing in says so and can be tried again', async ({
  page,
}) => {
  await useFakeReader(page, { signedIn: false, offline: true })
  await page.setViewportSize({ width: 1180, height: 820 })
  await page.goto('/')
  await newPieceBy(page, 'import')
  await page.getByTestId('photo-input').setInputFiles(await photos(page, 1))
  await page.getByRole('button', { name: 'Sign in' }).click()
  const offline = page.getByRole('dialog', {
    name: 'Couldn’t reach the sign-in page',
  })
  await expect(offline.getByRole('alert')).toContainText('Your photos are kept')
  // still offline: trying again ends in the same place
  await offline.getByRole('button', { name: 'Try again' }).click()
  await expect(offline).toBeVisible()
  await offline.getByRole('button', { name: 'Not now' }).click()
  await expect(page.getByRole('dialog')).toHaveCount(0)
})

/** Starts transcribing `n` photos with the fake reader. */
async function startReading(page: Page, n: number, options: Parameters<typeof useFakeReader>[1]) {
  await useFakeReader(page, options)
  await page.setViewportSize({ width: 1180, height: 820 })
  await page.goto('/')
  await newPieceBy(page, 'import')
  await page.getByTestId('photo-input').setInputFiles(await photos(page, n))
  await page.getByRole('button', { name: `Transcribe ${n} photo${n > 1 ? 's' : ''}` }).click()
  return page.getByRole('dialog', { name: `Transcribing ${n} photo${n > 1 ? 's' : ''}` })
}

interface Seen {
  step: string
  view: string
  page: string
}
/** Records, on every change, the rail's current step with its meta, and
 * the picture's step and page, into `window.seen`. */
const recordReading = (page: Page) =>
  page.addInitScript(() => {
    const seen: { step: string; view: string; page: string }[] = []
    Object.assign(window, { seen })
    document.addEventListener('DOMContentLoaded', () =>
      new MutationObserver(() => {
        const view = document.querySelector<HTMLElement>('[role=dialog] [data-testid=photo-view]')
        if (!view?.dataset.step) return
        const step = document.querySelector('[role=dialog] [aria-current=step]')?.textContent?.trim() ?? ''
        const now = { step, view: view.dataset.step, page: view.dataset.page! }
        if (JSON.stringify(seen.at(-1)) !== JSON.stringify(now)) seen.push(now)
      }).observe(document.body, { subtree: true, childList: true, characterData: true, attributes: true }),
    )
  })
const recorded = (page: Page) => page.evaluate(() => (window as unknown as { seen: Seen[] }).seen)

test('Maestro at work: finding the music, writing the notes, then Ready, never ahead of the reading', async ({ page }) => {
  test.setTimeout(90_000)
  await recordReading(page)
  const reading = await startReading(page, 2, { stepMs: 1000 })
  // an illustration of the work, never the learner's photos
  await expect(reading.getByTestId('photo-view').locator('canvas')).toBeVisible()
  await expect(reading.getByTestId('photo-view').locator('img, image')).toHaveCount(0)
  await expect(reading.getByRole('list', { name: 'Steps' }).getByRole('listitem')).toHaveText([/Finding the music/, /Writing the notes/, /Ready/])
  await expect(reading.getByTestId('time-left')).toHaveText(/^(About \d+ s left|A few seconds left)$/, { timeout: 30_000 })

  const ready = page.getByRole('dialog', { name: 'Ready' })
  await expect(ready).toBeVisible({ timeout: 30_000 })
  await expect(ready.getByTestId('stage')).toHaveText('Ready · 3 lines, 6 measures, 1 to look at')
  await expect(ready).toContainText('Done in under a minute. Open it to look at the marked measure.')
  await expect(ready.getByRole('list', { name: 'Steps' }).getByRole('listitem')).toHaveText([
    'Finding the music, done4 lines in 2 photos',
    'Writing the notes, done6 measures',
    'Ready, done1 measure to look at',
  ])
  await expect(ready.getByRole('button', { name: 'Stop transcribing' })).toHaveCount(0)
  // the track is full, one colour and still: no sheen left sweeping it
  const track = ready.getByRole('progressbar', { name: 'Transcribing' })
  await expect(track).toHaveAttribute('aria-valuenow', '100')
  await expect(track.locator('span')).toHaveCount(0)
  await expect
    .poll(() => track.evaluate((t) => (t.firstElementChild as HTMLElement).getBoundingClientRect().width / t.getBoundingClientRect().width))
    .toBe(1)
  // Close became the primary Open score: a pop, then a soft ring every 4 s
  const open = ready.getByRole('button', { name: 'Open score' })
  await expect(open).toBeVisible()
  expect(await open.evaluate((b) => getComputedStyle(b).animationName)).toMatch(/ready-pop.*ready-ring/)
  expect(await open.evaluate((b) => getComputedStyle(b).animationIterationCount)).toBe('1, infinite')
  await expect(ready.getByTestId('photo-view')).toHaveAttribute('data-step', 'ready', { timeout: 20_000 })

  const seen = await recorded(page)
  const changes = (all: string[]) => all.filter((s, k) => s !== all[k - 1])
  expect(changes(seen.map((s) => s.view))).toEqual(['finding', 'writing', 'ready'])
  expect(changes(seen.map((s) => s.page))).toEqual(['1', '2'])
  // the picture writes only once the reading does, and is ready only after it
  const order = ['finding', 'writing', 'ready']
  for (const s of seen) {
    const real = s.step.startsWith('Finding') ? 0 : s.step.startsWith('Writing') ? 1 : 2
    expect(order.indexOf(s.view)).toBeLessThanOrEqual(real)
  }
  // the real line and measures so far, a measure at a time, and a line's total never shows
  const metas = seen.map((s) => s.step).filter((s) => s.startsWith('Writing the notesLine'))
  for (const want of ['Line 1 of 4', 'Line 1 of 4 · 1 measure so far', 'Line 1 of 4 · 2 measures so far', 'Line 4 of 4 · 1 measure so far'])
    expect(metas).toContain(`Writing the notes${want}`)
  expect(metas.every((m) => /^Writing the notesLine \d of 4( · \d measures? so far)?$/.test(m))).toBe(true)
})

test('Maestro at work: a reading done at once never waits for its picture, which follows within seconds', async ({ page }) => {
  test.setTimeout(90_000)
  await startReading(page, 5, { stepMs: 0 })
  const ready = page.getByRole('dialog', { name: 'Ready' })
  await expect(ready.getByRole('button', { name: 'Open score' })).toBeEnabled({ timeout: 10_000 })
  const view = ready.getByTestId('photo-view')
  expect(await view.getAttribute('data-step')).not.toBe('ready')
  // about 3 s; it moves at most 50 ms a frame, so far longer where few are drawn
  await expect(view).toHaveAttribute('data-step', 'ready', { timeout: 60_000 })
  await expect(view).toHaveAttribute('data-page', '5')
})

test('Maestro at work: shown again mid-reading, the picture stands where the reading is', async ({ page }) => {
  const reading = await startReading(page, 1, { stepMs: 1500 })
  await expect(reading.locator('[aria-current=step]')).toContainText('Writing the notes', { timeout: 30_000 })
  await reading.getByRole('radio', { name: 'Score details' }).click()
  await reading.getByRole('radio', { name: 'Progress' }).click()
  await expect(reading.getByTestId('photo-view')).toHaveAttribute('data-step', 'writing', { timeout: 500 })
})

test('Maestro at work: the texts count a photo’s real lines', async ({ page }) => {
  test.setTimeout(60_000)
  const musicxml =
    '<?xml version="1.0" encoding="UTF-8"?><score-partwise version="4.0"><part-list><score-part id="P1"><part-name>Piano</part-name></score-part></part-list>' +
    '<part id="P1"><measure number="1"><attributes><divisions>1</divisions><time><beats>4</beats><beat-type>4</beat-type></time>' +
    '<clef><sign>G</sign><line>2</line></clef></attributes><note><pitch><step>C</step><octave>5</octave></pitch><duration>4</duration><type>whole</type></note></measure></part></score-partwise>'
  // twelve lines on photo 1 (the fake reads lines 1–11 as repeats of line 12)
  const reading = await startReading(page, 1, { stepMs: 250, reading: { musicxml, lines: [{ photo: 1, line: 12, bars: [1, 1] }] } })
  await expect(reading.locator('[aria-current=step]')).toContainText('Line 7 of 12', { timeout: 30_000 })
})

test('Maestro at work: the picture keeps moving while Maestro looks, even when the system asks for reduced motion', async ({
  page,
}) => {
  await page.emulateMedia({ reducedMotion: 'reduce' })
  const reading = await startReading(page, 1, { stepMs: 0, loadMs: 4000 })
  const view = reading.getByTestId('photo-view')
  await expect(view).toHaveAttribute('data-step', 'finding')
  await expect(page.getByTestId('step-pulse')).toBeVisible()
  const picture = () => view.locator('canvas').evaluate((c: HTMLCanvasElement) => c.toDataURL())
  const before = await picture()
  await expect.poll(async () => (await picture()) !== before).toBe(true)
  await expect(view).toHaveAttribute('data-step', 'finding')
})

test('AI model: another Maestro can be picked, the next one is listed but not yet', async ({ page }) => {
  await useFakeReader(page, { stepMs: 400 })
  await page.setViewportSize({ width: 1180, height: 820 })
  await page.goto('/')
  await newPieceBy(page, 'import')
  await page.getByTestId('photo-input').setInputFiles(await photos(page, 1))
  const field = page.getByRole('button', { name: /^AI model Maestro 8/ })
  await field.click()
  const coming = page.getByRole('option', { name: /Maestro 9/ })
  await expect(coming).toContainText('TBA')
  await expect(coming).toBeDisabled()
  await coming.click({ force: true })
  await expect(field).toBeVisible()
  await expect(page.getByRole('option', { name: /Maestro 8.*Default/ })).toHaveAttribute('aria-selected', 'true')
  // the field pressed again closes the list, and so does the chosen Maestro
  const list = page.getByRole('listbox', { name: 'Maestros' })
  await field.click()
  await expect(list).toBeHidden()
  await field.click()
  await page.getByRole('option', { name: /Maestro 8/ }).click()
  await expect(list).toBeHidden()
  await expect(field).toBeVisible()
  await field.click()
  await page.getByRole('option', { name: /Maestro 7/ }).click()
  await page.getByRole('button', { name: 'Transcribe 1 photo with Maestro 7' }).click()
  await expect(page.getByRole('dialog', { name: 'Transcribing 1 photo' })).toContainText('Maestro 7')
})

test('Stop transcribing goes back to the photos', async ({ page }) => {
  await useFakeReader(page, { stepMs: 400 })
  await page.setViewportSize({ width: 1180, height: 820 })
  await page.goto('/')
  await newPieceBy(page, 'import')
  await page.getByTestId('photo-input').setInputFiles(await photos(page, 2))
  await page
    .getByRole('dialog', { name: '2 photos' })
    .getByRole('button', { name: 'Transcribe 2 photos' })
    .click()
  await page
    .getByRole('dialog', { name: 'Transcribing 2 photos' })
    .getByRole('button', { name: 'Stop transcribing' })
    .click()
  await expect(page.getByRole('dialog', { name: '2 photos' })).toBeVisible()
  await expect(
    page.getByRole('region', { name: 'Import from photos' }),
  ).toBeHidden()
})

test('pasted screenshots open Import from the Library, one entry each', async ({
  page,
}) => {
  await useFakeReader(page, {})
  await page.setViewportSize({ width: 1180, height: 820 })
  await page.goto('/')
  await expect(page.getByRole('heading', { name: 'Start building your library' })).toBeVisible()
  await paste(page)
  const arrange = page.getByRole('dialog', { name: '1 photo' })
  await expect(arrange).toContainText('Pasted screenshot')
  await paste(page)
  await expect(
    page
      .getByRole('dialog', { name: '2 photos' })
      .getByRole('list', { name: 'Photos' })
      .getByRole('listitem'),
  ).toHaveText([
    /Pasted screenshot.*3 lines found/,
    /Pasted screenshot 2.*3 lines found/,
    /Add photos/,
  ])
})

test('no music found keeps the photos, also after a reload', async ({ page, browserName }) => {
  await useFakeReader(page, { reading: 'no-music', stepMs: 100 })
  await page.setViewportSize({ width: 1180, height: 820 })
  await page.goto('/')
  await newPieceBy(page, 'import')
  await page.getByTestId('photo-input').setInputFiles(await photos(page, 2))
  await page.getByRole('button', { name: 'Transcribe 2 photos' }).click()
  const none = page.getByRole('dialog', { name: 'No music found' })
  await expect(none.getByRole('alert')).toContainText(
    'Nothing was added to your library',
  )
  if (browserName !== 'webkit') {
    // WebKit stores no pictures in the temporary profile tests run in
    await page.waitForTimeout(300)
    await page.reload()
    await expect(page.getByRole('dialog', { name: '2 photos' })).toBeVisible()
    return
  }
  await none.getByRole('button', { name: 'Back to photos' }).click()
  await expect(page.getByRole('dialog', { name: '2 photos' })).toBeVisible()
})

test('phone: the Import sheet offers photos; the tab bar shows a reading', async ({
  page,
}) => {
  await useFakeReader(page, { stepMs: 600 })
  await page.setViewportSize({ width: 390, height: 844 })
  await page.goto('/')
  await newPieceBy(page, 'import')
  const entry = page.getByRole('dialog', { name: 'Import score' })
  for (const name of ['Choose files', 'Take photos'])
    await expect(entry.getByRole('button', { name })).toBeVisible()
  await page.getByTestId('photo-input').setInputFiles(await photos(page, 3))
  const arrange = page.getByRole('dialog', { name: '3 photos' })
  await expect(
    arrange.getByRole('button', { name: 'Retake Photo 2' }),
  ).toBeVisible()
  await arrange.getByRole('button', { name: 'Remove Photo 3' }).click()
  await page.getByRole('button', { name: 'Transcribe 2 photos' }).click()
  const reading = page.getByRole('dialog', { name: 'Transcribing 2 photos' })
  // the view scales down to the sheet's width
  const width = (await reading.getByTestId('photo-view').boundingBox())!.width
  expect(width).toBeGreaterThan(330)
  expect(width).toBeLessThan(390)
  await reading.getByRole('button', { name: 'Close' }).click()
  await expect(
    page.getByRole('region', { name: 'Import from photos' }),
  ).toContainText('Transcribing 2 photos')
  // the dot shows away from the Library, which has its own card
  const tab = page
    .getByRole('navigation', { name: 'Main' })
    .getByRole('link', { name: /Library/ })
  await expect(tab).not.toContainText('transcribing photos')
  await page.getByRole('link', { name: 'Exercises', exact: true }).click()
  await expect(tab).toContainText('transcribing photos')
})

test.describe('tablet with touch', () => {
  test.use({ hasTouch: true, viewport: { width: 834, height: 1194 } })

  test('the dialog offers Choose files and Take photos, without the paste shortcut or a timing guess', async ({
    page,
  }) => {
    await useFakeReader(page, { checks: CHECKS })
    await page.goto('/')
    await newPieceBy(page, 'import')
    const entry = page.getByRole('dialog', { name: 'Import score' })
    await expect(entry.getByRole('list', { name: 'What you can import' }).getByRole('listitem')).toHaveText([/^MusicXML/, /^Photos/, /^PDF/])
    for (const name of ['Choose files', 'Take photos'])
      await expect(entry.getByRole('button', { name })).toBeVisible()
    await expect(entry.getByText('paste a screenshot')).toHaveCount(0)
    // 738 wide: 48px from the screen edges (once it has popped in)
    await expect.poll(async () => (await entry.boundingBox())?.width).toBe(738)

    await page.getByTestId('photo-input').setInputFiles(await photos(page, 2))
    const arrange = page.getByRole('dialog', { name: '2 photos' })
    // what shows of the help line (innerText leaves out the hidden paste hint)
    await expect(arrange.locator('#arrange-help')).toHaveJSProperty(
      'innerText',
      'In reading order. Drag to reorder or add more.',
    )
    await expect(arrange.getByText('Photos are read on our servers, then deleted')).toBeVisible()
  })
})

test('developer tools offer the sample scores, which go on to Arrange like chosen photos', async ({
  page,
}) => {
  const scores = readdirSync('apps/web/dev-scores', { withFileTypes: true }).filter((f) => f.isDirectory())
  test.skip(!scores.length, 'no sample scores on this machine (dev-scores/README.md)')
  await useFakeReader(page, {})
  await page.setViewportSize({ width: 1180, height: 820 })
  await page.goto('/')
  await newPieceBy(page, 'import')

  const samples = page
    .getByRole('dialog', { name: 'Import score' })
    .getByRole('region', { name: 'Sample scores' })
  await expect(samples.getByRole('button')).toHaveCount(scores.length)
  const first = samples.getByRole('button').first()
  const photos = Number(/· (\d+) photo/.exec(await first.innerText())![1])
  await first.click()

  const arrange = page.getByRole('dialog', { name: /^\d+ photos?$/ })
  await expect(
    arrange.getByRole('list', { name: 'Photos' }).getByRole('listitem'),
  ).toHaveCount(photos + 1) // and Add photos
})

test('photos wait in Import while the learner looks something up elsewhere', async ({ page }) => {
  await useFakeReader(page, {})
  await page.setViewportSize({ width: 1180, height: 820 })
  await page.goto('/exercises')
  await page.getByRole('link', { name: 'Library' }).first().click()
  await expect(page.getByRole('heading', { name: 'Start building your library' })).toBeVisible()
  await paste(page)
  const one = page.getByRole('dialog', { name: '1 photo' })
  await expect(one).toContainText('3 lines found')

  // the press that comes back to the window lands outside the dialog
  await page.mouse.click(5, 400)
  await page.waitForTimeout(400)
  await expect(one).toBeVisible()
  // Back closes Import first, then goes to the page before
  await page.goBack()
  await expect(one).toBeHidden()
  await expect(page.getByRole('heading', { name: 'Start building your library' })).toBeVisible()
  await page.goBack()
  await expect(page).toHaveURL(/exercises/)
  await page.goForward()
  await newPieceBy(page, 'import')
  await expect(one).toContainText('Pasted screenshot')
  // a second one joins it, and both are there after a reload
  await paste(page)
  const two = page.getByRole('dialog', { name: '2 photos' })
  await expect(two).toContainText('Pasted screenshot 2')
})

test('photos not transcribed yet are still in Import after a reload, until Cancel', async ({ page, browserName }) => {
  test.skip(browserName === 'webkit', 'WebKit stores no pictures in the temporary profile tests run in')
  await useFakeReader(page, {})
  await page.setViewportSize({ width: 1180, height: 820 })
  await page.goto('/')
  await expect(page.getByRole('heading', { name: 'Start building your library' })).toBeVisible()
  await paste(page)
  await expect(page.getByRole('dialog', { name: '1 photo' })).toBeVisible()
  await paste(page)
  const two = page.getByRole('dialog', { name: '2 photos' })
  await expect(two).toContainText('Pasted screenshot 2')
  await page.waitForTimeout(300)
  await page.reload()
  await expect(two).toContainText('Pasted screenshot 2')
  // with the picture itself
  await expect
    .poll(() => two.locator('img').first().evaluate((el: HTMLImageElement) => el.naturalWidth))
    .toBe(200)

  // closed, it stays closed, and Import shows them again
  await two.getByRole('button', { name: 'Close' }).click()
  await expect(two).toBeHidden()
  await page.waitForTimeout(300)
  await page.reload()
  await expect(page.getByRole('heading', { name: 'Start building your library' })).toBeVisible()
  await expect(two).toBeHidden()
  await newPieceBy(page, 'import')
  // Cancel lets them go
  await two.getByRole('button', { name: 'Cancel' }).click()
  await page.waitForTimeout(300)
  await page.reload()
  await newPieceBy(page, 'import')
  await expect(page.getByRole('dialog', { name: 'Import score' })).toBeVisible()
})

test('says how many photos go in one import, before and after choosing too many', async ({ page }) => {
  await useFakeReader(page, {})
  await page.goto('/')
  await newPieceBy(page, 'import')
  await expect(page.getByRole('dialog', { name: 'Import score' })).toContainText('up to 10 photos or pages at a time')
  await expect(page.getByRole('dialog', { name: 'Import score' })).toContainText('Check the score against your original after importing.')
  await page.setViewportSize({ width: 390, height: 844 })
  await expect(page.getByRole('dialog', { name: 'Import score' })).toContainText('up to 10 photos or pages at a time')
  await page.setViewportSize({ width: 1280, height: 800 })
  const [photo] = await photos(page, 1)
  await page.getByTestId('photo-input').setInputFiles(Array.from({ length: 11 }, () => photo!))
  const arrange = page.getByRole('dialog', { name: '11 photos' })
  await expect(arrange).toContainText('Maestro reads up to 10 at a time. Leave out 1 or more.')
  await expect(arrange.getByRole('button', { name: /^Transcribe 11 photos/ })).toBeDisabled()
  await arrange.getByRole('button', { name: 'Remove Photo 11', exact: true }).click()
  await expect(page.getByRole('button', { name: /^Transcribe 10 photos/ })).toBeEnabled()
})

test('a photo the browser can’t open is named, and the others go on without it', async ({ page }) => {
  await useFakeReader(page, {})
  await page.goto('/')
  await newPieceBy(page, 'import')
  const heic = {
    name: 'IMG_1.HEIC',
    // as browsers on Windows and Linux give it
    mimeType: '',
    buffer: Buffer.from('\0\0\0\u0018ftypheic\0\0\0\0'),
  }
  await page.getByTestId('photo-input').setInputFiles([...(await photos(page, 2)), heic])
  const cant = page.getByRole('dialog', { name: 'Can’t open this photo' })
  await expect(cant).toContainText(
    'This browser can’t open IMG_1.HEIC. Save it as JPEG, then choose it again.',
  )
  await cant.getByRole('button', { name: 'Go on without it' }).click()
  await expect(page.getByRole('dialog', { name: '2 photos' })).toBeVisible()
})
