import { readFile } from 'node:fs/promises'
import {
  newDrillResult,
  seededRandom,
  startRound,
} from '../packages/core/src'
import { openFromLibrary, PIECES, player, storedPieces, tile } from './pieces'
import { expect, test, type Page } from './test'

// Settings › App › Back up and Restore: everything the learner has in one
// file, checked before it changes anything.
test.describe.configure({ timeout: 120_000 })
test.use(storedPieces)

const { brahms, short } = PIECES
const dialog = (page: Page, name = 'Restore this backup?') =>
  page.getByRole('dialog', { name })
const settings = async (page: Page) => {
  await page.goto('/settings')
  await expect(page.getByRole('heading', { name: 'Settings', level: 1 })).toBeVisible()
}

/** Saves a backup and gives its bytes. */
async function backUp(page: Page) {
  await settings(page)
  const [download] = await Promise.all([
    page.waitForEvent('download'),
    page.getByRole('button', { name: 'Save backup…' }).click(),
  ])
  // WebKit's download names show spaces as underscores
  expect(download.suggestedFilename().replaceAll('_', ' ')).toMatch(
    /^Musical Sight backup \d{4}-\d\d-\d\d\.zip$/,
  )
  await expect(page.getByText(/^Saved Musical Sight backup .* · \d+ scores?$/)).toBeVisible()
  return readFile(await download.path())
}

const chooseBackup = (page: Page, buffer: Buffer, name = 'backup.zip') =>
  page
    .getByTestId('backup-input')
    .setInputFiles({ name, mimeType: 'application/zip', buffer })

const put = (page: Page, store: string, record: object) =>
  page.evaluate(
    async ([store, record]) => {
      const db = await new Promise<IDBDatabase>((done, fail) => {
        const open = indexedDB.open('musical-sight')
        open.onsuccess = () => done(open.result)
        open.onerror = () => fail(open.error)
      })
      const tx = db.transaction(store, 'readwrite')
      tx.objectStore(store).put(record)
      await new Promise((done) => (tx.oncomplete = done))
      db.close()
    },
    [store, record] as const,
  )

/** Corrects a piece, puts it in a collection, plays a drill and leaves the
 * piece at measure 5. */
async function fill(page: Page) {
  await page.goto('/?stage=all')
  await page.getByRole('button', { name: `More for ${short.title}` }).first().click()
  await page.getByRole('menuitem', { name: 'Details…' }).click()
  const details = page.getByRole('dialog', { name: 'Details' })
  await details.getByRole('textbox', { name: 'Title', exact: true }).fill('Short waltz')
  await details.getByRole('textbox', { name: 'Key', exact: true }).fill('G major')
  await details.getByRole('button', { name: 'Save' }).click()
  await expect(details).toBeHidden()

  await page.goto('/collections')
  await page.getByRole('button', { name: 'New collection' }).first().click()
  const collection = page.getByRole('dialog', { name: 'New collection' })
  await collection.getByRole('textbox', { name: 'Name' }).fill('Recital')
  await collection.getByRole('button', { name: 'Create' }).click()
  await expect(collection).toBeHidden()
  const id = await page.evaluate(async (title) => {
    const db = await new Promise<IDBDatabase>((done) => {
      const open = indexedDB.open('musical-sight')
      open.onsuccess = () => done(open.result)
    })
    const all = <T>(store: string) =>
      new Promise<T[]>((done) => {
        const read = db.transaction(store).objectStore(store).getAll()
        read.onsuccess = () => done(read.result)
      })
    const piece = (await all<{ id: string; title: string; createdAt: string }>('pieces')).find((p) => p.title === title)!
    const [set] = await all<{ pieceIds: string[] }>('collections')
    const tx = db.transaction('collections', 'readwrite')
    tx.objectStore('collections').put({ ...set!, pieceIds: [piece.id], addedAt: { [piece.id]: piece.createdAt } })
    await new Promise((done) => (tx.oncomplete = done))
    db.close()
    return piece.id
  }, 'Short waltz')

  const round = startRound('notes-bass', { random: seededRandom(5), length: 4 })
  for (const right of [true, true, true, false])
    round.answer(right ? round.ahead(1)[0]!.item[0]! : null, 900)
  await put(page, 'drillResults', newDrillResult(round, new Date(Date.now() - 60_000)))
  const at = new Date().toISOString()
  await put(page, 'practice', {
    id: crypto.randomUUID(),
    pieceId: id,
    practisedAt: at,
    positionMs: 4000,
    bar: '5',
    lastBar: '8',
    progress: 0.5,
    loop: null,
    playedMs: { [at.slice(0, 10)]: 600_000 },
    playedIn: {},
    createdAt: at,
    updatedAt: at,
    deleted: false,
    schemaVersion: 1,
  })
}

/** What the learner sees of all that. */
async function seen(page: Page) {
  await page.goto('/?stage=all')
  const list = page.getByRole('list', { name: 'Scores' })
  await expect(list).toContainText(brahms.title)
  await tile(page, 'Short waltz').getByRole('button', { name: /^Short waltz/ }).click()
  await expect(player(page)).toContainText('G major', { timeout: 30_000 })
  const titles = (await list.getByRole('listitem').allInnerTexts())
    .map((t) => t.replace(/\s+/g, ' ').trim())
    .sort()
  await page.goto('/collections')
  await page.getByRole('link', { name: /Recital/ }).first().click()
  await expect(page.getByRole('heading', { name: 'Recital', level: 1 })).toBeVisible()
  await expect(page.getByText('Short waltz').first()).toBeVisible()
  await page.goto('/progress')
  const accuracy = page.getByRole('region', { name: 'Drill accuracy' })
  await expect(accuracy.getByText('75%', { exact: true })).toBeVisible()
  const progress = (await page.getByRole('main').innerText()).replace(/\s+/g, ' ')
  await page.goto('/')
  await openFromLibrary(page, 'Short waltz')
  await expect(page.getByTestId('bar-readout')).toContainText('Measure 5 of 8', { timeout: 60_000 })
  // the corrected key: a sharp on each staff
  await expect(
    page.locator('.score-page g.system').first().locator('g.keySig g.keyAccid'),
  ).toHaveCount(2)
  return { titles, progress }
}

test('a backup brings the library, edits, collection, progress and place to an empty device', async ({
  page,
  browser,
  baseURL,
}) => {
  await fill(page)
  const before = await seen(page)
  const backup = await backUp(page)

  const context = await browser.newContext({
    baseURL,
    storageState: { cookies: [], origins: [] },
    viewport: page.viewportSize(),
  })
  const other = await context.newPage()
  await settings(other)
  await chooseBackup(other, backup)
  await expect(dialog(other)).toContainText(
    /Backup from \d{1,2} \w+ \d{4} · 3 scores · 1 collection/,
  )
  // nothing changes before Restore
  await expect(other.getByTestId('stored')).toContainText(/^(None|0)/)
  await dialog(other).getByRole('button', { name: 'Restore' }).click()
  const done = dialog(other, 'Restore finished')
  await expect(done).toContainText('3 scores added')
  await done.getByRole('button', { name: 'Done' }).click()
  await expect(other.getByTestId('stored')).toContainText('3 scores')
  expect(await seen(other)).toEqual(before)

  // once is enough
  await settings(other)
  await chooseBackup(other, backup)
  await dialog(other).getByRole('button', { name: 'Restore' }).click()
  await expect(done).toContainText('Everything in this backup is already here.')
  await context.close()
})

test('saves a backup from Delete local data, deletes, and brings everything back', async ({ page }) => {
  await fill(page)
  const before = await seen(page)
  await settings(page)
  await page.getByRole('button', { name: 'Delete…' }).click()
  const asks = dialog(page, 'Delete local data?')
  const [download] = await Promise.all([
    page.waitForEvent('download'),
    asks.getByRole('button', { name: 'Save backup…' }).click(),
  ])
  await expect(asks).toContainText(/Saved Musical Sight backup .* · 3 scores/)
  const backup = await readFile(await download.path())
  await asks.getByRole('button', { name: 'Delete local data' }).click()
  await expect(page.getByRole('heading', { name: 'Start building your library' })).toBeVisible({ timeout: 20_000 })

  await settings(page)
  await chooseBackup(page, backup)
  await dialog(page).getByRole('button', { name: 'Restore' }).click()
  await expect(dialog(page, 'Restore finished')).toContainText('3 scores added')
  expect(await seen(page)).toEqual(before)
})

test('a file that is no whole backup says why and changes nothing', async ({ page }) => {
  const backup = await backUp(page)
  const refused = dialog(page, 'Can’t restore this file')
  for (const [file, why] of [
    [Buffer.from('<score-partwise/>'), 'isn’t a Musical Sight backup'],
    [await readFile(brahms.file), 'isn’t a Musical Sight backup'],
    [backup.subarray(0, backup.length / 2), 'This backup is damaged'],
  ] as const) {
    await chooseBackup(page, file as Buffer)
    await expect(refused).toContainText(why)
    await expect(refused.getByRole('button', { name: 'Restore' })).toBeHidden()
    await refused.getByRole('button', { name: 'Close' }).last().click()
    await expect(refused).toBeHidden()
  }
  await expect(page.getByTestId('stored')).toContainText('3 scores')
})

test('settings of one’s own are replaced only when ticked, and search finds both rows', async ({
  page,
}) => {
  await settings(page)
  await page.getByRole('radio', { name: 'Dark' }).click()
  const backup = await backUp(page)
  await page.getByRole('radio', { name: 'Light' }).click()
  await chooseBackup(page, backup)
  const tick = dialog(page).getByRole('checkbox', { name: 'Also replace my settings' })
  await expect(tick).not.toBeChecked()
  await dialog(page).getByRole('button', { name: 'Restore' }).click()
  await dialog(page, 'Restore finished').getByRole('button', { name: 'Done' }).click()
  await expect(page.getByRole('radio', { name: 'Light' })).toBeChecked()

  await chooseBackup(page, backup)
  await tick.click()
  await dialog(page).getByRole('button', { name: 'Restore' }).click()
  await expect(dialog(page, 'Restore finished')).toContainText('Your settings are back')
  await dialog(page, 'Restore finished').getByRole('button', { name: 'Done' }).click()
  await expect(page.getByRole('radio', { name: 'Dark' })).toBeChecked()

  await page.getByRole('searchbox', { name: 'Search settings' }).fill('backup')
  await expect(page.getByRole('button', { name: 'Save backup…' })).toBeVisible()
  await expect(page.getByRole('button', { name: 'Choose a file…' })).toBeVisible()
  await expect(page.getByRole('button', { name: 'Reset…' })).toBeHidden()
})

test('where the browser can ask, the backup goes to the chosen place; cancelling makes none', async ({ page }) => {
  await page.addInitScript(() => {
    const w = window as unknown as Record<string, unknown>
    w.written = []
    w.showSaveFilePicker = async (o: { suggestedName: string }) => {
      w.offered = o.suggestedName
      if (w.cancel) throw new DOMException('closed', 'AbortError')
      const parts: Blob[] = []
      return {
        name: 'Before the holidays.zip',
        createWritable: async () => ({
          write: async (part: BlobPart) => void parts.push(new Blob([part])),
          close: async () => void (w.written as Blob[]).push(new Blob(parts)),
          abort: async () => {},
        }),
      }
    }
  })
  const written = () =>
    page.evaluate(async () => {
      const [file, more] = (window as unknown as { written: Blob[] }).written
      return file && { more: !!more, start: (await file.text()).slice(0, 2) }
    })
  await settings(page)
  const save = page.getByRole('button', { name: 'Save backup…' })
  await page.evaluate(() => Object.assign(window, { cancel: true }))
  await save.click()
  await expect(save).toBeEnabled()
  expect(await written()).toBeUndefined()
  await expect(page.getByText(/^Saved /)).toBeHidden()

  await page.evaluate(() => Object.assign(window, { cancel: false }))
  await save.click()
  await expect(page.getByText(/^Saved Before the holidays\.zip · 3 scores$/)).toBeVisible()
  expect(await written()).toEqual({ more: false, start: 'PK' })
  expect(await page.evaluate(() => (window as unknown as { offered: string }).offered)).toMatch(
    /^Musical Sight backup \d{4}-\d\d-\d\d\.zip$/,
  )
})
