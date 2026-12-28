import { expect, test, type Page } from './test'
import { PIECES, player, storedPieces, tile } from './pieces'

// Organising the Library (FEATURES.md): the stages every piece is in, and
// the collections a piece can be added to. The stored pieces all start in
// Learning.
test.use(storedPieces)

const { short, long } = PIECES
const stage = (page: Page, name: RegExp) =>
  page.getByRole('group', { name: 'Stage' }).getByRole('button', { name })
const card = (page: Page, title: string) =>
  page
    .getByRole('list', { name: 'Scores' })
    .first()
    .getByRole('button', { name: new RegExp(`^${title}`) })
// the newest toast (the one before may still be fading out)
const toast = (page: Page) => page.getByTestId('stage-toast').last()
async function pieceMenu(page: Page, title: string) {
  await page.getByRole('button', { name: `More for ${title}` }).first().click()
}

/** the titles on show, in the list's order */
const titles = (page: Page) =>
  page
    .getByRole('list', { name: 'Scores', exact: true })
    .getByRole('listitem')
    .evaluateAll((all) =>
      all
        .sort((a, b) => Number(a.ariaPosInSet) - Number(b.ariaPosInSet))
        .map((li) => li.querySelector('.text-title, p.font-bold')!.textContent!.trim()),
    )
/** The same, once the three stored pieces have loaded. */
async function loadedTitles(page: Page) {
  await expect.poll(() => titles(page)).toHaveLength(3)
  return titles(page)
}
/** Drags a piece to the place another one has. */
async function dragOnto(page: Page, title: string, onto: string) {
  const [from, to] = [(await tile(page, title).boundingBox())!, (await tile(page, onto).boundingBox())!]
  await page.mouse.move(from.x + 90, from.y + 20)
  await page.mouse.down()
  await page.mouse.move(to.x + 80, to.y + 30, { steps: 8 })
  await page.mouse.move(to.x + 90, to.y + 34, { steps: 2 })
  await page.mouse.up()
}

test.describe('desktop', () => {
  test.beforeEach(async ({ page }) => {
    await page.setViewportSize({ width: 1180, height: 820 })
  })

  test('the Library opens on All; the piece menu moves a piece, and Undo puts it back', async ({
    page,
  }) => {
    await page.goto('/')
    await expect(page.getByRole('group', { name: 'Stage' }).getByRole('button')).toHaveText([
      /^\s*All\s*3/, /^\s*Backlog\s*0/, /^\s*Learning\s*3/, /^\s*Done\s*0/,
    ])
    await expect(stage(page, /^All 3$/)).toHaveAttribute('aria-pressed', 'true')
    await stage(page, /^Learning 3$/).click()
    await expect(stage(page, /^Backlog 0$/)).toBeVisible()
    await expect(page.getByText('3 scores · 3 learning', { exact: true })).toBeVisible()

    await pieceMenu(page, short.title)
    await expect(page.getByRole('menuitem', { name: /^Move to/ })).toContainText('Learning')
    await page.getByRole('menuitem', { name: /^Move to/ }).click()
    await expect(
      page.getByRole('menuitemcheckbox', { name: 'Learning' }),
    ).toHaveAttribute('aria-checked', 'true')
    await page.getByRole('menuitemcheckbox', { name: 'Backlog' }).click()
    await expect(toast(page)).toHaveText(`${short.title} moved to Backlog Undo`)
    // held under the pointer, the toast stays
    await toast(page).hover()
    await expect(card(page, short.title)).toBeHidden()
    await expect(stage(page, /^Backlog 1$/)).toBeVisible()

    await toast(page).getByRole('button', { name: 'Undo' }).click()
    await expect(toast(page)).toBeHidden()
    await expect(card(page, short.title)).toBeVisible()
    await expect(stage(page, /^Backlog 0$/)).toBeVisible()
  })

  test('Backlog: newest first, the day it was added, and Start learning', async ({
    page,
  }) => {
    await page.goto('/?stage=learning')
    for (const title of [short.title, long.title]) {
      await pieceMenu(page, title)
      await page.getByRole('menuitem', { name: /^Move to/ }).click()
      await page.getByRole('menuitemcheckbox', { name: 'Backlog' }).click()
      await expect(card(page, title)).toBeHidden()
    }
    await stage(page, /^Backlog/).click()
    await expect(page).toHaveURL(/\?stage=backlog$/)
    await expect(page.getByText('3 scores · 2 in backlog', { exact: true })).toBeVisible()
    await expect(page.locator('select').filter({ visible: true })).toHaveValue('added')
    await expect(tile(page, short.title)).toContainText('Added today')

    await pieceMenu(page, short.title)
    await page.getByRole('menuitem', { name: 'Start learning' }).click()
    await expect(toast(page)).toContainText(`${short.title} moved to Learning`)
    await expect(card(page, short.title)).toBeHidden()
    await expect(stage(page, /^Learning 2$/)).toBeVisible()

    // the stage is in the URL: back goes to Learning
    await page.goBack()
    await expect(stage(page, /^Learning/)).toHaveAttribute('aria-pressed', 'true')
  })

  test('dragging a card onto the stage switch moves it', async ({ page }) => {
    await page.goto('/?stage=learning')
    await card(page, short.title).dragTo(stage(page, /^Done/))
    await expect(toast(page)).toContainText(`${short.title} moved to Done`)
    await expect(card(page, short.title)).toBeHidden()
    await stage(page, /^Done 1$/).click()
    await expect(card(page, short.title)).toBeVisible()
  })

  test('pieces are dragged into an order of the learner’s own, which stays; Undo gives the sort back', async ({ page }) => {
    await page.goto('/?stage=learning')
    const before = await loadedTitles(page)
    await dragOnto(page, before[2]!, before[0]!)
    const after = [before[2], before[0], before[1]]
    await expect.poll(() => titles(page)).toEqual(after)
    await expect(toast(page)).toContainText('Learning is now in your own order')
    const sort = page.locator('select').filter({ visible: true })
    await expect(sort).toHaveValue('order')
    await page.reload()
    await expect.poll(() => titles(page)).toEqual(after)

    // another sort is taken over by a drag, and Undo gives it back
    await sort.selectOption('title')
    const byTitle = await titles(page)
    await dragOnto(page, byTitle[0]!, byTitle[2]!)
    await expect.poll(() => titles(page)).toEqual([byTitle[1], byTitle[2], byTitle[0]])
    await toast(page).getByRole('button', { name: 'Undo' }).click()
    await expect(sort).toHaveValue('title')
    await sort.selectOption('order')
    await expect.poll(() => titles(page)).toEqual(after)

    // and from the menu, for the keyboard and touch
    await pieceMenu(page, after[0]!)
    await page.getByRole('menuitem', { name: 'Change place' }).click()
    await page.getByRole('menuitem', { name: 'To the end' }).or(page.getByRole('menuitemcheckbox', { name: 'To the end' })).click()
    await expect.poll(() => titles(page)).toEqual([after[1], after[2], after[0]])
  })

  test('a piece held over a stage opens it, and is dropped at a place in its list', async ({ page }) => {
    await page.goto('/?stage=learning')
    const [first, second, third] = (await loadedTitles(page)) as [string, string, string]
    for (const title of [first, second]) {
      await card(page, title).dragTo(stage(page, /^Backlog/))
      await expect(card(page, title)).toBeHidden()
    }
    await card(page, third).hover()
    await page.mouse.down()
    const over = (await stage(page, /^Backlog/).boundingBox())!
    await page.mouse.move(over.x + 20, over.y + 10, { steps: 6 })
    // a held drag goes on reporting itself in a browser, but not from a mouse
    // that stands still here
    await page.mouse.move(over.x + 24, over.y + 12)
    await expect(stage(page, /^Backlog/)).toHaveAttribute('aria-pressed', 'true')
    const [top, last] = (await titles(page)).filter((t) => t !== third) as [string, string]
    const spot = (await tile(page, last).boundingBox())!
    await page.mouse.move(spot.x + 30, spot.y + 30, { steps: 6 })
    // the others make room
    const shown = [top, last, third]
    await expect.poll(() => titles(page)).toEqual(shown)
    await page.mouse.up()
    await expect(toast(page)).toContainText(`${third} moved to Backlog`)
    await expect(stage(page, /^Backlog 3$/)).toBeVisible()
    expect(await titles(page)).toEqual(shown)
    await page.reload()
    await expect.poll(() => titles(page)).toEqual(shown)

    await dragOnto(page, shown[0]!, shown[2]!)
    await expect.poll(() => titles(page)).toEqual([shown[1], shown[2], shown[0]])
  })

  test('the choosing bar moves several pieces at once', async ({ page }) => {
    await page.goto('/')
    await page.getByRole('button', { name: 'Select', exact: true }).click()
    await page.getByRole('checkbox', { name: new RegExp(`^${short.title}`) }).click()
    await page.getByRole('checkbox', { name: new RegExp(`^${long.title}`) }).click()
    const bar = page.getByRole('toolbar', { name: 'Chosen scores' })
    await expect(bar).toContainText('2 scores selected')
    await bar.getByRole('button', { name: 'Move' }).click()
    await page.getByRole('menuitemcheckbox', { name: 'Done' }).click()
    await expect(toast(page)).toContainText('2 scores moved to Done')
    await expect(stage(page, /^Done 2$/)).toBeVisible()
  })

  test('deselecting the last piece ends choosing, from Select and from a piece’s menu', async ({
    page,
  }) => {
    await page.goto('/')
    const bar = page.getByRole('toolbar', { name: 'Chosen scores' })
    const box = (title: string) => page.getByRole('checkbox', { name: new RegExp(`^${title}`) })
    const select = page.getByRole('button', { name: 'Select', exact: true })

    // Select starts with none selected, and stays
    await select.click()
    await expect(bar).toContainText('Choose scores')
    await box(short.title).click()
    await box(long.title).click()
    await box(short.title).click()
    await expect(bar).toContainText('1 score selected')
    await box(long.title).click()
    await expect(bar).toHaveCount(0)
    await expect(select).toBeVisible()

    await pieceMenu(page, short.title)
    await page.getByRole('menuitem', { name: 'Select' }).click()
    await expect(bar).toContainText('1 score selected')
    await box(short.title).click()
    await expect(bar).toHaveCount(0)

    // a double click selects and deselects, and opens nothing
    await select.click()
    await box(short.title).dblclick()
    await expect(bar).toHaveCount(0)
    await expect(page).toHaveURL(/\/$/)
  })

  test('the choosing bar floats over the list, which goes on around it and scrolls clear of it', async ({
    page,
  }) => {
    const bar = page.getByRole('toolbar', { name: 'Chosen scores' })
    for (const size of [
      { width: 1180, height: 820 },
      { width: 1180, height: 520 },
      { width: 390, height: 600 },
    ]) {
      await page.setViewportSize(size)
      await page.goto('/')
      await page.getByRole('radio', { name: 'Pages' }).click()
      await card(page, short.title).click()
      await expect(player(page)).toBeVisible()
      if (size.width > 700) await page.getByRole('button', { name: 'Select', exact: true }).click()
      else {
        await page.getByRole('button', { name: 'More', exact: true }).click()
        await page.getByRole('menuitem', { name: /^Select/ }).click()
      }
      await expect(bar).toBeVisible()
      await expect(player(page)).toHaveCount(0)

      // the list is what lies beside and under the bar, to the bottom
      await page.getByRole('main').evaluate((main) => (main.scrollTop = main.scrollHeight))
      await bar.evaluate((el) => Promise.all(el.getAnimations().map((a) => a.finished)))
      const barBox = (await bar.boundingBox())!
      const list = page.getByRole('list', { name: 'Scores', exact: true }).locator('..')
      const inList = (x: number, y: number) =>
        list.evaluate((el, [x, y]) => el.contains(document.elementFromPoint(x!, y!)), [x, y])
      const under = barBox.y + barBox.height + 10
      expect(await inList(barBox.x + 100, under)).toBe(true)
      if (size.width > 700) {
        expect(await inList(barBox.x - 20, barBox.y + 20)).toBe(true)
        expect(await inList(barBox.x + barBox.width + 20, barBox.y + 20)).toBe(true)
        expect(await inList(barBox.x - 20, size.height - 3)).toBe(true)
      }

      // scrolled to the end, the last piece is clear of the bar
      await list.evaluate((el) => (el.scrollTop = el.scrollHeight))
      const last = list.getByRole('checkbox').last()
      const lastBox = (await last.boundingBox())!
      expect(lastBox.y + lastBox.height).toBeLessThanOrEqual(barBox.y)
      await last.click({ position: { x: 20, y: lastBox.height - 5 } })
      await expect(last).toHaveAttribute('aria-checked', 'true')

      await page.keyboard.press('Escape')
      await expect(bar).toHaveCount(0)
      await expect(player(page)).toContainText(short.title)
    }
  })
})

test.describe('phone', () => {
  test.use({ hasTouch: true })
  test.beforeEach(async ({ page }) => {
    await page.setViewportSize({ width: 390, height: 844 })
  })

  test('the piece sheet’s Move to row opens the Move to sheet; a Backlog row’s sheet has Start learning', async ({
    page,
  }) => {
    await page.goto('/')
    await page.getByRole('button', { name: `More for ${short.title}` }).click()
    const actions = page.getByRole('dialog', { name: short.title })
    await expect(actions.getByRole('button', { name: /^Move to/ })).toContainText('Learning')
    await actions.getByRole('button', { name: /^Move to/ }).click()
    const sheet = page.getByRole('dialog', { name: 'Move to' })
    await sheet.getByRole('menuitemradio', { name: 'Backlog' }).click()
    await expect(sheet).toBeHidden()
    await expect(toast(page)).toContainText(`${short.title} moved to Backlog`)

    await stage(page, /^Backlog/).click()
    await expect(tile(page, short.title)).toContainText('Added today')
    await page.getByRole('button', { name: `More for ${short.title}` }).click()
    await actions.getByRole('button', { name: 'Start learning' }).click()
    await expect(toast(page)).toContainText(`${short.title} moved to Learning`)
  })
})

// the visible Main navigation: the sidebar or rail, or the phone tab bar
const nav = (page: Page) => page.getByRole('navigation', { name: 'Main' })
// the sidebar's and rail's Collections link, or the phone's Collections tab
const collectionsItem = (page: Page) =>
  nav(page)
    .getByRole('link', { name: /^Collections/ })
    .or(nav(page).getByRole('button', { name: 'Collections' }))
/** On phone: the Collections tab's sheet, then All collections; with none
 * starred the tab goes straight to the screen. */
async function phoneCollectionsScreen(page: Page) {
  await collectionsItem(page).click()
  const sheet = page.getByRole('dialog', { name: 'Collections' })
  const screen = page.getByRole('heading', { level: 1, name: 'Collections' })
  await expect(sheet.or(screen)).toBeVisible()
  if (await sheet.isVisible())
    await sheet.getByRole('link', { name: /^All collections/ }).click()
}
const rows = (page: Page) => page.getByRole('list', { name: 'Collections' })
const row = (page: Page, name: string) => rows(page).getByRole('listitem').filter({
  has: page.getByRole('link', { name: new RegExp(`^${name}`) }),
})
/** Makes an empty collection from the Collections screen; it opens. */
async function makeCollection(page: Page, name: string) {
  await page.goto('/collections')
  await page.getByRole('button', { name: 'New collection' }).first().click()
  const dialog = page.getByRole('dialog', { name: 'New collection' })
  await dialog.getByRole('textbox', { name: 'Name' }).fill(name)
  await dialog.getByRole('button', { name: 'Create' }).click()
  await expect(page.getByRole('heading', { level: 1 })).toHaveText(name)
}

test.describe('collections on desktop', () => {
  test.beforeEach(async ({ page }) => {
    await page.setViewportSize({ width: 1180, height: 820 })
  })

  test('the Collections screen: empty, then a collection made on its own opens, and Add scores fills it', async ({
    page,
  }) => {
    await page.goto('/')
    await collectionsItem(page).click()
    await expect(page).toHaveURL(/\/collections$/)
    await expect(page.getByRole('heading', { level: 1 })).toHaveText('Collections')
    await expect(collectionsItem(page)).toHaveAttribute('aria-current', 'page')
    await expect(page.getByText('Keep scores together', { exact: true })).toBeVisible()
    await expect(page.getByRole('heading', { name: 'No collections yet' })).toBeVisible()
    // the empty nav item shows no count
    await expect(collectionsItem(page)).not.toContainText(/\d/)
    await page.getByRole('button', { name: 'New collection' }).click()
    const dialog = page.getByRole('dialog', { name: 'New collection' })
    await expect(dialog).toContainText('Shows in Collections')
    const create = dialog.getByRole('button', { name: 'Create' })
    await expect(create).toBeDisabled()
    await expect(dialog.getByRole('textbox', { name: 'Name' })).toBeFocused()
    await dialog.getByRole('textbox', { name: 'Name' }).fill('Duets')
    await create.click()

    await expect(page).toHaveURL(/\/collections\/[\w-]+$/)
    await expect(page.getByRole('heading', { level: 1 })).toHaveText('Duets')
    await expect(page.getByText('No scores yet · a collection')).toBeVisible()
    await expect(page.getByRole('heading', { name: 'Duets is empty' })).toBeVisible()
    // Collections stays the active place, with the number of collections
    await expect(collectionsItem(page)).toHaveAttribute('aria-current', 'page')
    await expect(collectionsItem(page)).toContainText('1')
    await expect(
      nav(page).getByRole('link', { name: /^Library/ }),
    ).not.toHaveAttribute('aria-current', 'page')

    // Add scores chooses from the whole Library on the collection's page
    const url = page.url()
    await page.getByRole('button', { name: 'Add scores' }).click()
    await expect(page).toHaveURL(url)
    await expect(page.getByRole('heading', { level: 1 })).toHaveText('Duets')
    await expect(page.locator('header').getByText('Add to Duets', { exact: true })).toBeVisible()
    await expect(stage(page, /^All 3$/)).toHaveAttribute('aria-pressed', 'true')
    await page.getByRole('checkbox', { name: new RegExp(`^${short.title}`) }).click()
    await page.getByRole('checkbox', { name: new RegExp(`^${long.title}`) }).click()
    const bar = page.getByRole('toolbar', { name: 'Chosen scores' })
    await expect(bar).toContainText('2 scores selected')
    await bar.getByRole('button', { name: 'Add to Duets' }).click()
    await expect(toast(page)).toContainText('2 scores added to Duets')
    await expect(bar).toBeHidden()
    await expect(page).toHaveURL(url)
    await expect(page.getByText('2 scores · a collection')).toBeVisible()
    await expect(card(page, short.title)).toBeVisible()
    await expect(stage(page, /^All 2$/)).toBeVisible()

    // the pieces already in it show checked and can't be changed
    await page.getByRole('button', { name: 'Add scores' }).click()
    const held = page.getByRole('checkbox', { name: new RegExp(`^${short.title}`) })
    await expect(held).toHaveAttribute('aria-checked', 'true')
    await expect(held).toHaveAttribute('aria-disabled', 'true')
    await held.click({ force: true })
    await expect(held).toHaveAttribute('aria-checked', 'true')
    await expect(bar).toContainText('Choose scores')
    await page.getByRole('button', { name: 'Select all 1' }).click()
    await expect(bar).toContainText('1 score selected')
    await page.getByRole('button', { name: 'Cancel' }).click()

    // ‹ Collections goes back to the screen, whose row counts the scores
    await page.getByRole('link', { name: 'Collections', exact: true }).first().click()
    await expect(page).toHaveURL(/\/collections$/)
    await expect(page.getByText('1 collection · a score can be in several')).toBeVisible()
    await expect(row(page, 'Duets')).toContainText('2 scores')
    await row(page, 'Duets').getByRole('link').click()
    await expect(page).toHaveURL(url)
  })

  test('a row’s menu opens, renames in place and deletes a collection', async ({ page }) => {
    await makeCollection(page, 'Exam scores')
    await makeCollection(page, 'Recital in May')
    await collectionsItem(page).click()
    await expect(rows(page).getByRole('listitem')).toHaveCount(2)
    await expect(page.getByText('2 collections · a score can be in several')).toBeVisible()
    await expect(collectionsItem(page)).toContainText('2')

    const more = page.getByRole('button', { name: 'More for Recital in May' })
    await row(page, 'Recital in May').hover()
    await more.click()
    await page.getByRole('menuitem', { name: 'Open' }).click()
    await expect(page.getByRole('heading', { level: 1 })).toHaveText('Recital in May')
    await page.goBack()

    await row(page, 'Recital in May').hover()
    await more.click()
    await page.getByRole('menuitem', { name: 'Rename' }).click()
    const field = page.getByRole('textbox', { name: 'Collection name' })
    await field.fill('Grade 5')
    await field.press('Escape')
    await expect(row(page, 'Recital in May')).toBeVisible()
    await row(page, 'Recital in May').hover()
    await more.click()
    await page.getByRole('menuitem', { name: 'Rename' }).click()
    await field.fill('exam SCORES')
    await expect(page.getByText("There's already a collection called exam SCORES")).toBeVisible()
    await field.press('Enter')
    await expect(field).toBeVisible()
    await field.fill('Grade 5')
    await field.press('Enter')
    await expect(row(page, 'Grade 5')).toBeVisible()

    await row(page, 'Grade 5').hover()
    await page.getByRole('button', { name: 'More for Grade 5' }).click()
    await page.getByRole('menuitem', { name: 'Delete collection' }).click()
    await expect(rows(page).getByRole('listitem')).toHaveCount(1)
    await expect(page.getByText('1 collection · a score can be in several')).toBeVisible()
  })

  test('Cancel, Escape and the sidebar end adding pieces with nothing added', async ({
    page,
  }) => {
    await makeCollection(page, 'Duets')
    await expect(page.getByRole('heading', { name: 'Duets is empty' })).toBeVisible()
    const bar = page.getByRole('toolbar', { name: 'Chosen scores' })
    const start = async () => {
      await page.getByRole('button', { name: 'Add scores' }).click()
      await page.getByRole('checkbox', { name: new RegExp(`^${short.title}`) }).click()
      await expect(bar).toContainText('1 score selected')
    }

    await start()
    await page.getByRole('button', { name: 'Cancel' }).click()
    await expect(bar).toBeHidden()
    await expect(page.getByRole('heading', { name: 'Duets is empty' })).toBeVisible()

    await start()
    await page.keyboard.press('Escape')
    await expect(bar).toBeHidden()
    await expect(page.getByRole('heading', { name: 'Duets is empty' })).toBeVisible()

    await start()
    await nav(page).getByRole('link', { name: /^Library/ }).click()
    await expect(page.getByRole('heading', { level: 1 })).toHaveText('Library')
    await expect(bar).toBeHidden()
    await expect(page.getByRole('checkbox', { name: new RegExp(`^${short.title}`) })).toHaveCount(0)
    await collectionsItem(page).click()
    await expect(row(page, 'Duets')).toContainText('0 scores')
  })

  test('choosing pieces in the Library ends when the route changes', async ({ page }) => {
    await page.goto('/')
    await page.getByRole('button', { name: 'Select', exact: true }).click()
    await page.getByRole('checkbox', { name: new RegExp(`^${short.title}`) }).click()
    const bar = page.getByRole('toolbar', { name: 'Chosen scores' })
    await expect(bar).toBeVisible()
    // the stage switch keeps choosing; leaving the page doesn't
    await stage(page, /^Learning/).click()
    await expect(bar).toContainText('1 score selected')
    await nav(page).getByRole('link', { name: /^Library/ }).click()
    await expect(bar).toBeHidden()
  })

  test('Add to collection: New collection… puts the piece in it, a tap takes it out, names stay unique', async ({
    page,
  }) => {
    await page.goto('/')
    const addTo = async () => {
      await pieceMenu(page, short.title)
      await page.getByRole('menuitem', { name: /^Add to collection/ }).click()
    }
    await addTo()
    await page.getByRole('menuitem', { name: 'New collection…' }).click()
    const dialog = page.getByRole('dialog', { name: 'New collection' })
    await expect(dialog).toContainText(
      `${short.title} goes into it. A score can be in several collections.`,
    )
    await expect(dialog).toContainText(`Adds ${short.title}`)
    await dialog.getByRole('textbox', { name: 'Name' }).fill('Recital in May')
    await dialog.getByRole('button', { name: 'Create' }).click()
    await expect(dialog).toBeHidden()
    // the Library stays where it was
    await expect(page.getByRole('heading', { level: 1 })).toHaveText('Library')
    await expect(collectionsItem(page)).toContainText('1')

    await addTo()
    const item = page.getByRole('menuitemcheckbox', { name: 'Recital in May' })
    await expect(item).toHaveAttribute('aria-checked', 'true')
    await item.click()
    // each tap applies at once, the list stays open
    await expect(item).toHaveAttribute('aria-checked', 'false')
    await page.keyboard.press('Escape')

    await collectionsItem(page).click()
    await expect(row(page, 'Recital in May')).toContainText('0 scores')
    await page.getByRole('button', { name: 'New collection' }).click()
    await dialog.getByRole('textbox', { name: 'Name' }).fill('recital IN may')
    await expect(dialog).toContainText(
      "There's already a collection called recital IN may",
    )
    await expect(dialog.getByRole('button', { name: 'Create' })).toBeDisabled()
  })

  test('a search finds a piece by the collection it is in, and says so', async ({ page }) => {
    await page.goto('/')
    await pieceMenu(page, short.title)
    await page.getByRole('menuitem', { name: /^Add to collection/ }).click()
    await page.getByRole('menuitem', { name: 'New collection…' }).click()
    const dialog = page.getByRole('dialog', { name: 'New collection' })
    await dialog.getByRole('textbox', { name: 'Name' }).fill('Exam scores')
    await dialog.getByRole('button', { name: 'Create' }).click()
    await expect(dialog).toBeHidden()
    // the mark beside its title counts its collections; hovering it adds nothing, only screen
    // readers get their names
    const mark = tile(page, short.title).getByTestId('collection-mark')
    await expect(mark.getByText('1', { exact: true })).toBeVisible()
    await mark.hover()
    await expect(mark).toHaveText('1, In 1 collection: Exam scores')
    await expect(mark).not.toHaveAttribute('title')
    await expect(tile(page, long.title).getByTestId('collection-mark')).toHaveCount(0)
    await expect(card(page, short.title)).toHaveAttribute('aria-description', /In 1 collection: Exam scores/)
    await page.getByRole('searchbox', { name: 'Search yours and shared' }).fill('exam')
    await expect(tile(page, long.title)).toHaveCount(0)
    await expect(tile(page, short.title)).toContainText('Exam scores')
  })

  test('a collection opens in its own order, which is dragged into another', async ({ page }) => {
    await page.goto('/')
    const inLibrary = await loadedTitles(page)
    // added in the other order than the Library shows
    for (const [i, title] of [...inLibrary].reverse().entries()) {
      await pieceMenu(page, title)
      await page.getByRole('menuitem', { name: /^Add to collection/ }).click()
      if (i === 0) {
        await page.getByRole('menuitem', { name: 'New collection…' }).press('Enter')
        const dialog = page.getByRole('dialog', { name: 'New collection' })
        await dialog.getByRole('textbox', { name: 'Name' }).fill('Recital')
        await dialog.getByRole('button', { name: 'Create' }).click()
        await expect(dialog).toBeHidden()
      } else {
        await page.getByRole('menuitemcheckbox', { name: 'Recital' }).press('Enter')
        await page.keyboard.press('Escape')
        await page.keyboard.press('Escape')
        await expect(page.getByRole('menu')).toHaveCount(0)
      }
    }
    await page.getByRole('link', { name: /^Collections/ }).first().click()
    await page.getByRole('link', { name: /^Recital/ }).first().click()
    const order = [...inLibrary].reverse()
    await expect.poll(() => titles(page)).toEqual(order)
    await expect(page.locator('select').filter({ visible: true })).toHaveValue('order')
    await dragOnto(page, order[0]!, order[1]!)
    const after = [order[1], order[0], order[2]]
    await expect.poll(() => titles(page)).toEqual(after)
    await page.reload()
    await expect.poll(() => titles(page)).toEqual(after)
    // the Library keeps its own
    await page.getByRole('link', { name: /^Library/ }).first().click()
    await expect.poll(() => titles(page)).toEqual(inLibrary)
  })

  test('several pieces go into a collection at once; a mixed one adds the rest', async ({
    page,
  }) => {
    await page.goto('/')
    const bar = page.getByRole('toolbar', { name: 'Chosen scores' })
    const choose = async (...titles: string[]) => {
      await page.getByRole('button', { name: 'Select', exact: true }).click()
      for (const title of titles)
        await page.getByRole('checkbox', { name: new RegExp(`^${title}`) }).click()
    }
    await choose(short.title, long.title)
    await bar.getByRole('button', { name: 'Add to collection' }).click()
    await page.getByRole('menuitem', { name: 'New collection…' }).click()
    const dialog = page.getByRole('dialog', { name: 'New collection' })
    await expect(dialog).toContainText('Adds 2 scores')
    await dialog.getByRole('textbox', { name: 'Name' }).fill('Warm-ups')
    await dialog.getByRole('button', { name: 'Create' }).click()
    await expect(dialog).toBeHidden()
    await page.getByRole('button', { name: 'Cancel' }).click()

    // Select in a piece's menu starts choosing with it
    await pieceMenu(page, short.title)
    await page.getByRole('menuitem', { name: 'Select' }).click()
    await page.getByRole('checkbox', { name: new RegExp(`^${PIECES.brahms.title}`) }).click()
    await expect(bar).toContainText('2 scores selected')
    await bar.getByRole('button', { name: 'Add to collection' }).click()
    const warmUps = page.getByRole('menuitemcheckbox', { name: 'Warm-ups' })
    await expect(warmUps).toHaveAttribute('aria-checked', 'mixed')
    await warmUps.click()
    await expect(warmUps).toHaveAttribute('aria-checked', 'true')
    await page.keyboard.press('Escape')
    await collectionsItem(page).click()
    await expect(row(page, 'Warm-ups')).toContainText('3 scores')
  })

  test('a score played from a collection counts for the collection too', async ({ page }) => {
    await makeCollection(page, 'Duets')
    await page.goto('/')
    await pieceMenu(page, short.title)
    await page.getByRole('menuitem', { name: 'Add to collection' }).click()
    await page.getByRole('menuitemcheckbox', { name: 'Duets' }).click()
    await page.keyboard.press('Escape')
    await page.keyboard.press('Escape')
    await collectionsItem(page).click()
    await page.getByRole('link', { name: /^Duets/ }).first().click()
    await card(page, short.title).dblclick()
    await expect(page).toHaveURL(/\/practice\/.+from=/)
    const id = new URL(page.url()).searchParams.get('from')!
    await page.getByRole('button', { name: 'Play', exact: true }).click({ timeout: 60_000 })
    await page.waitForTimeout(700)
    await page.getByRole('button', { name: 'Pause', exact: true }).click()
    await expect
      .poll(() =>
        page.evaluate(async (id) => {
          const db = await new Promise<IDBDatabase>((resolve) => {
            const open = indexedDB.open('musical-sight')
            open.onsuccess = () => resolve(open.result)
          })
          const read = db.transaction('practice').objectStore('practice').getAll()
          const [record] = await new Promise<{ playedIn: Record<string, object> }[]>(
            (resolve) => (read.onsuccess = () => resolve(read.result)),
          )
          db.close()
          return Object.values(record?.playedIn[id] ?? {}).length
        }, id),
      )
      .toBe(1)
  })

  test('a collection is renamed in place and deleted from its page, keeping its pieces', async ({
    page,
  }) => {
    await makeCollection(page, 'Exam scores')

    const more = page.getByRole('button', { name: 'More for Exam scores' })
    await more.click()
    await page.getByRole('menuitem', { name: 'Rename' }).click()
    const field = page.getByRole('textbox', { name: 'Collection name' })
    await field.fill('Grade 5')
    await field.press('Escape')
    await expect(page.getByRole('heading', { level: 1 })).toHaveText('Exam scores')
    await more.click()
    await page.getByRole('menuitem', { name: 'Rename' }).click()
    await field.fill('Grade 5')
    await field.press('Enter')
    await expect(page.getByRole('heading', { level: 1 })).toHaveText('Grade 5')

    await page.getByRole('button', { name: 'More for Grade 5' }).click()
    await page.getByRole('menuitem', { name: 'Delete collection' }).click()
    await expect(page).toHaveURL(/\/collections$/)
    await expect(page.getByRole('heading', { name: 'No collections yet' })).toBeVisible()
    await nav(page).getByRole('link', { name: /^Library/ }).click()
    await expect(stage(page, /^Learning 3$/)).toBeVisible()
  })

  test('the older ?collection= address opens the collection', async ({ page }) => {
    await makeCollection(page, 'Duets')
    const id = page.url().split('/').pop()!
    await page.goto(`/?collection=${id}`)
    await expect(page).toHaveURL(new RegExp(`/collections/${id}$`))
    await expect(page.getByRole('heading', { level: 1 })).toHaveText('Duets')
  })

  test('starring lists a collection under Collections, in the order starred; an open starred one takes the pill', async ({
    page,
  }) => {
    for (const name of ['Exam scores', 'Recital in May', 'Sight-reading'])
      await makeCollection(page, name)
    await collectionsItem(page).click()
    const star = (name: string) => page.getByRole('button', { name: `Star ${name}` })
    await expect(star('Exam scores')).toHaveAttribute('aria-pressed', 'false')
    await star('Sight-reading').click()
    await star('Exam scores').click()
    await expect(star('Exam scores')).toHaveAttribute('aria-pressed', 'true')

    const links = nav(page).getByRole('link')
    await expect(links).toHaveCount(6)
    await expect(links.nth(3)).toHaveAccessibleName(/^Collections/)
    await expect(links.nth(4)).toHaveAccessibleName(/^Sight-reading/)
    await expect(links.nth(5)).toHaveAccessibleName(/^Exam scores/)

    // an open starred collection takes the pill; Collections steps back
    await links.nth(5).click()
    await expect(page.getByRole('heading', { level: 1 })).toHaveText('Exam scores')
    await expect(links.nth(5)).toHaveAttribute('aria-current', 'page')
    await expect(collectionsItem(page)).not.toHaveAttribute('aria-current', 'page')
    // a collection not starred keeps Collections active
    await collectionsItem(page).click()
    await row(page, 'Recital in May').getByRole('link').click()
    await expect(collectionsItem(page)).toHaveAttribute('aria-current', 'page')
    await expect(nav(page).locator('[aria-current=page]')).toHaveCount(1)
    // starred and unstarred on its own page too
    await star('Recital in May').click()
    await expect(links).toHaveCount(7)
    await expect(links.nth(6)).toHaveAttribute('aria-current', 'page')
    await star('Recital in May').click()
    await expect(links).toHaveCount(6)

    // the star stays after a reload; unstarring takes the item out
    await page.reload()
    await expect(links).toHaveCount(6)
    await collectionsItem(page).click()
    await star('Sight-reading').click()
    await expect(star('Sight-reading')).toHaveAttribute('aria-pressed', 'false')
    await expect(links).toHaveCount(5)
    await expect(links.nth(4)).toHaveAccessibleName(/^Exam scores/)
  })

  test('a long starred name wraps to two lines, then an ellipsis', async ({ page }) => {
    const name =
      'Scores for the spring recital with the trio and the long duet arrangements'
    await makeCollection(page, 'Duets')
    await makeCollection(page, name)
    await collectionsItem(page).click()
    await page.getByRole('button', { name: 'Star Duets' }).click()
    await page.getByRole('button', { name: `Star ${name}` }).click()
    const links = nav(page).getByRole('link')
    const short = links.nth(4)
    const long = links.nth(5)
    await expect(long).toHaveAccessibleName(new RegExp(`^${name}`))
    const label = long.getByText(name).filter({ visible: true })
    await expect(label).toHaveCSS('-webkit-line-clamp', '2')
    // clamped: two lines show, the rest is cut
    const { lines, cut } = await label.evaluate((el) => ({
      lines: Math.round(el.clientHeight / parseFloat(getComputedStyle(el).lineHeight)),
      cut: el.scrollHeight > el.clientHeight,
    }))
    expect(lines).toBe(2)
    expect(cut).toBe(true)
    // the row grows; a one-line row stays 34px
    expect((await short.boundingBox())!.height).toBeCloseTo(34, 0)
    expect((await long.boundingBox())!.height).toBeGreaterThan(48)
  })
})

test.describe('collections in the rail', () => {
  test.beforeEach(async ({ page }) => {
    await page.setViewportSize({ width: 800, height: 1100 })
  })

  test('the rail holds the four places, then a tile per starred collection', async ({ page }) => {
    await makeCollection(page, 'Recital in May')
    await collectionsItem(page).click()
    await page.getByRole('button', { name: 'Star Recital in May' }).click()
    const links = nav(page).getByRole('link')
    await expect(links).toHaveCount(5)
    for (const [i, name] of ['Library', 'Exercises', 'Progress', 'Collections'].entries())
      await expect(links.nth(i)).toHaveAccessibleName(new RegExp(`^${name}`))
    const tile = links.nth(4)
    await expect(tile).toHaveAccessibleName(/^Recital in May/)
    await expect(tile).toContainText('RM')
    await tile.click()
    await expect(page.getByRole('heading', { level: 1 })).toHaveText('Recital in May')
    await expect(tile).toHaveAttribute('aria-current', 'page')
    await expect(collectionsItem(page)).not.toHaveAttribute('aria-current', 'page')
  })
})

test.describe('collections on phone', () => {
  test.use({ hasTouch: true })
  test.beforeEach(async ({ page }) => {
    await page.setViewportSize({ width: 390, height: 844 })
  })

  test('the Collections tab opens a sheet over the page: the starred collections, All collections and New collection…', async ({
    page,
  }) => {
    // starring is on the Collections screen from the rail up
    await page.setViewportSize({ width: 1180, height: 820 })
    await makeCollection(page, 'Recital in May')
    await makeCollection(page, 'Exam scores')
    await collectionsItem(page).click()
    for (const name of ['Exam scores', 'Recital in May']) {
      const star = page.getByRole('button', { name: `Star ${name}` })
      await star.click()
      await expect(star).toHaveAttribute('aria-pressed', 'true')
    }
    await page.setViewportSize({ width: 390, height: 844 })
    await page.goto('/progress')

    const sheet = page.getByRole('dialog', { name: 'Collections' })
    await expect(collectionsItem(page)).toHaveAttribute('aria-haspopup', 'dialog')
    await collectionsItem(page).click()
    await expect(sheet).toBeVisible()
    // the page under the sheet is hidden from the accessibility tree
    await expect(page.locator('nav button[aria-haspopup="dialog"]')).toHaveAttribute(
      'aria-expanded',
      'true',
    )
    await expect(page).toHaveURL(/\/progress$/)
    await expect(sheet.getByText('Starred', { exact: true })).toBeVisible()
    // in the order starred, each with its score count
    await expect(sheet.getByRole('listitem')).toHaveText([
      /Exam scores\s*0 scores/,
      /Recital in May\s*0 scores/,
    ])
    await expect(sheet.getByRole('link', { name: /^All collections/ })).toContainText('2')

    await sheet.getByRole('link', { name: /^Recital in May/ }).click()
    await expect(sheet).toBeHidden()
    await expect(page.getByRole('heading', { level: 1 })).toHaveText('Recital in May')
    await expect(collectionsItem(page)).toHaveAttribute('aria-current', 'page')

    await collectionsItem(page).click()
    await sheet.getByRole('link', { name: /^All collections/ }).click()
    await expect(sheet).toBeHidden()
    await expect(page).toHaveURL(/\/collections$/)

    await collectionsItem(page).click()
    await sheet.getByRole('button', { name: 'New collection…' }).click()
    await expect(sheet).toBeHidden()
    await expect(page.getByRole('dialog', { name: 'New collection' })).toBeVisible()
  })

  test('with none starred the tab opens the Collections screen', async ({
    page,
  }) => {
    await page.goto('/')
    await collectionsItem(page).click()
    await expect(page.getByRole('heading', { name: 'No collections yet' })).toBeVisible()
    await expect(page).toHaveURL(/\/collections$/)
    await expect(page.getByRole('dialog')).toHaveCount(0)
    await expect(collectionsItem(page)).toHaveAttribute('aria-current', 'page')
    await makeCollection(page, 'Duets')
    await page.goto('/')
    await collectionsItem(page).click()
    await expect(page).toHaveURL(/\/collections$/)
    await expect(page.getByRole('dialog')).toHaveCount(0)
    await expect(page.getByRole('link', { name: /^Duets/ })).toBeVisible()
  })

  test('the Collections tab makes, opens and acts on a collection; the piece sheet and the choosing bar add to it', async ({
    page,
  }) => {
    await page.goto('/')
    await phoneCollectionsScreen(page)
    await expect(page.getByRole('heading', { name: 'No collections yet' })).toBeVisible()
    await page.getByRole('button', { name: 'New collection' }).click()
    const sheet = page.getByRole('dialog', { name: 'New collection' })
    await sheet.getByRole('textbox', { name: 'Name' }).fill('Duets')
    await sheet.getByRole('button', { name: 'Create' }).click()
    await expect(page.getByRole('heading', { level: 1 })).toHaveText('Duets')
    await expect(collectionsItem(page)).toHaveAttribute('aria-current', 'page')
    await expect(page.getByText('No scores yet · a collection')).toBeVisible()
    await expect(page.getByRole('heading', { name: 'Duets is empty' })).toBeVisible()

    // the piece sheet: Add to collection, then New collection…
    await nav(page).getByRole('link', { name: 'Library' }).click()
    await page.getByRole('button', { name: `More for ${short.title}` }).click()
    const actions = page.getByRole('dialog', { name: short.title })
    await expect(actions.getByRole('button', { name: /^Add to collection/ })).toContainText('0')
    await actions.getByRole('button', { name: /^Add to collection/ }).click()
    const list = page.getByRole('dialog', { name: 'Add to collection' })
    await list.getByRole('checkbox', { name: 'Duets' }).click()
    await expect(list.getByRole('checkbox', { name: 'Duets' })).toHaveAttribute(
      'aria-checked',
      'true',
    )
    await list.getByRole('button', { name: 'New collection…' }).click()
    await expect(sheet).toContainText(`${short.title} goes into it`)
    await sheet.getByRole('textbox', { name: 'Name' }).fill('Recital')
    await sheet.getByRole('button', { name: 'Create and add' }).click()
    await expect(sheet).toBeHidden()
    await expect(page.getByRole('heading', { level: 1 })).toHaveText('Library')

    // choosing: Add to… shows the chosen pieces' mixed state
    await page.getByRole('button', { name: 'More', exact: true }).click()
    await page.getByRole('menuitem', { name: /^Select/ }).click()
    await page.getByRole('checkbox', { name: new RegExp(`^${short.title}`) }).click()
    await page.getByRole('checkbox', { name: new RegExp(`^${long.title}`) }).click()
    await page.getByRole('toolbar', { name: 'Chosen scores' }).getByRole('button', { name: 'Add to…' }).click()
    await expect(list).toContainText('2 scores')
    await expect(list.getByRole('checkbox', { name: 'Duets' })).toHaveAttribute(
      'aria-checked',
      'mixed',
    )
    await list.getByRole('checkbox', { name: 'Duets' }).click()
    await expect(list.getByRole('checkbox', { name: 'Duets' })).toHaveAttribute(
      'aria-checked',
      'true',
    )
    // Escape closes the sheet and ends choosing
    await page.keyboard.press('Escape')
    await expect(page.getByRole('toolbar', { name: 'Chosen scores' })).toBeHidden()

    // the screen: a star but no ⋯ on phone
    await phoneCollectionsScreen(page)
    await expect(page.getByText('2 collections · a score can be in several')).toBeVisible()
    await expect(row(page, 'Duets')).toContainText('2 scores')
    await expect(row(page, 'Recital')).toContainText('1 score')
    await expect(page.getByRole('button', { name: /^More for / })).toHaveCount(0)
    // the star stars it and leaves the screen where it is
    const star = page.getByRole('button', { name: 'Star Duets' })
    await expect(star).toHaveAttribute('aria-pressed', 'false')
    await star.click()
    await expect(star).toHaveAttribute('aria-pressed', 'true')
    await expect(page).toHaveURL(/\/collections$/)
    // the open collection's ⋯ sheet
    await row(page, 'Duets').getByRole('link').click()
    await expect(page.getByText('2 scores · a collection')).toBeVisible()
    await page.getByRole('button', { name: 'More for Duets' }).click()
    const acts = page.getByRole('dialog', { name: 'Duets' })
    await expect(acts).toContainText('2 scores · a collection')
    await expect(acts).toContainText('Deleting a collection doesn’t delete its scores.')
    await expect(acts.getByRole('button')).toHaveText([
      'Rename',
      'Add scores',
      'Select',
      'Delete collection',
    ])
    // Select chooses among the collection's pieces only
    await acts.getByRole('button', { name: 'Select' }).click()
    await expect(acts).toBeHidden()
    await expect(page.getByText('Choose scores ·')).toBeVisible()
    await expect(page.getByRole('checkbox')).toHaveCount(2)
    await page.getByRole('checkbox', { name: new RegExp(`^${short.title}`) }).click()
    await expect(page.getByRole('toolbar', { name: 'Chosen scores' })).toContainText(
      '1 selected',
    )
    await page.getByRole('button', { name: 'Cancel' }).click()
    await page.getByRole('button', { name: 'More for Duets' }).click()
    await acts.getByRole('button', { name: 'Delete collection' }).click()
    await expect(page).toHaveURL(/\/collections$/)
    await expect(rows(page).getByRole('listitem')).toHaveCount(1)
    await expect(row(page, 'Duets')).toHaveCount(0)
  })

  test('the Library tab while adding to a collection ends it with nothing added', async ({
    page,
  }) => {
    await makeCollection(page, 'Duets')
    // nothing in it to select yet
    await page.getByRole('button', { name: 'More for Duets' }).click()
    const acts = page.getByRole('dialog', { name: 'Duets' })
    await expect(acts.getByRole('button', { name: 'Select' })).toBeDisabled()
    await expect(acts.getByRole('button', { name: 'Select' })).toHaveAttribute(
      'title',
      'No scores here yet',
    )
    await page.keyboard.press('Escape')
    await expect(acts).toBeHidden()
    await page.getByRole('button', { name: 'Add scores' }).click()
    await expect(page.getByText('Add to Duets ·')).toBeVisible()
    await page.getByRole('checkbox', { name: new RegExp(`^${short.title}`) }).click()
    const bar = page.getByRole('toolbar', { name: 'Chosen scores' })
    await expect(bar).toContainText('1 selected')
    await nav(page).getByRole('link', { name: 'Library' }).click()
    await expect(bar).toBeHidden()
    await phoneCollectionsScreen(page)
    await expect(row(page, 'Duets')).toContainText('0 scores')
  })

  test('the piece sheet names the collection, or counts several', async ({
    page,
  }) => {
    await page.goto('/')
    const actions = page.getByRole('dialog', { name: short.title })
    const addTo = actions.getByRole('button', { name: /^Add to collection/ })
    for (const name of ['Recital in May', 'Duets']) {
      await page.getByRole('button', { name: `More for ${short.title}` }).click()
      await addTo.click()
      await page.getByRole('dialog', { name: 'Add to collection' })
        .getByRole('button', { name: 'New collection…' })
        .click()
      const sheet = page.getByRole('dialog', { name: 'New collection' })
      await sheet.getByRole('textbox', { name: 'Name' }).fill(name)
      await sheet.getByRole('button', { name: 'Create and add' }).click()
      await expect(sheet).toBeHidden()
      await page.getByRole('button', { name: `More for ${short.title}` }).click()
      await expect(addTo).toHaveText(
        name === 'Duets' ? /^Add to collection\s*2$/ : /^Add to collection\s*Recital in May$/,
      )
      await page.keyboard.press('Escape')
      await expect(actions).toBeHidden()
    }
  })
})

test('Select starts choosing on desktop and phone, with Move, Add to collection, Export… and Delete', async ({
  page,
}) => {
  const bar = page.getByRole('toolbar', { name: 'Chosen scores' })
  await page.setViewportSize({ width: 1180, height: 820 })
  await page.goto('/')
  await page.getByRole('button', { name: 'Select', exact: true }).click()
  for (const name of ['Move', 'Add to collection', 'Export…', 'Delete'])
    await expect(bar.getByRole('button', { name, exact: true })).toBeVisible()
  await page.keyboard.press('Escape')

  await page.setViewportSize({ width: 390, height: 844 })
  await page.getByRole('button', { name: 'More', exact: true }).click()
  await expect(page.getByRole('menuitem', { name: /^Select/ })).toContainText(
    'Move, collect or export several scores',
  )
  await page.getByRole('menuitem', { name: /^Select/ }).click()
  // the phone's bar names collections with the shorter Add to…
  for (const name of ['Move', 'Add to…', 'Export…', 'Delete'])
    await expect(bar.getByRole('button', { name, exact: true })).toBeVisible()
})
