import { readFileSync } from 'node:fs'
import { expect, test, type Page } from './test'
import { countSounds, fakeMidi } from './fake-midi'
import { openPiece, storedPieces } from './pieces'
import { expectNoMusicalBars } from './wording'

const choice = (page: Page, group: string, name: string) =>
  page.getByRole('radiogroup', { name: group }).getByRole('radio', { name })

test('switching the theme changes the page and lasts after a reload', async ({
  page,
}) => {
  await page.emulateMedia({ colorScheme: 'light' })
  await page.goto('/settings')
  const ground = () =>
    page.evaluate(() => getComputedStyle(document.documentElement).background)
  const light = await ground()

  await choice(page, 'Theme', 'Dark').click()
  await expect(page.locator('html')).toHaveAttribute('data-theme', 'dark')
  expect(await ground()).not.toBe(light)

  await page.reload()
  await expect(choice(page, 'Theme', 'Dark')).toBeChecked()
  await expect(page.locator('html')).toHaveAttribute('data-theme', 'dark')

  await choice(page, 'Theme', 'System').click()
  await expect(page.locator('html')).not.toHaveAttribute('data-theme')
  expect(await ground()).toBe(light)
})

test('White paper keeps a drill staff white in dark mode; Match theme darkens it', async ({
  page,
}) => {
  await page.emulateMedia({ colorScheme: 'dark' })
  const staffFill = async () => {
    await page.goto('/exercises/notes-treble?seed=1&length=3')
    const staff = page.locator('main .paper').first()
    // the first drill waits for the notation worker to start
    await expect(staff).toBeVisible({ timeout: 15_000 })
    return staff.evaluate((el) => getComputedStyle(el).backgroundColor)
  }
  expect(await staffFill()).toBe('rgb(255, 255, 255)')
  // in Exercises the notation is on white, its card in the theme's colour
  await page.goto('/exercises')
  const fill = (el: Element) => getComputedStyle(el).backgroundColor
  const notation = page.locator('main .paper').first()
  await expect(notation).toBeVisible({ timeout: 15_000 })
  const card = page
    .locator('main [class*="bg-card"]')
    .filter({ has: page.getByRole('heading', { name: 'Reading music' }) })
  expect(await notation.evaluate(fill)).toBe('rgb(255, 255, 255)')
  expect(await card.evaluate(fill)).not.toBe('rgb(255, 255, 255)')

  await page.goto('/settings')
  await choice(page, 'Paper theme', 'Match theme').click()
  expect(await staffFill()).not.toBe('rgb(255, 255, 255)')
  // and the notation turns light, whatever colour the engraving names
  const ink = await page
    .locator('main .drill-staff svg svg')
    .first()
    .evaluate((el) => getComputedStyle(el).color)
  expect(ink).not.toBe('rgb(0, 0, 0)')
})

test.describe('a score in dark mode with Match theme', () => {
  test.use(storedPieces)
  test('is drawn light on the dark paper', async ({ page }) => {
    await page.emulateMedia({ colorScheme: 'dark' })
    await page.goto('/settings')
    await choice(page, 'Paper theme', 'Match theme').click()
    await openPiece(page)
    const sheet = page.locator('.score-page:has(svg)').first()
    const [ink, filter] = await sheet.evaluate((el) => [
      getComputedStyle(el.querySelector('svg')!).color,
      getComputedStyle(el).filter,
    ])
    expect(ink).toBe('rgb(223, 229, 238)')
    // nothing turns it dark again
    expect(filter).toBe('none')
  })
})

test('says plainly where MIDI is not available', async ({
  page,
  browserName,
}) => {
  test.skip(browserName !== 'webkit', 'WebKit has no Web MIDI')
  await page.goto('/settings')
  await expect(
    page.getByText('MIDI isn’t supported in this browser'),
  ).toBeVisible()
  // for Wait mode, which needs one, and for the keyboard itself
  await expect(page.getByText('Not supported', { exact: true })).toHaveCount(2)
  await expect(page.getByRole('switch', { name: 'Use a MIDI keyboard' })).toHaveCount(0)
  await expect(
    page.getByText('Everything else works here', { exact: false }).first(),
  ).toBeAttached()
})

test.describe('on an iPad', () => {
  // it says it is a Mac, with a touch screen
  test.use({ viewport: { width: 834, height: 1194 }, hasTouch: true })
  test.beforeEach(async ({ page }) => {
    await page.addInitScript(() => {
      Object.defineProperty(navigator, 'platform', { value: 'MacIntel' })
      Object.defineProperty(navigator, 'maxTouchPoints', { value: 5 })
      Object.defineProperty(navigator, 'requestMIDIAccess', { value: undefined })
    })
  })

  test('Profile shows the steps to install the app', async ({ page }) => {
    await page.goto('/profile')
    await page.getByRole('button', { name: 'Install' }).click()
    const steps = page.getByRole('dialog', { name: 'Install Musical Sight' })
    await expect(steps).toContainText('Add to Home Screen')
    await steps.getByRole('button', { name: 'Done' }).click()
    await expect(steps).toBeHidden()
  })

  test('the installed app says so in Profile', async ({ page }) => {
    await page.addInitScript(() => {
      const real = window.matchMedia.bind(window)
      window.matchMedia = (query) =>
        real(query.includes('display-mode: standalone') ? 'all' : query)
    })
    await page.goto('/profile')
    await expect(page.getByText('Installed', { exact: true })).toBeVisible()
    await expect(page.getByRole('button', { name: 'Install' })).toHaveCount(0)
    await expect(page.getByRole('link', { name: 'Open the app' })).toHaveCount(0)
  })

  test('a browser tab links to the app when it is installed', async ({ page }) => {
    await page.addInitScript(() => {
      Object.assign(navigator, { getInstalledRelatedApps: async () => [{ platform: 'webapp' }] })
    })
    await page.goto('/profile')
    await expect(page.getByText('Installed', { exact: true })).toBeVisible()
    // only a link without an opener is handed to the app
    const open = page.getByRole('link', { name: 'Open the app' })
    await expect(open).toHaveAttribute('target', '_blank')
    await expect(open).toHaveAttribute('rel', 'noopener')
  })

  test('Settings says MIDI isn’t supported there', async ({ page }) => {
    await page.goto('/settings')
    await expect(page.getByText('MIDI isn’t supported on iPad and iPhone')).toBeVisible()
  })
})

test('the profile name is kept and shows as initials', async ({ page }) => {
  await page.goto('/profile')
  await expect(page.getByRole('heading', { name: 'Profile' })).toBeVisible()
  await page.getByRole('button', { name: 'Edit profile' }).click()
  await page.getByLabel('Name').fill('Akash Singh')
  await page.getByRole('button', { name: 'Save' }).click()
  await expect(page.getByRole('heading', { name: 'Akash Singh' })).toBeVisible()

  await page.reload()
  await expect(page.getByRole('heading', { name: 'Akash Singh' })).toBeVisible()
  await expect(
    page.getByRole('main').getByText('AS', { exact: true }),
  ).toBeVisible()
})

test('MIDI access is asked for only once Use a MIDI keyboard is turned on', async ({ page }) => {
  await page.addInitScript(() => {
    Object.assign(window, { asked: 0 })
    Object.defineProperty(navigator, 'requestMIDIAccess', {
      value: async () => {
        ;(window as unknown as { asked: number }).asked++
        return { inputs: new Map(), outputs: new Map(), onstatechange: null }
      },
    })
  })
  const asked = () => page.evaluate(() => (window as unknown as { asked: number }).asked)
  await page.goto('/exercises/notes-treble')
  await page.waitForLoadState('networkidle')
  expect(await asked()).toBe(0)
  await page.goto('/settings')
  const use = page.getByRole('switch', { name: 'Use a MIDI keyboard' })
  await expect(use).not.toBeChecked()
  expect(await asked()).toBe(0)
  await use.click()
  await expect.poll(asked).toBe(1)
  await expect(page.getByText('No keyboard connected')).toBeVisible()
})

test('MIDI access the browser refuses can be asked for again', async ({ page, context, browserName }) => {
  test.skip(browserName !== 'chromium', 'only Chromium lets a test allow MIDI')
  // the browser's own answer: no, without a question
  await page.goto('/settings')
  const group = page.getByRole('region', { name: 'MIDI keyboard' })
  await group.getByRole('switch', { name: 'Use a MIDI keyboard' }).click()
  await expect(group.getByText('MIDI access is turned off')).toBeVisible()
  await expect(group.getByText('it remembers an earlier no')).toBeVisible()
  // Wait mode says so where it is turned on
  await page.getByRole('switch', { name: 'Wait mode' }).click()
  const ask = page.getByRole('region', { name: 'Practice' }).getByRole('button', { name: 'Ask again' })
  await ask.click()
  await expect(group.getByText('MIDI access is turned off')).toBeVisible()
  // allowed in the site's settings meanwhile
  await context.grantPermissions(['midi', 'midi-sysex'])
  await ask.click()
  await expect(page.getByText('MIDI access is turned off')).toHaveCount(0)
  await expect(group.getByText('No keyboard connected')).toBeVisible()
})

test('shows the connected MIDI keyboard and the notes it plays', async ({
  page,
}) => {
  const midi = await fakeMidi(page)
  await page.goto('/settings')
  const group = page.getByRole('region', { name: 'MIDI keyboard' })
  await expect(group.getByText('Test Keyboard')).toBeVisible()
  await expect(group.getByText('Connected')).toBeVisible()
  await midi.press(61)
  await expect(group.getByRole('status')).toContainText('C♯4')

  // turned off, the keyboard is not listened to, after a reload too
  const use = group.getByRole('switch', { name: 'Use a MIDI keyboard' })
  await expect(use).toBeChecked()
  await use.click()
  await expect(group.getByText('Test Keyboard')).toHaveCount(0)
  await page.reload()
  await expect(use).not.toBeChecked()
  await expect(group.getByText('Test Keyboard')).toHaveCount(0)
})

test('Note sounds can be turned off, and then answers make no sound', async ({
  page,
}) => {
  const sounds = await countSounds(page)
  await page.goto('/settings')
  const switchSounds = page.getByRole('switch', { name: 'Note sounds' })
  await expect(switchSounds).toBeChecked()
  await switchSounds.click()
  await page.reload()
  await expect(switchSounds).not.toBeChecked()

  await page.goto('/exercises/chords-triads?seed=5&length=1')
  await page
    .getByRole('group', { name: 'Answers' })
    .getByRole('button')
    .first()
    .click()
  await expect(page).toHaveURL(/\/exercises\/results\//)
  expect(await sounds()).toMatchObject({ started: 0, decoded: 0 })
})

test('App and About: scores kept, settings reset, the version', async ({
  page,
}) => {
  await page.goto('/')
  await page
    .getByTestId('import-input')
    .setInputFiles(
      'packages/engine/test/fixtures/brahms-op19-2-scheiden-und-meiden.mxl',
    )
  await page.getByRole('button', { name: 'Add to library' }).click()
  await expect(page.getByRole('status')).toContainText(
    'added to your library',
    { timeout: 30_000 },
  )
  await page.goto('/settings')
  const app = page.getByRole('region', { name: 'App' })
  await expect(app.getByTestId('stored')).toHaveText(/^1 score · \d+ KB$/)

  // reset puts the settings back, after a confirmation
  await choice(page, 'Theme', 'Dark').click()
  await app.getByRole('button', { name: 'Reset…' }).click()
  await page.getByRole('button', { name: 'Reset settings' }).click()
  await expect(choice(page, 'Theme', 'System')).toBeChecked()

  const about = page.getByRole('region', { name: 'About' })
  const { version } = (await (
    await page.request.get('/version.json')
  ).json()) as { version: string }
  // in About at every width, and nowhere else
  for (const width of [390, 800, 1280]) {
    await page.setViewportSize({ width, height: 844 })
    await expect(page.getByText(version, { exact: true })).toHaveCount(1)
    await expect(about.getByText(version, { exact: true })).toBeVisible()
  }
  await expect(about.getByRole('link')).toHaveText([
    /^Update log/,
    /^Privacy/,
    /^Open-source licences/,
  ])
  await expect(
    page.getByRole('region', { name: 'A note from the developer' }),
  ).toContainText('always be free')
  await expect(page.getByRole('link', { name: 'Buy me a coffee' })).toHaveAttribute(
    'href',
    'https://www.buymeacoffee.com/meteorain',
  )
  await about.getByRole('link', { name: /^Update log/ }).click()
  await expect(page).toHaveURL(/\/settings\/updates$/)
  await expect(page.getByRole('heading', { name: 'Update log' })).toBeVisible()
  await expect(
    page.getByRole('heading', { name: 'Version 1.0.0-beta1' }),
  ).toBeVisible()
})

const CATEGORY_NAMES = [
  'Practice',
  'Drills',
  'Sound',
  'MIDI keyboard',
  'Appearance',
  'App',
  'About',
  // the tests' build has development tools
  'Developer',
]
// App holds two groups
const GROUP_NAMES = [...CATEGORY_NAMES.slice(0, 6), 'About', 'A note from the developer', 'Developer']
const categories = (page: Page) =>
  page.getByRole('navigation', { name: 'Settings categories' })
const groups = (page: Page) =>
  page.getByRole('main').getByRole('heading', { level: 2 })
const search = (page: Page) =>
  page.getByRole('searchbox', { name: 'Search settings' })

test('All shows every category; picking one shows only it', async ({
  page,
}) => {
  await page.goto('/settings')
  await expect(groups(page)).toHaveText(GROUP_NAMES)
  await expectNoMusicalBars(page)
  await categories(page).getByRole('button', { name: 'Appearance' }).click()
  await expect(groups(page)).toHaveText(['Appearance'])
  await categories(page)
    .getByRole('button', { name: 'App', exact: true })
    .click()
  await expect(groups(page)).toHaveText(['App'])
  await categories(page).getByRole('button', { name: 'All' }).click()
  await expect(groups(page)).toHaveText(GROUP_NAMES)
})

test('search finds settings across categories, narrows to one, and clearing returns to the earlier category', async ({
  page,
}) => {
  await page.goto('/settings')
  const nav = categories(page)
  await nav.getByRole('button', { name: 'Appearance' }).click()

  // typing selects All and keeps results under their category headings
  await search(page).fill('answer')
  await expect(nav.getByRole('button', { name: /^All/ })).toHaveAttribute(
    'aria-current',
    'true',
  )
  await expect(groups(page)).toHaveText(['Drills', 'MIDI keyboard'])
  await expect(page.getByText('6 results in 2 categories')).toBeVisible()
  await expect(
    nav.getByRole('button', { name: /^Drills/ }),
  ).toHaveText(/5$/)
  await expect(nav.getByRole('button', { name: /^Appearance/ })).toBeDisabled()
  // the first match sits on the wash
  await expect(
    page.getByRole('region', { name: 'MIDI keyboard' }).locator('mark'),
  ).toHaveText('answer')

  // picking a category with matches narrows the results to it
  await nav.getByRole('button', { name: /^MIDI keyboard/ }).click()
  await expect(groups(page)).toHaveText(['MIDI keyboard'])
  await expect(page.getByText('1 result in MIDI keyboard')).toBeVisible()

  // clearing returns to the category picked before typing
  await page.getByRole('button', { name: 'Clear search' }).click()
  await expect(groups(page)).toHaveText(['Appearance'])
})

test('no results offers to clear the search', async ({ page }) => {
  await page.goto('/settings')
  await categories(page).getByRole('button', { name: 'MIDI keyboard' }).click()
  await search(page).fill('volume')
  await expect(groups(page)).toHaveText(['No settings match “volume”'])
  await page.getByRole('button', { name: 'Clear search' }).last().click()
  await expect(search(page)).toHaveValue('')
  await expect(groups(page)).toHaveText(['MIDI keyboard'])
})

for (const [width, height] of [
  [1180, 820],
  [390, 844],
]) {
  test(`${width} wide: Settings › Developer › Developer pages opens the developer pages`, async ({
    page,
  }) => {
    await page.setViewportSize({ width, height })
    await page.goto('/settings')
    await categories(page)
      .filter({ visible: true })
      .getByRole('button', { name: 'Developer' })
      .click()
    await expect(groups(page)).toHaveText(['Developer'])
    await expect(
      page.getByText(/^Only in developer builds/).filter({ visible: true }),
    ).toBeVisible()
    await page.getByRole('link', { name: /^Developer pages/ }).click()
    await expect(page).toHaveURL(/\/dev$/)
    await expect(
      page.getByRole('heading', { level: 1, name: 'Developer' }),
    ).toBeVisible()
  })
}

test('Sound calibrates with no score open: the click plays and the delay is kept', async ({
  page,
}) => {
  await page.goto('/settings#sound')
  const row = page.getByRole('region', { name: 'Sound' })
  await expect(row).toContainText('0 ms')
  await row.getByRole('button', { name: 'Calibrate' }).click()
  const game = page.getByTestId('calibrate')
  // nowhere to go back to from the first step here
  const back = page.getByRole('dialog').getByRole('button', { name: 'Back' })
  await expect(back).toHaveCount(0)
  await game.getByRole('button', { name: 'Take the test' }).click()
  await back.click()
  await game.getByRole('button', { name: 'Adjust by hand' }).click()
  // the line goes by the click's own clock
  const line = () => game.locator('svg g').last().getAttribute('transform')
  const at = await line()
  await expect.poll(line).not.toBe(at)
  await game.getByRole('button', { name: 'Increase' }).click()
  await game.getByRole('button', { name: 'Done' }).click()
  await expect(row).toContainText('10 ms')
  await page.reload()
  await expect(row).toContainText('10 ms')
})

test('on phone the categories are chips that scroll sideways', async ({
  page,
}) => {
  await page.setViewportSize({ width: 390, height: 844 })
  await page.goto('/settings')
  const chips = categories(page)
  await expect(chips.getByRole('button')).toHaveText(['All', ...CATEGORY_NAMES])
  await chips.getByRole('button', { name: 'About' }).click()
  await expect(chips.getByRole('button', { name: 'About' })).toHaveAttribute(
    'aria-pressed',
    'true',
  )
  await expect(groups(page)).toHaveText(['About', 'A note from the developer'])
  // typing selects All, scrolled back into view
  await search(page).fill('dark')
  await expect(chips.getByRole('button', { name: /^All/ })).toHaveText(
    /^All\s*2$/,
  )
  await expect(chips.getByRole('button', { name: /^All/ })).toBeInViewport()
  await expect(groups(page)).toHaveText(['Appearance'])
})

test('Round length sets the number of questions in a drill', async ({
  page,
}) => {
  await page.goto('/settings')
  const length = page.getByRole('group', { name: 'Round length' })
  await expect(length.getByRole('status')).toHaveText('20')
  await length.getByRole('button', { name: 'Decrease' }).click()
  await length.getByRole('button', { name: 'Decrease' }).click()
  await expect(length.getByRole('status')).toHaveText('10')
  await page.goto('/exercises/chords-triads?seed=5')
  await expect(page.getByText('of 10').first()).toBeAttached()
})

test('search finds Measure numbers by bar', async ({ page }) => {
  await page.goto('/settings')
  await search(page).fill('bar')
  await expect(
    page.getByRole('radiogroup', { name: 'Measure numbers' }),
  ).toBeVisible()
  await expect(groups(page)).toHaveText(['Appearance'])
})

for (const [name, word] of [
  ['Countdown after a pause', 'countdown'],
  ['Empty measure first', 'loop'],
] as const)
  test(`${name} is off at first, found by search, kept and reset`, async ({
    page,
  }) => {
    await page.goto('/settings')
    const setting = page.getByRole('switch', { name })
    await expect(setting).not.toBeChecked()
    await search(page).fill(word)
    await expect(groups(page)).toHaveText(['Practice'])
    await setting.click()
    await page.reload()
    await expect(setting).toBeChecked()

    const app = page.getByRole('region', { name: 'App' })
    await app.getByRole('button', { name: 'Reset…' }).click()
    await page.getByRole('button', { name: 'Reset settings' }).click()
    await expect(setting).not.toBeChecked()
  })

test('the address names the picked category, and opens on it', async ({
  page,
}) => {
  await page.setViewportSize({ width: 1180, height: 820 })
  await page.goto('/settings#midi-keyboard')
  await expect(groups(page)).toHaveText(['MIDI keyboard'])
  await categories(page).getByRole('button', { name: 'Appearance' }).click()
  await expect(page).toHaveURL(/\/settings#appearance$/)
  await page.reload()
  await expect(groups(page)).toHaveText(['Appearance'])

  // a search looks everywhere and leaves the address alone
  await search(page).fill('sound')
  await expect(groups(page)).toContainText(['Drills', 'About'])
  await expect(page).toHaveURL(/\/settings#appearance$/)
  await search(page).fill('')
  await expect(groups(page)).toHaveText(['Appearance'])
  await expect(page).toHaveURL(/\/settings#appearance$/)

  await categories(page).getByRole('button', { name: 'All' }).click()
  await expect(page).toHaveURL(/\/settings$/)
  await page.goto('/settings#nothing')
  await expect(groups(page).first()).toHaveText('Practice')
})

const licencesRow = (page: Page) =>
  page.getByRole('link', { name: /^Open-source licences/ })
const part = (page: Page, name: string) =>
  page
    .getByRole('row')
    // on phone the version sits under the name
    .filter({
      has: page.getByRole('rowheader', {
        name: new RegExp(`^${name}( [\\d.]+)?$`),
      }),
    })
// the version of a package as a workspace folder installs it
const installed = (folder: string, name: string): string =>
  JSON.parse(
    readFileSync(
      new URL(
        `../${folder}/node_modules/${name}/package.json`,
        import.meta.url,
      ),
      'utf8',
    ),
  ).version

test('About › Open-source licences lists each part with its version and licence; back returns to About', async ({
  page,
}) => {
  await page.setViewportSize({ width: 1180, height: 820 })
  await page.goto('/settings')
  await licencesRow(page).click()
  await expect(page).toHaveURL(/\/settings\/licences$/)
  await expect(
    page.getByRole('heading', { name: 'Open-source licences' }),
  ).toBeVisible()
  // the build lists the bundled packages, the stylesheet's (Tailwind CSS)
  // and the parts that are not packages, which record no version
  const cells = (name: string) => part(page, name).getByRole('cell')
  await expect(cells('verovio')).toHaveText([
    installed('packages/platform-web', 'verovio'),
    'LGPL-3.0-or-later',
  ])
  await expect(cells('tailwindcss')).toHaveText([
    installed('apps/web', 'tailwindcss'),
    'MIT',
  ])
  await expect(cells('Bravura')).toHaveText(['', 'OFL-1.1'])
  // the music font for ♯ and ♭ in text
  await expect(cells('Bravura Text')).toHaveText(['1.482', 'OFL-1.1'])
  // name, version and licence only: nothing opens, no texts or links
  await expect(
    page
      .getByRole('region', { name: 'Open-source licences' })
      .getByRole('button'),
  ).toHaveCount(0)
  await expect(page.getByRole('link', { name: 'Project page' })).toHaveCount(0)

  // the licence texts still ship with the app
  const licences = await (await page.request.get('/licences.json')).json()
  const tailwind = licences.find(
    (p: { name: string }) => p.name === 'tailwindcss',
  )
  expect(tailwind.text).toContain('Copyright (c) Tailwind Labs, Inc.')

  await page.getByRole('link', { name: 'About', exact: true }).click()
  await expect(page).toHaveURL(/\/settings#about$/)
  await expect(groups(page)).toHaveText(['About', 'A note from the developer'])
  await expect(licencesRow(page)).toBeVisible()
})

test('on phone the licences are a page of their own, under a back link to Settings', async ({
  page,
}) => {
  await page.setViewportSize({ width: 390, height: 844 })
  await page.goto('/settings')
  await categories(page).getByRole('button', { name: 'About' }).click()
  await licencesRow(page).click()
  await expect(
    page.getByRole('heading', { name: 'Open-source licences' }),
  ).toBeVisible()
  await expect(search(page)).toBeHidden()
  await expect(page.getByRole('heading', { name: 'Settings' })).toBeHidden()
  // the version sits under the name
  await expect(part(page, 'verovio')).toContainText(
    installed('packages/platform-web', 'verovio'),
  )
  await page.getByRole('main').getByRole('link', { name: 'Settings' }).click()
  await expect(page).toHaveURL(/\/settings#about$/)
  await expect(search(page)).toBeVisible()
})

test('search finds Open-source licences by licence, license, open source, credits and a part’s name', async ({
  page,
}) => {
  await page.goto('/settings')
  for (const query of [
    'licence',
    'license',
    'open source',
    'credits',
    'Verovio',
  ]) {
    await search(page).fill(query)
    await expect(groups(page), query).toHaveText(['About'])
    await expect(licencesRow(page), query).toBeVisible()
  }
  await licencesRow(page).click()
  await expect(search(page)).toHaveValue('')
  await expect(
    page.getByRole('heading', { name: 'Open-source licences' }),
  ).toBeVisible()
})

test('Works offline says whether the app is downloaded', async ({ page }) => {
  await page.addInitScript(() => {
    let done = () => {}
    const ready = new Promise<void>((resolve) => (done = resolve))
    Object.assign(window, { finishDownload: done })
    Object.defineProperty(navigator.serviceWorker, 'ready', {
      get: () => ready,
    })
    navigator.serviceWorker.getRegistration = async () => undefined
  })
  await page.clock.install()
  await page.goto('/settings')
  await expect(page.getByText('Downloading…', { exact: true })).toBeVisible()
  await page.clock.runFor(5000)
  await expect(page.getByText('Not available', { exact: true })).toBeVisible()
  await page.evaluate(() =>
    (window as unknown as { finishDownload(): void }).finishDownload(),
  )
  await expect(page.getByText('Ready', { exact: true })).toBeVisible()
})
