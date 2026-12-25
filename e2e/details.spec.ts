import { readFile } from 'node:fs/promises'
import { expect, test, type Page } from './test'
import { openFromLibrary, PIECES, player, storedPieces, tile } from './pieces'

// Details…: a piece's title, composer, arranger, key, time and tempo
// corrected after import. A corrected key keeps the notes on their lines,
// so an F in C major is F sharp once the key is G major.

const note = (step: string, octave: number, staff: number) =>
  `<note><pitch><step>${step}</step><octave>${octave}</octave></pitch><duration>1</duration><voice>${staff * 4 - 3}</voice><type>quarter</type><staff>${staff}</staff></note>`
const rest = (staff: number) =>
  `<note><rest/><duration>1</duration><voice>${staff * 4 - 3}</voice><type>quarter</type><staff>${staff}</staff></note>`
/** Four measures of 4/4 in C major with an F in each hand; `beats` of each
 * hold notes and the rest is a rest. */
function study(beats: number) {
  const hand = (staff: number, octave: number) =>
    ['F', 'G', 'A', 'F'].map((s, i) => (i < beats ? note(s, octave, staff) : rest(staff))).join('')
  const head =
    '<attributes><divisions>1</divisions><key><fifths>0</fifths></key><time><beats>4</beats><beat-type>4</beat-type></time><staves>2</staves><clef number="1"><sign>G</sign><line>2</line></clef><clef number="2"><sign>F</sign><line>4</line></clef></attributes>' +
    '<direction placement="above"><direction-type><words>Andante</words></direction-type><direction-type><metronome><beat-unit>quarter</beat-unit><per-minute>90</per-minute></metronome></direction-type><sound tempo="90"/></direction>'
  const measures = [1, 2, 3, 4].map(
    (n) =>
      `<measure number="${n}">${n === 1 ? head : ''}${hand(1, 4)}<backup><duration>4</duration></backup>${hand(2, 3)}</measure>`,
  )
  return `<?xml version="1.0"?><score-partwise version="4.0"><work><work-title>Study</work-title></work><identification><creator type="composer">Someone</creator><creator type="arranger">Old Hand</creator></identification><part-list><score-part id="P1"><part-name>Piano</part-name></score-part></part-list><part id="P1">${measures.join('')}</part></score-partwise>`
}

const showAll = (page: Page) =>
  page.getByRole('group', { name: 'Stage' }).getByRole('button', { name: /^All/ }).click()

async function importStudy(page: Page, beats = 3) {
  await page.goto('/')
  await page.getByTestId('import-input').setInputFiles({
    name: 'study.musicxml',
    mimeType: 'application/xml',
    buffer: Buffer.from(study(beats)),
  })
  await page.getByRole('button', { name: 'Add to library' }).click()
  await expect(page.getByRole('status')).toContainText('added to your library', { timeout: 30_000 })
  // on its card, with what its score says once that is read
  await showAll(page)
  await expect(page.getByText('A minor').first()).toBeVisible({ timeout: 30_000 })
}

async function openDetails(page: Page, title: string) {
  await page.getByRole('button', { name: `More for ${title}` }).first().click()
  await page.getByRole('menuitem', { name: 'Details…' }).click()
  const dialog = page.getByRole('dialog', { name: 'Details' })
  return { dialog, field: (name: string) => dialog.getByRole('textbox', { name, exact: true }) }
}
/** the sharps of the first line's key signatures, one on each staff */
const keySharps = (page: Page) => page.locator('.score-page g.system').first().locator('g.keySig g.keyAccid')
/** The piece's MusicXML as it is exported. */
async function exported(page: Page, title: string) {
  await page.getByRole('button', { name: `More for ${title}` }).first().click()
  await page.getByRole('menuitem', { name: 'Export…' }).click()
  const dialog = page.getByRole('dialog', { name: `Export ${title}` })
  await dialog.getByRole('checkbox', { name: 'PDF', exact: true }).click()
  await dialog.getByRole('checkbox', { name: 'MusicXML', exact: true }).click()
  const [download] = await Promise.all([
    page.waitForEvent('download', { timeout: 60_000 }),
    dialog.getByRole('button', { name: 'Download' }).click(),
  ])
  return readFile(await download.path(), 'utf8')
}

test.beforeEach(({ page }) => page.setViewportSize({ width: 1180, height: 820 }))

/** Picks a piece in the list: the player bar says what its score states. */
const pick = (page: Page, title: string) =>
  tile(page, title).getByRole('button', { name: new RegExp(`^${title}`) }).click()

test('all six details change the player bar, the sheet, a reload and an export', async ({ page }) => {
  await importStudy(page)
  const { dialog, field } = await openDetails(page, 'Study')
  await expect(field('Title')).toBeFocused()
  const was = { Title: 'Study', Composer: 'Someone', Arranger: 'Old Hand', Key: 'C major or A minor', Time: '4/4', Tempo: '90 bpm' }
  for (const [name, value] of Object.entries(was)) await expect(field(name)).toHaveValue(value)
  const now = { Title: 'Little study', Composer: 'Clara Schumann', Arranger: 'Ann Lee', Key: 'e minor', Time: '3/4', Tempo: '72' }
  for (const [name, value] of Object.entries(now)) await field(name).fill(value)
  await dialog.getByRole('button', { name: 'Save' }).click()
  await expect(dialog).toBeHidden()

  const onCard = async () => {
    await expect(page.getByText('Little study').filter({ visible: true }).first()).toBeVisible()
    await pick(page, 'Little study')
    await expect(player(page)).toContainText('Clara Schumann')
    await expect(player(page)).toContainText('E minor · 3/4 · 72 bpm · arr. Ann Lee')
  }
  await onCard()
  await page.reload()
  await showAll(page)
  await onCard()

  const xml = (await exported(page, 'Little study')).replace(/>\s+</g, '><')
  expect(xml).toContain('<work-title>Little study</work-title>')
  expect(xml).toContain('<creator type="composer">Clara Schumann</creator>')
  expect(xml).toContain('<creator type="arranger">Ann Lee</creator>')
  expect(xml).not.toContain('Old Hand')
  expect(xml).toContain('<fifths>1</fifths><mode>minor</mode>')
  expect(xml).toContain('<beats>3</beats>')
  expect(xml).toContain('<words>Andante</words>')
  expect(xml).toContain('<per-minute>72</per-minute>')
  expect(xml).not.toContain('tempo="90"')
  // every F is sharp, by the key: no accidental is printed
  expect(xml.match(/<step>F<\/step>/g)).toHaveLength(8)
  expect(xml.match(/<step>F<\/step><alter>1<\/alter>/g)).toHaveLength(8)
  expect(xml).not.toContain('<accidental>')

  await openFromLibrary(page, 'Little study')
  await expect(keySharps(page)).toHaveCount(2, { timeout: 60_000 })
  await expect(page.locator('.score-page g.note g.accid use')).toHaveCount(0)

  // emptied, the arranger is gone for good, though the file names one
  await page.goto('/')
  await showAll(page)
  const again = await openDetails(page, 'Little study')
  await expect(again.field('Arranger')).toHaveValue('Ann Lee')
  await again.field('Arranger').fill('')
  await again.dialog.getByRole('button', { name: 'Save' }).click()
  await expect(again.dialog).toBeHidden()
  await expect(page.getByText('Clara Schumann').filter({ visible: true }).first()).toBeVisible()
  await expect(page.getByText(/arr\./)).toHaveCount(0)
})

test('a value that can’t be read is marked, and nothing is saved until it is right', async ({ page }) => {
  await importStudy(page)
  const { dialog, field } = await openDetails(page, 'Study')
  await field('Title').fill('Changed')
  await field('Key').fill('H major')
  await field('Tempo').fill('fast')
  await page.keyboard.press('Enter')
  await expect(field('Key')).toBeFocused()
  await expect(field('Key')).toHaveAccessibleDescription('Type a key, like G major or E minor')
  await expect(field('Tempo')).toHaveAttribute('aria-invalid', 'true')
  await expect(field('Time')).not.toHaveAttribute('aria-invalid')
  await field('Key').fill('G major')
  await expect(field('Key')).not.toHaveAttribute('aria-invalid')
  await dialog.getByRole('button', { name: 'Cancel' }).click()
  await expect(dialog).toBeHidden()
  await expect(page.getByText('Changed')).toHaveCount(0)
  await expect(page.getByText('A minor').filter({ visible: true }).first()).toBeVisible()
})

test('a time that leaves measures not adding up says how many, and opens the editor', async ({ page }) => {
  await importStudy(page, 4)
  const { dialog, field } = await openDetails(page, 'Study')
  await field('Time').fill('3/4')
  await dialog.getByRole('button', { name: 'Save' }).click()
  await expect(dialog.getByRole('alert')).toHaveText(
    '4 measures no longer add up to 3/4. You can fix them in the editor.',
  )
  await expect(dialog.getByRole('contentinfo').getByRole('button')).toHaveText(['Cancel', 'Save and open editor', 'Save'])
  // another time is checked afresh
  await field('Time').fill('5/4')
  await expect(dialog.getByRole('alert')).toHaveCount(0)
  await field('Time').fill('3/4')
  await dialog.getByRole('button', { name: 'Save' }).click()
  await dialog.getByRole('button', { name: 'Save and open editor' }).click()
  await expect(page).toHaveURL(/\/edit\//)
  await expect(page.getByTestId('caret')).toBeVisible({ timeout: 60_000 })
  await expect(page.getByTestId('save-line')).toHaveText(/no changes yet/)
})

test('in the editor a corrected key is one edit, undone and saved like the others', async ({ page }) => {
  await importStudy(page)
  await page.getByRole('button', { name: 'More for Study' }).first().click()
  await page.getByRole('menuitem', { name: 'Edit' }).click()
  await expect(page.getByTestId('caret')).toBeVisible({ timeout: 60_000 })
  const correct = async (key: string) => {
    await page.getByTestId('title-menu').click()
    await page.getByRole('menuitem', { name: 'Details…' }).click()
    const dialog = page.getByRole('dialog', { name: 'Details' })
    await dialog.getByRole('textbox', { name: 'Key' }).fill(key)
    await dialog.getByRole('button', { name: 'Save' }).click()
    await expect(dialog).toBeHidden()
  }
  await correct('G major')
  await expect(keySharps(page)).toHaveCount(2)
  await expect(page.getByTestId('save-line')).toHaveText(/unsaved changes/)
  await page.keyboard.press('Control+z')
  await expect(keySharps(page)).toHaveCount(0)
  await correct('D major')
  await expect(keySharps(page)).toHaveCount(4)
  // the draft is kept: the Library won't correct the score under it
  await expect
    .poll(() =>
      page.evaluate(
        () =>
          new Promise((done) => {
            const open = indexedDB.open('musical-sight')
            open.onsuccess = () => {
              const all = open.result.transaction('drafts').objectStore('drafts').count()
              all.onsuccess = () => {
                open.result.close()
                done(all.result)
              }
            }
          }),
      ),
    )
    .toBe(1)
  await page.goto('/')
  await showAll(page)
  const { dialog, field } = await openDetails(page, 'Study')
  await expect(field('Key')).toHaveValue('C major or A minor')
  await field('Key').fill('F major')
  await dialog.getByRole('button', { name: 'Save' }).click()
  await expect(dialog.getByRole('alert')).toContainText('This piece has changes in the editor that aren’t saved.')
  await dialog.getByRole('button', { name: 'Open editor' }).click()
  await page.getByRole('dialog', { name: 'Restore unsaved changes?' }).getByRole('button', { name: 'Restore' }).click()
  await expect(keySharps(page)).toHaveCount(4)
  await page.getByTestId('save').click()
  await expect(page).toHaveURL(/\/(\?stage=all)?$/)
  await showAll(page)
  await pick(page, 'Study')
  await expect(player(page)).toContainText('D major')
})

test.describe('on a phone', () => {
  test.use(storedPieces)

  test('the piece’s sheet opens Details, which fits the screen', async ({ page }) => {
    await page.setViewportSize({ width: 390, height: 844 })
    await page.goto('/')
    const { title } = PIECES.brahms
    await page.getByRole('button', { name: `More for ${title}` }).click()
    await page.getByRole('dialog', { name: title }).getByRole('button', { name: 'Details…' }).click()
    const dialog = page.getByRole('dialog', { name: 'Details' })
    await expect(dialog.getByRole('textbox', { name: 'Key' })).toHaveValue('F major or D minor')
    await dialog.getByRole('textbox', { name: 'Key' }).fill('D minor')
    await dialog.getByRole('button', { name: 'Save' }).click()
    await expect(dialog).toBeHidden()
    await page.setViewportSize({ width: 1180, height: 844 })
    await pick(page, title)
    await expect(player(page)).toContainText('· D minor · 3/4')
  })
})

test('practice: the title opens what is known of the piece, corrected there and heard at once', async ({ page }) => {
  await importStudy(page)
  await openFromLibrary(page, 'Study')
  await expect(page.locator('.score-page svg').first()).toBeVisible({ timeout: 60_000 })
  await page.getByRole('button', { name: 'Next measure' }).click({ timeout: 60_000 })
  const measure = page.getByTestId('bar-readout')
  await expect(measure).toContainText('Measure 2 of')
  const title = page.getByRole('heading', { level: 1 }).getByRole('button')
  await title.click()
  const about = page.getByRole('dialog', { name: 'About this piece' })
  const fact = (name: string) => about.getByText(name, { exact: true }).locator('..')
  await expect(fact('Arranger')).toContainText('Old Hand')
  await about.getByRole('button', { name: 'Edit details' }).click()
  const details = page.getByRole('dialog', { name: 'Details' })
  await details.getByRole('textbox', { name: 'Title' }).fill('Salt & Pepper')
  await details.getByRole('textbox', { name: 'Key' }).fill('G major')
  await details.getByRole('button', { name: 'Save' }).click()
  await expect(details).toBeHidden()
  await expect(title).toHaveText('Salt & Pepper')
  await expect(keySharps(page)).toHaveCount(2, { timeout: 30_000 })
  await expect(measure).toContainText('Measure 2 of')
  await title.click()
  await expect(fact('Key')).toContainText('G major')
})
