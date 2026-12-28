import { expect, test, type Page } from './test'
import { KEY_SIGNATURES } from '../packages/core/src'
import { countSounds } from './fake-midi'

// Cheat sheets in Exercises (FEATURES.md › Cheat sheets): the section, the
// key signatures sheet and the circle of fifths.

test.describe.configure({ timeout: 90_000 })

const keyCards = (page: Page) =>
  page.getByRole('button', { name: /Press to hear the chords\.$/ })

// a menu for a card's modes, not a phone's sheet (exercises-phone.spec.ts)
test.use({ deviceView: 'auto' })

for (const width of [1180, 390]) {
  test(`Exercises shows the cheat sheets at ${width}px and opens one`, async ({
    page,
  }) => {
    await page.setViewportSize({ width, height: 900 })
    await page.goto('/exercises')
    // the sheets follow the key topics; Key signatures is those topics' Look
    // up, not a card of its own here
    await expect(page.getByRole('list', { name: 'Keys and scales' }).getByRole('link')).toHaveText(
      [/Circle of fifths/, /Chords and scales/],
    )
    // the topic's Look up: its card's menu, or its row's sheet on phone
    await page
      .getByRole('list', { name: 'Keys and scales' })
      .filter({ visible: true })
      .getByRole('button', { name: 'Flats', exact: true })
      .click()
    await page
      .getByRole('menuitem', { name: /^Look up/ })
      .or(page.getByRole('dialog').getByRole('link', { name: /^Look up/ }))
      .click()

    await expect(page).toHaveURL(
      /\/exercises\/cheat-sheets\/key-signatures\?topic=keys-flats$/,
    )
    await expect(
      page.getByRole('heading', { name: 'Key signatures', level: 1 }),
    ).toBeVisible()
    // Exercises stays the active nav item
    // in a narrow window the navigation is in the menu's drawer
    if (width < 700) await page.getByRole('button', { name: 'Menu' }).click()
    await expect(
      page.getByRole('link', { name: 'Exercises', exact: true }).and(
        page.locator('[aria-current="page"]'),
      ),
    ).toBeVisible()
    if (width < 700) await page.keyboard.press('Escape')
    await page.getByRole('main').getByRole('link', { name: 'Exercises' }).click()
    await expect(page).toHaveURL(/\/exercises$/)
  })
}

test('the key signatures sheet lists the 15 keys in order', async ({
  page,
}) => {
  await page.goto('/exercises/cheat-sheets/key-signatures')
  // each column's order, as the learner would say it
  await expect(page.getByText('Order of sharps: F C G D A E B')).toBeAttached()
  await expect(page.getByText('Order of flats: B E A D G C F')).toBeAttached()
  await expect(keyCards(page)).toHaveCount(15)
  // reading order: C, the sharp keys 1–7, the flat keys 1–7
  expect(
    await keyCards(page).evaluateAll((cards) =>
      cards.map((c) => c.getAttribute('aria-label')),
    ),
  ).toEqual(KEY_SIGNATURES.map((k) => k.spoken))
  await expect(keyCards(page).nth(2)).toHaveAccessibleName(
    'D major, B minor, 2 sharps: F sharp, C sharp. Press to hear the chords.',
  )
  await expect(keyCards(page).nth(5)).toContainText(
    'Sounds the same as C♭ major',
  )
  // a row pairs the keys with the same number: the cards share its height
  const g = await keyCards(page).nth(1).boundingBox()
  const f = await keyCards(page).nth(8).boundingBox()
  expect(f!.y).toBe(g!.y)
  expect(f!.height).toBe(g!.height)
  // each card engraves its grand staff
  await expect(keyCards(page).first().locator('svg')).not.toHaveCount(0, {
    timeout: 30_000,
  })
  // an unknown sheet goes back to Exercises
  await page.goto('/exercises/cheat-sheets/nope')
  await expect(page).toHaveURL(/\/exercises$/)
})

test('pressing a key plays its chords and lights the names in turn', async ({
  page,
}) => {
  const sounds = await countSounds(page)
  await page.goto('/exercises/cheat-sheets/key-signatures')
  // the piano loads when the sheet opens
  await expect
    .poll(
      async () => {
        const s = await sounds()
        return s.decoded > 0 && s.decoding === 0
      },
      { timeout: 60_000 },
    )
    .toBe(true)
  const before = (await sounds()).started
  const d = keyCards(page).nth(2)
  const lit = d.locator('[data-lit]')
  await d.focus()
  await page.keyboard.press('Enter')
  await expect(lit).toHaveText('D major')
  await expect(lit).toHaveText('B minor')
  await expect(lit).toHaveCount(0)
  // three notes a chord, the major then the minor
  await expect
    .poll(async () => (await sounds()).started)
    .toBeGreaterThanOrEqual(before + 6)
})

test('with Sound off the names still light, silently', async ({ page }) => {
  await page.addInitScript(() =>
    localStorage.setItem('preferences.noteSounds', 'false'),
  )
  const sounds = await countSounds(page)
  await page.goto('/exercises/cheat-sheets/key-signatures')
  const card = keyCards(page).first()
  await card.click()
  await expect(card.locator('[data-lit]')).toHaveText('C major')
  await expect(card.locator('[data-lit]')).toHaveText('A minor')
  await expect(card.locator('[data-lit]')).toHaveCount(0)
  expect((await sounds()).started).toBe(0)
})

// ---- circle of fifths ----------------------------------------------------

const circle = (page: Page) =>
  page.getByRole('listbox', { name: 'Circle of fifths' })
const panel = (page: Page) => page.getByTestId('selected-key')
// the display keyboard is inert: its keys are found by name, not role
const litKeys = (page: Page) =>
  panel(page)
    .locator('button[aria-label]')
    .evaluateAll((keys) =>
      keys
        .filter((k) => k.className.includes('piano-lit-right'))
        .map((k) => k.getAttribute('aria-label')),
    )

// presses the circle at a slice: its index clockwise from the top, at a
// radius in the circle's 400-unit drawing (majors 150, minors 86)
async function pressSlice(page: Page, index: number, radius: number) {
  const box = (await circle(page).boundingBox())!
  const angle = (index * 30 * Math.PI) / 180
  const scale = box.width / 400
  await page.mouse.click(
    box.x + box.width / 2 + radius * scale * Math.sin(angle),
    box.y + box.height / 2 - radius * scale * Math.cos(angle),
  )
}

async function pianoLoaded(page: Page, sounds: Awaited<ReturnType<typeof countSounds>>) {
  await expect
    .poll(
      async () => {
        const s = await sounds()
        return s.decoded > 0 && s.decoding === 0
      },
      { timeout: 30_000 },
    )
    .toBe(true)
}

for (const width of [1180, 390]) {
  test(`the circle of fifths card opens its sheet at ${width}px`, async ({
    page,
  }) => {
    await page.setViewportSize({ width, height: 900 })
    await page.goto('/exercises')
    const open = page
      .getByRole('list', { name: 'Keys and scales' })
      .filter({ visible: true })
      .getByRole('link', { name: 'Open Circle of fifths' })
    await expect(open).toContainText('How the keys relate, and their chords')
    await open.click()
    await expect(page).toHaveURL(/\/exercises\/cheat-sheets\/circle-of-fifths$/)
    await expect(
      page.getByRole('heading', { name: 'Circle of fifths', level: 1 }),
    ).toBeVisible()
    // C major, selected silently
    await expect(circle(page)).toHaveAttribute(
      'aria-activedescendant',
      'fifths-major-0',
    )
    await expect(panel(page).getByRole('heading')).toHaveText('C major')
    await expect(circle(page).getByRole('option')).toHaveCount(24)
    const box = (await circle(page).boundingBox())!
    expect(box.width).toBe(width === 390 ? 320 : 400)
    if (width === 390) {
      // centred, and nothing scrolls sideways
      expect(Math.round(box.x + box.width / 2)).toBe(195)
      expect(
        await page.evaluate(() => document.documentElement.scrollWidth),
      ).toBeLessThanOrEqual(390)
    }
  })
}

test('pressing a slice selects it, plays its chord and lights the piano', async ({
  page,
}) => {
  const sounds = await countSounds(page)
  await page.goto('/exercises/cheat-sheets/circle-of-fifths')
  await pianoLoaded(page, sounds)
  expect((await sounds()).started).toBe(0)

  await pressSlice(page, 1, 150)
  await expect(panel(page).getByRole('heading')).toHaveText('G major')
  await expect(panel(page)).toContainText('Relative minor: E minor')
  await expect(panel(page)).toContainText('1 sharp · F♯')
  await expect(panel(page)).toContainText('G · B · D')
  await expect(
    circle(page).getByRole('option', { selected: true }),
  ).toHaveAccessibleName('G major, 1 sharp, relative minor E minor: G, B, D')
  expect(await litKeys(page)).toEqual(['G3', 'B3', 'D4'])
  await expect.poll(async () => (await sounds()).started).toBe(3)

  // the inner ring: B♭ minor, voiced from B♭3
  await pressSlice(page, 7, 86)
  await expect(panel(page).getByRole('heading')).toHaveText('B♭ minor')
  await expect(panel(page)).toContainText('Relative major: D♭ major')
  await expect(panel(page)).toContainText('B♭ · D♭ · F')
  // white keys come first
  expect(await litKeys(page)).toEqual(['F4', 'A♯3', 'C♯4'])
  await expect.poll(async () => (await sounds()).started).toBe(6)
})

test('the keyboard moves around the circle and plays', async ({ page }) => {
  const sounds = await countSounds(page)
  await page.goto('/exercises/cheat-sheets/circle-of-fifths')
  await pianoLoaded(page, sounds)
  await circle(page).focus()
  const at = (id: string) =>
    expect(circle(page)).toHaveAttribute('aria-activedescendant', id)
  await page.keyboard.press('ArrowRight')
  await at('fifths-major-1')
  await page.keyboard.press('ArrowDown')
  await at('fifths-minor-1')
  await expect(panel(page).getByRole('heading')).toHaveText('E minor')
  await page.keyboard.press('ArrowLeft')
  await page.keyboard.press('ArrowLeft')
  await at('fifths-minor-11')
  await page.keyboard.press('ArrowUp')
  await at('fifths-major-11')
  await expect(panel(page).getByRole('heading')).toHaveText('F major')
  // moving is silent; Enter and Space play
  expect((await sounds()).started).toBe(0)
  await page.keyboard.press('Enter')
  await expect.poll(async () => (await sounds()).started).toBe(3)
  await page.keyboard.press(' ')
  await expect.poll(async () => (await sounds()).started).toBe(6)
})

test('the walk plays each key in turn, either way round, until stopped', async ({
  page,
}) => {
  await page.clock.install()
  const sounds = await countSounds(page)
  await page.goto('/exercises/cheat-sheets/circle-of-fifths')
  await pianoLoaded(page, sounds)
  const heading = panel(page).getByRole('heading')

  await page.getByRole('button', { name: 'Play majors' }).click()
  await expect(heading).toHaveText('C major')
  const stop = page.getByRole('button', { name: 'Stop' })
  await expect(stop).toBeVisible()
  await page.clock.runFor(2_000)
  await expect(heading).toHaveText('G major')
  await page.clock.runFor(2_000)
  await expect(heading).toHaveText('D major')
  await expect.poll(async () => (await sounds()).started).toBe(9)
  await stop.click()
  await expect(page.getByRole('button', { name: 'Play majors' })).toBeVisible()
  await page.clock.runFor(6_000)
  await expect(heading).toHaveText('D major')

  // anticlockwise through the minors, a chord every 3 s
  await page.getByRole('button', { name: 'Clockwise' }).click()
  await expect(
    page.getByRole('button', { name: 'Anticlockwise' }),
  ).toBeVisible()
  await page.getByRole('group', { name: 'Speed' }).getByRole('button', { name: 'Increase' }).click()
  await expect(page.getByRole('group', { name: 'Speed' })).toContainText('3 s a chord')
  await page.getByRole('button', { name: 'Play minors' }).click()
  await expect(heading).toHaveText('B minor')
  await page.clock.runFor(2_000)
  await expect(heading).toHaveText('B minor')
  await page.clock.runFor(1_000)
  await expect(heading).toHaveText('E minor')

  // leaving the page stops it
  await page.getByRole('main').getByRole('link', { name: 'Exercises' }).click()
  await expect(page).toHaveURL(/\/exercises$/)
  const played = (await sounds()).started
  await page.clock.runFor(9_000)
  expect((await sounds()).started).toBe(played)
})

// ---- chords and scales -------------------------------------------------

const CHORDS = '/exercises/cheat-sheets/chords-and-scales'
const view = (page: Page) => page.getByTestId('chart-view')
// the keyboard is a picture inside the view, so its keys are found by label
const pianoKey = (page: Page, id: string) =>
  view(page).locator(`[aria-label="${id.replace('#', '♯')}"]`)
// the lit keys, low to high
const chartLitKeys = (page: Page) =>
  view(page)
    .locator('button[class*="piano-lit"]')
    .evaluateAll((keys) =>
      keys
        .map(
          (k) =>
            [
              k.getAttribute('aria-label')!,
              k.getBoundingClientRect().x,
            ] as const,
        )
        .sort((a, b) => a[1] - b[1])
        .map(([id]) => id),
    )
const choose = (page: Page, group: string, name: string) =>
  page
    .getByRole('radiogroup', { name: group, exact: true })
    .getByRole('radio', { name, exact: true })
    .click()
const sheetName = (page: Page) => page.getByRole('heading', { level: 2 })

for (const width of [1180, 390]) {
  test(`the chords and scales card opens its sheet at ${width}px`, async ({
    page,
  }) => {
    await page.setViewportSize({ width, height: 900 })
    await page.goto('/exercises')
    const open = page
      .getByRole('list', { name: 'Keys and scales' })
      .filter({ visible: true })
      .getByRole('link', { name: 'Open Chords and scales' })
    await expect(open).toContainText('Any key, with fingering')
    await open.click()
    await expect(page).toHaveURL(/\/cheat-sheets\/chords-and-scales$/)
    await expect(
      page.getByRole('heading', { name: 'Chords and scales', level: 1 }),
    ).toBeVisible()
    // the right hand's fingering shows from the start
    await expect(sheetName(page)).toHaveText('C major · right hand')
    await expect.poll(() => chartLitKeys(page)).toEqual(['C4', 'E4', 'G4'])
    // nothing runs off the side of the page
    expect(
      await page.evaluate(
        () => document.documentElement.scrollWidth <= window.innerWidth,
      ),
    ).toBe(true)
    // the controls sit beside the panel on desktop, under it on phone
    const panel = (await view(page).boundingBox())!
    const keys = (await page
      .getByRole('radiogroup', { name: 'Key' })
      .boundingBox())!
    if (width === 390) expect(keys.y).toBeGreaterThan(panel.y + panel.height)
    else expect(keys.x).toBeGreaterThan(panel.x + panel.width)
  })
}

test('key, type and hand change the lit keys and fingers', async ({ page }) => {
  await page.goto(CHORDS)
  await choose(page, 'Hand', 'Off')
  await choose(page, 'Key', 'E flat or D sharp')
  await expect(sheetName(page)).toHaveText('E♭ major')
  expect(await chartLitKeys(page)).toEqual(['D♯4', 'G4', 'A♯4'])
  await choose(page, 'Chord type', '7th')
  await expect(sheetName(page)).toHaveText('E♭ seventh')
  expect(await chartLitKeys(page)).toEqual(['D♯4', 'G4', 'A♯4', 'C♯5'])
  // no fingers until a hand is chosen
  await expect(pianoKey(page, 'D#4')).toHaveText('')
  await choose(page, 'Hand', 'Right')
  await expect(sheetName(page)).toHaveText('E♭ seventh · right hand')
  await expect(pianoKey(page, 'D#4')).toHaveText('1')
  await expect(pianoKey(page, 'C#5')).toHaveText('5')
  // the left hand lights its keys in its own colour
  await choose(page, 'Hand', 'Left')
  await expect(pianoKey(page, 'D#4')).toHaveText('5')
  await expect(pianoKey(page, 'D#4')).toHaveClass(/piano-lit-left/)
  // roots F to B use the window from F4
  await choose(page, 'Key', 'G')
  await expect(pianoKey(page, 'F4')).toBeAttached()
  await expect(pianoKey(page, 'C4')).toHaveCount(0)
})

test('Scale shows the run with its fingering, and falls back to Major', async ({
  page,
}) => {
  await page.goto(CHORDS)
  await choose(page, 'Chord type', 'Dim')
  await choose(page, 'What to see', 'Scale')
  await expect(sheetName(page)).toHaveText('C major scale · right hand')
  await expect(
    page.getByRole('radio', { name: 'Major', exact: true }),
  ).toBeChecked()
  // a scale has only major and minor
  await expect(page.getByRole('radio', { name: 'Dim' })).toHaveCount(0)
  await choose(page, 'Key', 'G')
  await choose(page, 'Hand', 'Right')
  await expect(sheetName(page)).toHaveText('G major scale · right hand')
  expect(await chartLitKeys(page)).toEqual([
    'G4',
    'A4',
    'B4',
    'C5',
    'D5',
    'E5',
    'F♯5',
    'G5',
  ])
  await expect(pianoKey(page, 'F#5')).toHaveText('4')
  // the thumb tucks under onto C, marked on its finger
  await expect(pianoKey(page, 'C5').locator('.ring-2')).toHaveText('1')
})

test('Degrees shows the key’s seven chords and selects one', async ({
  page,
}) => {
  await page.goto(CHORDS)
  await choose(page, 'What to see', 'Degrees')
  const degrees = page.getByRole('radiogroup', { name: 'Degree' })
  expect(
    await degrees
      .getByRole('radio')
      .evaluateAll((cards) => cards.map((c) => c.getAttribute('aria-label'))),
  ).toEqual([
    'I, C',
    'ii, D minor',
    'iii, E minor',
    'IV, F',
    'V, G',
    'vi, A minor',
    'vii diminished, B diminished',
  ])
  await expect(page.getByRole('radiogroup', { name: 'Hand' })).toHaveCount(0)
  await expect(degrees.getByRole('radio').first()).toBeChecked()
  await degrees.getByRole('radio', { name: 'V, G' }).click()
  await expect(sheetName(page)).toHaveText(
    'C major · V · G major, the dominant',
  )
  expect(await chartLitKeys(page)).toEqual(['G4', 'B4', 'D5'])
  await choose(page, 'Key', 'D')
  await expect(degrees.getByRole('radio', { name: 'V, A' })).toBeChecked()
  expect(await chartLitKeys(page)).toEqual(['A4', 'C♯5', 'E5'])
})

for (const width of [1180, 390]) {
  test(`a long name grows only the heading over the panel at ${width}px`, async ({
    page,
  }) => {
    await page.setViewportSize({ width, height: 900 })
    await page.goto(CHORDS)
    await choose(page, 'What to see', 'Degrees')
    const panel = page.getByTestId('chart-panel')
    const toggle = page.getByRole('radiogroup', { name: 'Show on' })
    // the view's place inside the panel, and the toggle's span of it
    const layout = async () => {
      const p = (await panel.boundingBox())!
      const t = (await toggle.boundingBox())!
      const v = (await view(page).boundingBox())!
      return {
        toggle: [t.y - p.y, t.height],
        view: [v.y - p.y, v.height],
        heading: (await sheetName(page).boundingBox())!.height,
        spare: p.width - t.width,
      }
    }
    const short = await layout()
    await page
      .getByRole('radiogroup', { name: 'Degree' })
      .getByRole('radio', { name: 'vii diminished, B diminished' })
      .click()
    await expect(sheetName(page)).toHaveText(
      'C major · vii° · B diminished, the leading tone',
    )
    const long = await layout()
    expect(long.toggle).toEqual(short.toggle)
    expect(long.view).toEqual(short.view)
    if (width === 390) expect(long.heading).toBeGreaterThan(short.heading)
    // the toggle spans the panel inside its padding, 40px tall
    expect(short.spare).toBeLessThanOrEqual(40)
    expect(short.toggle[1]).toBe(40)
  })
}

test('Staff shows the chord block then broken, and the scale as a run', async ({
  page,
}) => {
  await page.goto(CHORDS)
  await choose(page, 'Show on', 'Staff')
  const chord = page.getByRole('img', { name: 'C4 E4 G4' })
  await expect(chord.locator('.note')).toHaveCount(6, { timeout: 30_000 })
  await expect(view(page)).toContainText('block')
  await expect(view(page)).toContainText('broken')
  await choose(page, 'What to see', 'Scale')
  await choose(page, 'Hand', 'Right')
  const run = page.getByRole('img', { name: 'C4 D4 E4 F4 G4 A4 B4 C5' })
  await expect(run.locator('.note')).toHaveCount(8, { timeout: 30_000 })
  // the fingers over the notes
  await expect(view(page).locator('[data-finger]')).toHaveText([
    '1',
    '2',
    '3',
    '1',
    '2',
    '3',
    '4',
    '5',
  ])
})

test('pressing the view plays a chord block then broken, a scale up', async ({
  page,
}) => {
  const sounds = await countSounds(page)
  await page.goto(CHORDS)
  await expect
    .poll(
      async () => {
        const s = await sounds()
        return s.decoded > 0 && s.decoding === 0
      },
      { timeout: 30_000 },
    )
    .toBe(true)
  let before = (await sounds()).started
  await page.getByRole('button', { name: 'Play C major' }).click()
  // three notes together, then the three one by one
  await expect
    .poll(async () => (await sounds()).started)
    .toBeGreaterThanOrEqual(before + 6)
  await choose(page, 'What to see', 'Scale')
  before = (await sounds()).started
  await page.getByRole('button', { name: 'Play C major scale' }).press('Enter')
  await expect
    .poll(async () => (await sounds()).started)
    .toBeGreaterThanOrEqual(before + 8)
})

test('with Sound off the view plays nothing', async ({ page }) => {
  await page.addInitScript(() =>
    localStorage.setItem('preferences.noteSounds', 'false'),
  )
  await page.clock.install()
  const sounds = await countSounds(page)
  await page.goto(CHORDS)
  await page.getByRole('button', { name: 'Play C major' }).click()
  await page.clock.runFor(3000)
  expect((await sounds()).started).toBe(0)
})

test.describe('on a phone held sideways', () => {
  test.use({ viewport: { width: 844, height: 390 }, hasTouch: true, isMobile: true })

  test('the circle is on the left, whole, and the key on the right', async ({ page }) => {
    await page.goto('/exercises/cheat-sheets/circle-of-fifths')
    const circle = (await page.getByRole('listbox', { name: 'Circle of fifths' }).boundingBox())!
    const key = (await page.getByTestId('selected-key').boundingBox())!
    expect(circle.x + circle.width).toBeLessThan(key.x)
    expect(circle.height).toBeGreaterThan(280)
    expect(circle.y + circle.height).toBeLessThanOrEqual(390)
    expect(key.y + key.height).toBeLessThanOrEqual(390)
  })
})
