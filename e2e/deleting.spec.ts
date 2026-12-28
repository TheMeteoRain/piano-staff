import { expect, later, test, type Page } from './test'
import { openFromLibrary, openPiece, PIECES, storedPieces } from './pieces'

// Deleting (FEATURES.md): pieces and collections with Undo, everything on
// the device at once, and the addresses that then lead nowhere. The stored
// pieces all start in Learning.
test.use(storedPieces)

const { brahms, short, long } = PIECES
const stage = (page: Page, name: RegExp) =>
  page.getByRole('group', { name: 'Stage' }).getByRole('button', { name })
const card = (page: Page, title: string) =>
  page
    .getByRole('list', { name: 'Scores' })
    .filter({ visible: true })
    .getByRole('button', { name: new RegExp(`^${title}`) })
const toast = (page: Page) => page.getByTestId('stage-toast').last()
const undo = (page: Page) =>
  toast(page).getByRole('button', { name: 'Undo' }).click()
const bar = (page: Page) => page.getByRole('toolbar', { name: 'Chosen scores' })
async function choose(page: Page, menu: string, item: string) {
  await page
    .getByRole('button', { name: `More for ${menu}` })
    .first()
    .click()
  await page.getByRole('menuitem', { name: item, exact: true }).click()
}

interface Stored {
  pieces: { id: string; title: string; deleted: boolean; scoreHash: string }[]
  collections: { name: string; pieceIds: string[]; starredAt: string | null }[]
  files: string[]
  drafts: string[]
  practice: unknown[]
}
/** What the device keeps, read beside the app. */
const stored = (page: Page) =>
  page.evaluate(async () => {
    const done = <T>(r: IDBRequest<T>) =>
      new Promise<T>((resolve, reject) => {
        r.onsuccess = () => resolve(r.result)
        r.onerror = () => reject(r.error)
      })
    const db = await done(indexedDB.open('musical-sight'))
    try {
      const tx = db.transaction([
        'pieces',
        'collections',
        'files',
        'drafts',
        'practice',
      ])
      const [pieces, collections, files, drafts, practice] = await Promise.all([
        done(tx.objectStore('pieces').getAll()),
        done(tx.objectStore('collections').getAll()),
        done(tx.objectStore('files').getAllKeys()),
        done(tx.objectStore('drafts').getAllKeys()),
        done(tx.objectStore('practice').getAll()),
      ])
      return { pieces, collections, files, drafts, practice } as Stored
    } finally {
      db.close()
    }
  })

/** A collection of every stored piece, made in the Library. */
async function collectAll(page: Page, name: string) {
  await page.getByRole('button', { name: 'Select', exact: true }).click()
  await page.getByRole('button', { name: 'Select all 3' }).click()
  await bar(page).getByRole('button', { name: 'Add to collection' }).click()
  await page.getByRole('menuitem', { name: 'New collection…' }).click()
  const dialog = page.getByRole('dialog', { name: 'New collection' })
  await dialog.getByRole('textbox', { name: 'Name' }).fill(name)
  await dialog.getByRole('button', { name: 'Create' }).click()
  await expect(dialog).toBeHidden()
  await page.keyboard.press('Escape')
}

test.beforeEach(async ({ page }) => {
  await page.setViewportSize({ width: 1180, height: 820 })
})

test('Undo brings a deleted piece back in its stage and its place in a collection', async ({
  page,
}) => {
  await page.clock.install()
  await page.goto('/')
  await collectAll(page, 'Recital in May')
  await card(page, brahms.title).dragTo(stage(page, /^Done/))
  await stage(page, /^Done 1$/).click()
  const before = await stored(page)
  expect(before.collections[0]!.pieceIds).toHaveLength(3)

  await choose(page, brahms.title, 'Delete')
  await expect(toast(page)).toHaveText(`${brahms.title} was deleted Undo`)
  await expect(card(page, brahms.title)).toHaveCount(0)
  await undo(page)
  await expect(toast(page)).toBeHidden()
  await expect(card(page, brahms.title)).toBeVisible()
  await expect(stage(page, /^Done 1$/)).toBeVisible()

  // longer than the clean-up after an Undo not taken
  await later(page, 1_500)
  const after = await stored(page)
  expect(after.collections).toEqual(before.collections)
  expect(after.files.sort()).toEqual(before.files.sort())
  await page.reload()
  await openFromLibrary(page, brahms.title)
  await expect(page.locator('.score-page svg').first()).toBeVisible({
    timeout: 60_000,
  })
})

test('once Undo is gone the piece’s file goes and its record stays; another tab opened meanwhile takes nothing', async ({
  page,
  context,
}) => {
  await page.goto('/')
  await choose(page, short.title, 'Delete')
  // held under the pointer, the toast stays
  await toast(page).hover()
  const other = await context.newPage()
  await other.goto('/')
  await expect(card(other, long.title)).toBeVisible()
  await expect(card(other, short.title)).toHaveCount(0)
  await other.waitForTimeout(500)
  expect((await stored(other)).files).toHaveLength(3)
  await other.close()
  await page.bringToFront()
  await undo(page)
  await expect(card(page, short.title)).toBeVisible()

  await choose(page, short.title, 'Delete')
  await expect(toast(page)).toContainText('was deleted')
  await page.mouse.move(5, 5)
  await expect(toast(page)).toBeHidden({ timeout: 8000 })
  await expect.poll(async () => (await stored(page)).files.length).toBe(2)
  const { pieces, files } = await stored(page)
  const gone = pieces.find((p) => p.title === short.title)!
  expect(gone.deleted).toBe(true)
  expect(files).not.toContain(gone.scoreHash)
})

test('several pieces are deleted at once, with one Undo for all', async ({
  page,
}) => {
  await page.goto('/')
  await page.getByRole('button', { name: 'Select', exact: true }).click()
  const button = bar(page).getByRole('button', { name: 'Delete' })
  await expect(button).toBeDisabled()
  for (const { title } of [short, long])
    await page.getByRole('checkbox', { name: new RegExp(`^${title}`) }).click()
  await button.click()
  await expect(toast(page)).toHaveText('2 scores were deleted Undo')
  await expect(bar(page)).toBeHidden()
  await expect(stage(page, /^Learning 1$/)).toBeVisible()
  await undo(page)
  await expect(stage(page, /^Learning 3$/)).toBeVisible()
  await expect(card(page, short.title)).toBeVisible()
  await expect(card(page, long.title)).toBeVisible()
})

test('a collection’s page deletes its pieces from the library, but not while adding to it', async ({
  page,
}) => {
  await page.goto('/')
  await collectAll(page, 'Duets')
  await page
    .getByRole('navigation', { name: 'Main' })
    .getByRole('link', { name: /^Collections/ })
    .click()
  await page.getByRole('link', { name: /^Duets/ }).click()
  await page.getByRole('button', { name: 'Select', exact: true }).click()
  await page
    .getByRole('checkbox', { name: new RegExp(`^${short.title}`) })
    .click()
  await bar(page).getByRole('button', { name: 'Delete' }).click()
  await expect(page.getByText('2 scores · a collection')).toBeVisible()
  await undo(page)
  await expect(page.getByText('3 scores · a collection')).toBeVisible()
  await page.getByRole('button', { name: 'Add scores' }).click()
  await expect(bar(page)).toBeVisible()
  await expect(bar(page).getByRole('button', { name: 'Delete' })).toHaveCount(0)
})

test('Undo brings a deleted collection back with its pieces and star', async ({
  page,
}) => {
  await page.goto('/')
  await collectAll(page, 'Recital in May')
  await page.goto('/collections')
  await page.getByRole('button', { name: 'Star Recital in May' }).click()
  const [before] = (await stored(page)).collections
  expect(before!.starredAt).not.toBeNull()
  const link = page
    .getByRole('main')
    .getByRole('link', { name: /^Recital in May/ })
  const line =
    'Recital in May was deleted. Its scores stay in your library. Undo'

  // from its row
  await link.hover()
  await choose(page, 'Recital in May', 'Delete collection')
  await expect(toast(page)).toHaveText(line)
  await expect(link).toHaveCount(0)
  await undo(page)
  await expect(link).toContainText('3 scores')

  // from its page, which is left first
  await link.click()
  await choose(page, 'Recital in May', 'Delete collection')
  await expect(page).toHaveURL(/\/collections$/)
  await expect(toast(page)).toHaveText(line)
  await undo(page)
  await expect(link).toContainText('3 scores')
  const [after] = (await stored(page)).collections
  expect(after).toMatchObject({
    pieceIds: before!.pieceIds,
    starredAt: before!.starredAt,
  })
})

for (const width of [390, 360])
  test(`phone, ${width} wide: a bin in the bar deletes the chosen pieces`, async ({
    page,
  }) => {
    await page.setViewportSize({ width, height: 844 })
    await page.goto('/')
    await page.getByRole('button', { name: 'More', exact: true }).click()
    await page.getByRole('menuitem', { name: /^Select/ }).click()
    await page
      .getByRole('checkbox', { name: new RegExp(`^${short.title}`) })
      .click()
    const bin = bar(page).getByRole('button', { name: 'Delete' })
    await page.waitForTimeout(300) // the bar has popped in
    const box = (await bin.boundingBox())!
    expect(Math.round(box.width)).toBe(44)
    expect(Math.round(box.height)).toBe(44)
    // everything fits in the bar
    const room = (await bar(page).boundingBox())!
    for (const b of await bar(page).getByRole('button').all()) {
      const { x, width: w } = (await b.boundingBox())!
      expect(x).toBeGreaterThan(room.x)
      expect(x + w).toBeLessThanOrEqual(room.x + room.width)
    }
    await bin.click()
    await expect(toast(page)).toContainText(`${short.title} was deleted`)
    await undo(page)
    await expect(card(page, short.title)).toBeVisible()
  })

test('Delete local data empties the device, whatever other tabs are doing', async ({
  page,
  context,
}) => {
  test.setTimeout(120_000)
  await page.goto('/')
  await collectAll(page, 'Recital in May')
  await page.goto('/profile')
  await page.getByRole('button', { name: 'Edit profile' }).click()
  await page.getByLabel('Name').fill('Ada Lovelace')
  await page.getByRole('button', { name: 'Save' }).click()
  await page.goto('/settings')
  await page
    .getByRole('radiogroup', { name: 'Theme' })
    .getByText('Dark', { exact: true })
    .click()
  await expect(page.locator('html')).toHaveAttribute('data-theme', 'dark')

  // another tab with unsaved edits in the editor, and one practising
  const editing = await context.newPage()
  await openPiece(editing, 'short')
  const practice = editing.url()
  await editing.goto(practice.replace('/practice/', '/edit/'))
  await expect(editing.locator('.score-page svg').first()).toBeVisible({
    timeout: 60_000,
  })
  const practising = await context.newPage()
  await openPiece(practising, 'long')

  await page.bringToFront()
  const app = page.getByRole('region', { name: 'App' })
  await app.getByRole('button', { name: 'Delete…' }).click()
  const dialog = page.getByRole('dialog', { name: 'Delete local data?' })
  await expect(dialog).toContainText(
    'This removes your 3 scores, 1 collection and settings from this device. It can’t be undone.',
  )
  await dialog.getByRole('button', { name: 'Cancel' }).click()
  await expect(dialog).toBeHidden()
  expect((await stored(page)).pieces).toHaveLength(3)

  await app.getByRole('button', { name: 'Delete…' }).click()
  await dialog.getByRole('button', { name: 'Delete local data' }).click()
  await expect(page).toHaveURL(/\/$/, { timeout: 20_000 })
  await expect(page.getByRole('heading', { name: 'Start building your library' })).toBeVisible()
  await expect(page.locator('html')).not.toHaveAttribute('data-theme')

  // the other tabs start again too, at addresses that lead nowhere now
  for (const tab of [editing, practising])
    await expect(
      tab.getByRole('heading', { name: 'Page not found' }),
    ).toBeVisible({
      timeout: 20_000,
    })
  await practising.close()
  await editing.close()
  await page.waitForTimeout(500)
  expect(await stored(page)).toEqual({
    pieces: [],
    collections: [],
    files: [],
    drafts: [],
    practice: [],
  })
  expect(
    await page.evaluate(() => localStorage.getItem('preferences.profileName')),
  ).toBeNull()
  await page.reload()
  await expect(page.getByRole('heading', { name: 'Start building your library' })).toBeVisible()
})

test('Delete local data is found by the settings search', async ({ page }) => {
  await page.goto('/settings')
  await page.getByRole('searchbox', { name: 'Search settings' }).fill('delete')
  await expect(
    page.getByRole('main').getByText('1 result in App'),
  ).toBeVisible()
  await expect(page.getByRole('button', { name: 'Delete…' })).toBeVisible()
})

test('an address that leads nowhere says so inside the navigation', async ({
  page,
}) => {
  const heading = page.getByRole('heading', { name: 'Page not found' })
  for (const path of [
    '/nowhere',
    '/a/b/c?x=1#y',
    '/practice/none',
    '/edit/none',
    '/collections/none',
    '/?collection=none',
    '/exercises/none',
    '/exercises/none/cards',
    '/exercises/results/none',
  ]) {
    await page.goto(path)
    await expect(heading, path).toBeVisible()
    await expect(page.getByRole('navigation', { name: 'Main' })).toBeVisible()
    // the address stays as it was typed
    if (!path.includes('?collection'))
      expect(new URL(page.url()).pathname).toBe(path.replace(/[?#].*/, ''))
  }
  await page.getByRole('button', { name: 'Go to Library' }).click()
  await expect(page).toHaveURL(/\/$/)
  await expect(stage(page, /^Learning 3$/)).toBeVisible()

  // back on a deleted collection's page
  await collectAll(page, 'Duets')
  await page.goto('/collections')
  await page
    .getByRole('main')
    .getByRole('link', { name: /^Duets/ })
    .click()
  await choose(page, 'Duets', 'Delete collection')
  await expect(page).toHaveURL(/\/collections$/)
  await page.goBack()
  await expect(heading).toBeVisible()
})
