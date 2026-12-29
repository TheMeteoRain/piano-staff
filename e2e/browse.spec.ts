import { expect, test, type Page } from './test'
import { PIECES, player, stateFile, storedPieces, tile } from './pieces'
import { countSounds } from './fake-midi'

// Browsing pieces in the Library and in Shared (FEATURES.md › Browsing): the
// three looks, the search, the filters, the player bar and the page.
test.use(storedPieces)

const { brahms, short, long } = PIECES
const search = (page: Page) => page.getByRole('searchbox')
const press = (page: Page, title: string) =>
  tile(page, title).getByRole('button', { name: new RegExp(`^${title}`) }).click()
const pageOf = (page: Page, title: string) =>
  page.getByRole('region', { name: `Page of ${title}` })
const summary = (page: Page) => page.getByRole('main').getByText(/[\d,]+ (free )?scores$/)

test.describe('desktop', () => {
  test.beforeEach(async ({ page }) => {
    await page.setViewportSize({ width: 1180, height: 820 })
  })

  test('pieces show as pages, first lines or names, and the choice stays', async ({ page }) => {
    await page.goto('/')
    const look = (name: string) => page.getByRole('radio', { name })
    await expect(look('Pages')).toBeChecked()
    await expect(tile(page, short.title).locator('img')).toBeVisible({ timeout: 30_000 })
    await look('First lines').click()
    await expect(tile(page, short.title).locator('.first-line svg').first()).toBeVisible({ timeout: 30_000 })
    await look('Names').click()
    await expect(tile(page, short.title)).toContainText('8 measures')
    await page.reload()
    await expect(look('Names')).toBeChecked()
  })

  test('play sounds the opening of a piece and stops it; the bar follows it', async ({ page }) => {
    await countSounds(page)
    await page.goto('/')
    await tile(page, short.title).getByRole('button', { name: `Play ${short.title}` }).click()
    await expect(player(page)).toContainText(short.title)
    await expect.poll(() => page.evaluate(() => (window as unknown as { testSounds: { started: number } }).testSounds.started), { timeout: 60_000 }).toBeGreaterThan(0)
    const stop = player(page).getByRole('button', { name: `Stop ${short.title}` })
    await stop.click()
    await expect(stop).toHaveCount(0)
  })

  test('keys: / searches, Enter picks, the arrows step, Escape closes the page, then the bar', async ({
    page,
  }) => {
    await page.goto('/')
    await expect(tile(page, short.title)).toBeVisible()
    await page.keyboard.press('/')
    await expect(search(page)).toBeFocused()
    await page.keyboard.type('scheiden')
    await page.keyboard.press('Enter')
    await expect(player(page)).toContainText(brahms.title)
    await page.keyboard.press('Escape')
    await expect(search(page)).toHaveValue('')
    await search(page).blur()

    const titles = (await page.getByRole('list', { name: 'Scores', exact: true }).getByRole('listitem').getByRole('button', { name: /^(short|long|Scheiden und Meiden)/ }).evaluateAll((all) => all.map((b) => b.getAttribute('aria-label')!.split(',')[0]!)))
    await press(page, titles[0]!)
    await page.keyboard.press('ArrowRight')
    await expect(player(page)).toContainText(titles[1]!)
    await page.keyboard.press('ArrowLeft')
    await expect(player(page)).toContainText(titles[0]!)
    await player(page).getByRole('button', { name: 'Preview', exact: true }).click()
    await expect(pageOf(page, titles[0]!)).toBeVisible()
    await page.keyboard.press('Escape')
    await expect(pageOf(page, titles[0]!)).toHaveCount(0)
    await page.keyboard.press('Escape')
    await expect(player(page)).toHaveCount(0)
  })

  test('a filter narrows the list and says how many are left; it can be taken off', async ({
    page,
  }) => {
    await page.setViewportSize({ width: 1600, height: 900 })
    await page.goto('/')
    await expect(tile(page, short.title)).toBeVisible()
    await page.getByRole('button', { name: 'Composer', exact: true }).click()
    await page.getByRole('option', { name: /Brahms/ }).click()
    await page.keyboard.press('Escape')
    await expect(tile(page, short.title)).toHaveCount(0)
    await expect(tile(page, brahms.title)).toBeVisible()
    await expect(summary(page)).toHaveText('1 of 3 scores')
    // filtering keeps the piece in the bar
    await press(page, brahms.title)
    await search(page).fill('nothing like it')
    await expect(player(page)).toContainText(brahms.title)
    await search(page).fill('')
  })

  test('a search in the Library looks in Shared too, and opens it with the same words', async ({
    page,
  }) => {
    await page.goto('/')
    await search(page).fill('gymnopedie')
    const found = page.getByRole('list', { name: 'Scores from Shared' })
    await expect(found.getByRole('listitem').first()).toContainText('Gymnopédie', { timeout: 30_000 })
    await page.getByRole('link', { name: /^See all/ }).click()
    await expect(page).toHaveURL(/\/shared\?.*q=gymnopedie/)
    await expect(search(page)).toHaveValue('gymnopedie')
  })

  test('Shared opens on its categories; a piece from it goes into Backlog, and Undo takes it out', async ({
    page,
  }) => {
    await page.goto('/')
    await page.getByRole('link', { name: 'Shared' }).click()
    await expect(page).toHaveURL(/\/shared$/)
    await page.getByRole('button', { name: /^Beginner/ }).click()
    await expect(summary(page)).toBeVisible({ timeout: 30_000 })
    await page.goBack()
    await expect(page.getByRole('button', { name: /^Beginner/ })).toBeVisible()

    await search(page).fill('gymnopedie')
    await tile(page, '.*Gymnop').first().getByRole('button', { name: /Gymnop.*Satie/ }).click()
    await player(page).getByRole('button', { name: 'Add to library' }).click()
    const toast = page.getByTestId('stage-toast').last()
    await expect(toast).toContainText('Gymnopédie', { timeout: 30_000 })
    await expect(player(page).getByRole('button', { name: 'Open', exact: true })).toBeVisible()
    await toast.getByRole('button', { name: 'Undo' }).click()
    await expect(player(page).getByRole('button', { name: 'Add to library' })).toBeVisible()

    // and it is practised as any other piece
    await player(page).getByRole('button', { name: 'Add to library' }).click()
    await player(page).getByRole('button', { name: 'Open', exact: true }).click()
    await expect(page.locator('.score-page svg').first()).toBeVisible({ timeout: 60_000 })
  })

  test('every look has the piece menu, by pointer and by touch', async ({ browser }) => {
    for (const hasTouch of [false, true]) {
      const context = await browser.newContext({
        hasTouch,
        viewport: { width: hasTouch ? 390 : 1180, height: 844 },
        storageState: stateFile(browser.browserType().name()),
      })
      const page = await context.newPage()
      await page.goto('/')
      for (const look of ['First lines', 'Pages', 'Names']) {
        await page.getByRole('radio', { name: look }).click()
        await page.getByRole('button', { name: `More for ${short.title}` }).click()
        await expect(page.getByText('Details…')).toBeVisible()
        await page.keyboard.press('Escape')
        await expect(page.getByText('Details…')).toHaveCount(0)
      }
      await context.close()
    }
  })

  test('a right click opens the piece menu at the pointer, in every look', async ({ page, browserName }) => {
    await page.goto('/')
    const menu = (title: string) => page.getByRole('menu', { name: `More for ${title}` })
    // whether the browser's own menu was held back, for each right click
    await page.evaluate(() => {
      const held: boolean[] = []
      Object.assign(window, { held })
      window.addEventListener('contextmenu', (e) => held.push(e.defaultPrevented))
    })
    const held = () => page.evaluate(() => (window as unknown as { held: boolean[] }).held)

    for (const look of ['First lines', 'Pages', 'Names']) {
      await page.getByRole('radio', { name: look }).click()
      await page.getByRole('button', { name: `More for ${short.title}` }).click()
      const items = await page.getByRole('menuitem').allInnerTexts()
      await page.keyboard.press('Escape')
      await expect(page.getByRole('menu')).toHaveCount(0)

      const box = (await tile(page, short.title).boundingBox())!
      const at = { x: 150, y: 30 }
      await tile(page, short.title).click({ button: 'right', position: at })
      await expect(page.getByRole('menuitem')).toHaveText(items, { useInnerText: true })
      const menuBox = (await menu(short.title).boundingBox())!
      expect(Math.abs(menuBox.x - box.x - at.x)).toBeLessThan(8)

      // another piece takes the menu over
      await tile(page, brahms.title).click({ button: 'right', position: { x: 20, y: 20 } })
      await expect(menu(brahms.title)).toBeVisible()
      await expect(page.getByRole('menu')).toHaveCount(1)
      await page.keyboard.press('Escape')
      await expect(page.getByRole('menu')).toHaveCount(0)
    }
    await expect(player(page)).toHaveCount(0)
    expect(await held()).toEqual(Array(6).fill(true))

    // by keyboard, and back to the piece; WebKit has no key for it
    if (browserName !== 'webkit') {
      const button = tile(page, short.title).getByRole('button', { name: new RegExp(`^${short.title}`) })
      await button.focus()
      await page.keyboard.press('Shift+F10')
      await expect(menu(short.title)).toBeVisible()
      await page.keyboard.press('ArrowDown')
      await expect(page.locator('[role=menuitem]:focus')).toHaveCount(1)
      await page.keyboard.press('Escape')
      await expect(button).toBeFocused()
    }

    // inside the window at its corner
    await page.setViewportSize({ width: 1180, height: 480 })
    const last = (await tile(page, short.title).boundingBox())!
    await page.mouse.click(last.x + last.width - 4, last.y + last.height - 4, { button: 'right' })
    await expect(menu(short.title)).toBeInViewport({ ratio: 1 })
    await page.keyboard.press('Escape')

    // elsewhere the browser's own menu shows
    await search(page).click({ button: 'right' })
    expect((await held()).at(-1)).toBe(false)
    await expect(page.getByRole('menu')).toHaveCount(0)
  })

  test('a filter takes several choices, which the address keeps', async ({ page }) => {
    await page.goto('/shared?all=1&level=0')
    const left = async () => Number((await summary(page).innerText()).match(/^[\d,]+/)![0].replace(',', ''))
    await expect(summary(page)).toBeVisible({ timeout: 30_000 })
    const beginner = await left()
    await page.getByRole('button', { name: 'Beginner', exact: true }).or(page.getByRole('button', { name: /^Filters/ })).filter({ visible: true }).first().click()
    if (await page.getByRole('option', { name: /^Level/ }).count()) await page.getByRole('option', { name: /^Level/ }).click()
    await page.getByRole('option', { name: /^Easy/ }).click()
    await expect.poll(left).toBeGreaterThan(beginner)
    await expect(page).toHaveURL(/level=0&level=1/)
    const both = await left()
    await page.reload()
    await expect.poll(left).toBe(both)
  })

  test('sorted by title, the alphabet jumps to a letter', async ({ page }) => {
    await page.goto('/shared?all=1')
    await page.locator('select').filter({ visible: true }).selectOption('title')
    await page.getByRole('group', { name: 'Jump to a letter' }).getByRole('button', { name: 'S', exact: true }).click()
    await expect(
      page.getByRole('list', { name: 'Scores', exact: true }).getByRole('button', { name: /^S/ }).first(),
    ).toBeInViewport()
  })

  test('Shared says when it cannot be reached, and tries again', async ({ page }) => {
    await page.route('**/shared/catalogue.json', (route) => route.abort())
    await page.goto('/shared')
    const again = page.getByRole('button', { name: 'Try again' })
    await expect(again).toBeVisible()
    await page.unroute('**/shared/catalogue.json')
    await again.click()
    await expect(page.getByRole('button', { name: /^Beginner/ })).toBeVisible({ timeout: 30_000 })
  })
})

test.describe('phone', () => {
  test.use({ hasTouch: true })

  test('the filters open as a sheet from one button; the page takes the list’s place', async ({
    page,
  }) => {
    await page.setViewportSize({ width: 390, height: 844 })
    await page.goto('/')
    await page.getByRole('button', { name: 'Filters', exact: true }).click()
    await expect(page.getByRole('dialog', { name: 'Filters' })).toBeVisible()
    await page.keyboard.press('Escape')
    await press(page, long.title)
    await player(page).getByRole('button', { name: `Preview ${long.title}` }).click()
    await expect(pageOf(page, long.title)).toBeVisible()
    await expect(tile(page, long.title)).toBeHidden()
    // nothing is wider than the phone
    expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBe(390)
  })
})

test('the Library never says it is empty while its pieces are read', async ({ page }) => {
  await page.addInitScript(() => {
    const seen = window as unknown as { saidEmpty?: boolean }
    new MutationObserver(() => {
      if (document.body?.textContent?.includes('Start building your library')) seen.saidEmpty = true
    }).observe(document, { subtree: true, childList: true, characterData: true })
  })
  const saidEmpty = () => page.evaluate(() => !!(window as { saidEmpty?: boolean }).saidEmpty)
  await page.goto('/')
  await expect(page.getByRole('list', { name: 'Scores', exact: true })).toBeVisible()
  await page.getByRole('link', { name: /^Progress/ }).first().click()
  await expect(page.getByRole('heading', { level: 1, name: 'Progress' })).toBeVisible()
  await page.getByRole('link', { name: /^Library/ }).first().click()
  await expect(page.getByRole('list', { name: 'Scores', exact: true })).toBeVisible()
  expect(await saidEmpty()).toBe(false)
})

test('a list that takes a while to load shows a skeleton first', async ({ page }) => {
  let answer = () => {}
  const held = new Promise<void>((resolve) => (answer = resolve))
  await page.route('**/shared/catalogue.json', async (route) => {
    await held
    await route.continue()
  })
  await page.goto('/shared')
  await expect(page.getByTestId('skeleton-list')).toBeVisible()
  await expect(page.getByText('Loading scores')).toBeAttached()
  answer()
  await expect(page.getByRole('heading', { name: 'Composer' })).toBeVisible()
  await expect(page.getByTestId('skeleton-list')).toHaveCount(0)
})

test('a first line of music is on white paper in dark mode, unless the music matches the theme', async ({
  page,
}) => {
  await page.emulateMedia({ colorScheme: 'dark' })
  await page.goto('/shared')
  await page.getByRole('button', { name: /^Beginner/ }).click()
  await page.getByRole('radio', { name: 'First lines' }).click()
  const paper = page.locator('main .paper:has(.first-line svg)').first()
  await expect(paper).toHaveCSS('background-color', 'rgb(255, 255, 255)', { timeout: 15_000 })
  await page.evaluate(() => (document.documentElement.dataset.paper = 'match'))
  await expect(paper).toHaveCSS('background-color', 'rgba(0, 0, 0, 0)')
})

test('the page of a piece shows what is known of it and its first page, and turns to the others', async ({ page }) => {
  await page.goto('/')
  await press(page, brahms.title)
  await player(page).getByRole('button', { name: 'Preview', exact: true }).click()
  const whole = pageOf(page, brahms.title)
  await expect(whole.getByRole('img')).toHaveAttribute('alt', /^The first page/, { timeout: 30_000 })
  // the score is read: its rows change no more
  await expect(whole.getByText('Duration', { exact: true }).locator('..')).toHaveText(/\d/, { timeout: 30_000 })
  // turning leaves the view where it is (scrolled far enough that Playwright
  // needn't scroll to the button itself)
  const view = whole.locator('.overflow-y-auto')
  const place = () => view.evaluate((el) => [el.scrollTop, el.scrollHeight])
  await view.evaluate((el) => (el.scrollTop = 400))
  const before = await place()
  await whole.getByRole('button', { name: 'Next page' }).click()
  await expect(whole.getByRole('img', { name: 'Page 2 of 2' })).toBeVisible({ timeout: 30_000 })
  expect(await place()).toEqual(before)
  await expect(whole.getByRole('button', { name: 'Next page' })).toBeDisabled()
  await whole.getByRole('button', { name: 'Previous page' }).click()
  await expect(whole.getByRole('img', { name: /^The first page/ })).toBeVisible()
  await expect(whole.getByText('Key', { exact: true }).locator('..')).toHaveText('KeyD minor')
  await expect(whole.getByText('Stage', { exact: true })).toBeVisible()
  await expect(whole.getByText('Composer', { exact: true }).locator('..')).toContainText('Brahms')
  await expect(whole.getByText('Duration', { exact: true }).locator('..')).toContainText(/\d+ s$/, { timeout: 30_000 })
  await page.keyboard.press('Escape')
  // eight measures fit on one page
  await press(page, short.title)
  await player(page).getByRole('button', { name: 'Preview', exact: true }).click()
  await expect(pageOf(page, short.title).getByRole('img')).toBeVisible({ timeout: 30_000 })
  await expect(page.getByRole('button', { name: 'Next page' })).toHaveCount(0)
})

test('a piece of Shared is practised without adding it; adding it there keeps the place, and Undo takes it out', async ({
  page,
}) => {
  await page.goto('/shared?all=1&q=gymnopedie')
  await tile(page, '.*Gymnop').first().getByRole('button', { name: /Gymnop.*Satie/ }).click()
  await player(page).getByRole('button', { name: 'Open', exact: true }).click()
  await expect(page).toHaveURL(/\/practice\/shared\//)
  await expect(page.locator('.score-page svg').first()).toBeVisible({ timeout: 60_000 })
  const add = page.getByRole('button', { name: 'Add to library' })
  await expect(add).toBeVisible()
  const more = page.getByRole('button', { name: 'More', exact: true })
  await more.click()
  await expect(page.getByRole('menuitemcheckbox', { name: 'Page breaks' })).toBeVisible()
  await expect(page.getByRole('menuitem', { name: /^(Edit|Move to)/ })).toHaveCount(0)
  await page.keyboard.press('Escape')
  // what is known of it can be read, not edited
  await page.getByTitle('About this score').click()
  const about = page.getByRole('dialog', { name: 'About this score' })
  await expect(about.getByText('Erik Satie')).toBeVisible()
  await expect(about.getByRole('button', { name: 'Edit details' })).toHaveCount(0)
  await page.keyboard.press('Escape')

  const measure = page.getByTestId('bar-readout')
  await page.getByRole('button', { name: 'Play', exact: true }).click({ timeout: 60_000 })
  await expect(measure).toContainText(/Measure [2-9]/, { timeout: 30_000 })
  await page.keyboard.press('Space')
  await add.click()
  await expect(page).toHaveURL(/\/practice\/(?!shared)/)
  await more.click()
  await expect(page.getByRole('menuitem', { name: /^Move to/ })).toContainText('Backlog')
  // the visit so far is kept with it
  const at = (await measure.textContent())!.match(/Measure (\d+)/)![1]
  const own = page.url()
  await page.reload()
  await expect(measure).toContainText(`Measure ${at} of`, { timeout: 60_000 })

  await page.goto('/shared?all=1&q=gymnopedie')
  await tile(page, '.*Gymnop').first().getByRole('button', { name: /Gymnop.*Satie/ }).click()
  await player(page).getByRole('button', { name: 'Open', exact: true }).click()
  await expect(page).toHaveURL(own)
})

test('Undo after adding a Shared piece while practising leaves it open and out of the Library', async ({
  page,
}) => {
  await page.goto('/shared?all=1&q=gymnopedie')
  await tile(page, '.*Gymnop').first().getByRole('button', { name: /Gymnop.*Satie/ }).click()
  await player(page).getByRole('button', { name: 'Open', exact: true }).click()
  await page.getByRole('button', { name: 'Add to library' }).click({ timeout: 60_000 })
  await page.getByTestId('stage-toast').last().getByRole('button', { name: 'Undo' }).click()
  await expect(page).toHaveURL(/\/practice\/shared\//)
  await expect(page.getByRole('button', { name: 'Add to library' })).toBeVisible()
  await page.getByRole('button', { name: 'Back', exact: true }).click()
  await expect(page).toHaveURL(/\/shared/)
})

test('the stage switch goes back beside the filters after a phone-sized window', async ({ page }) => {
  await page.setViewportSize({ width: 1280, height: 900 })
  await page.goto('/')
  const stages = page.getByRole('group', { name: 'Stage' })
  const width = async () => Math.round((await stages.boundingBox())!.width)
  await expect(stages).toBeVisible()
  const before = await width()
  await page.setViewportSize({ width: 412, height: 923 })
  await expect.poll(width).toBeGreaterThan(before)
  await page.setViewportSize({ width: 1280, height: 900 })
  await expect.poll(width).toBe(before)
  const looks = page.getByRole('radiogroup', { name: 'Show as' })
  expect((await stages.boundingBox())!.y).toBeCloseTo((await looks.boundingBox())!.y, -1)
})

test('a long title leaves Add to library whole', async ({ page }) => {
  for (const width of [1366, 1180, 1024]) {
    await page.setViewportSize({ width, height: 768 })
    await page.goto('/practice/shared/k:2ExUaLncjNAdByZX')
    const add = page.getByRole('button', { name: 'Add to library' })
    await expect(add).toBeVisible({ timeout: 60_000 })
    const covered = await add.evaluate((button) => {
      const { left, right, top, height } = button.getBoundingClientRect()
      return [left + 2, right - 2].filter(
        (x) => !button.contains(document.elementFromPoint(x, top + height / 2)),
      ).length
    })
    expect(covered, `at ${width} pixels`).toBe(0)
  }
})
