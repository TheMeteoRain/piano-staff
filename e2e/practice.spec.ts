import { writeFileSync } from 'node:fs'
import type { Locator } from '@playwright/test'
import { expect, test, type Page } from './test'
import { countSounds } from './fake-midi'
import {
  PIECES,
  openFromLibrary,
  player,
  tile,
  openPiece,
  openPieceToPlay,
  storedPieces,
} from './pieces'
import { expectNoMusicalBars } from './wording'

const playheadX = (page: Page) =>
  page
    .getByTestId('playhead')
    .evaluate((el) => new DOMMatrix(getComputedStyle(el).transform).m41)

// engraving and loading the piano samples take a while on a cold start
test.describe.configure({ timeout: 120_000 })
// every test starts with the stored pieces in the library
test.use(storedPieces)

// the controls leave while the music plays; moving the mouse brings them back
const reveal = (page: Page) => page.mouse.move(400 + Math.random() * 200, 400)

/** Clicks a control that hides while the music plays. The controls hide again
 * after 3 s, which a slow machine can need for the click, so they are shown
 * again until it lands. */
const clickShown = (page: Page, control: Locator) =>
  expect(async () => {
    await reveal(page)
    await control.click({ timeout: 3_000 })
  }).toPass()
const pause = (page: Page) =>
  clickShown(page, page.getByRole('button', { name: 'Pause' }))

/** Waits until `read` gives the same value twice in a row (the layout has
 * settled) and returns it. */
async function settled(read: () => Promise<number>) {
  let last = NaN
  await expect
    .poll(
      async () => {
        // NaN, never the same, while the element is away being redrawn
        const now = await read().catch(() => NaN)
        const same = now === last
        last = now
        return same
      },
      { intervals: [150] },
    )
    .toBe(true)
  return last
}

/** Waits until the sheet is engraved for its size and layout. */
const laidOut = (page: Page) =>
  expect(page.getByTestId('score')).toHaveAttribute('aria-busy', 'false')

const bar = async (page: Page) =>
  Number(await page.getByTestId('progress').getAttribute('aria-valuenow'))

test('opens a piece from the library and shows its sheet', async ({ page }) => {
  await openPiece(page)
  await expect(page.getByRole('heading', { level: 1 })).toContainText(
    'Scheiden und Meiden',
  )
  await expect(page.getByTestId('bar-readout')).toContainText('Measure 1 of')
  await expect(page.getByTestId('playhead')).toBeVisible()
})

test('plays and pauses, the playhead following the music', async ({ page }) => {
  await openPieceToPlay(page)
  const start = await playheadX(page)
  await page.getByTestId('play').click()
  await expect
    .poll(() => playheadX(page), { timeout: 15_000 })
    .toBeGreaterThan(start + 20)
  await pause(page)
  const paused = await playheadX(page)
  // still there a few frames later
  await page.evaluate(
    () => new Promise((r) => requestAnimationFrame(() => setTimeout(r, 300))),
  )
  expect(await playheadX(page)).toBe(paused)
})

// as an iPad does to an app left open for a long time
test('plays again after the system has stopped the sound for good', async ({ page }) => {
  await page.addInitScript(() => {
    const Real = window.AudioContext
    const made: AudioContext[] = []
    Object.assign(window, { made })
    window.AudioContext = class extends Real {
      constructor(options?: AudioContextOptions) {
        super(options)
        made.push(this)
      }
    }
  })
  await openPieceToPlay(page)
  const start = await playheadX(page)
  await page.getByTestId('play').click()
  await expect.poll(() => playheadX(page), { timeout: 15_000 }).toBeGreaterThan(start + 20)
  await pause(page)
  await page.evaluate(async () => {
    for (const context of (window as unknown as { made: AudioContext[] }).made) {
      await context.suspend()
      context.resume = () => new Promise(() => {})
    }
  })
  const stopped = await playheadX(page)
  await page.getByTestId('play').click()
  await expect
    .poll(() => playheadX(page), { timeout: 15_000 })
    .toBeGreaterThan(stopped + 20)
})

test('records the time played on Progress', async ({ page }) => {
  await page.clock.install()
  await openPieceToPlay(page)
  await page.getByTestId('play').click()
  await expect(page.getByTestId('play')).toHaveAccessibleName('Pause')
  // four seconds of practice on the page's clock
  await page.clock.fastForward(4_000)
  await pause(page)
  // the record is saved once the Library shows the piece practised
  await clickShown(page, page.getByRole('button', { name: 'Library' }))
  await expect(page.getByText(/practised today/)).toBeVisible()
  await page.goto('/progress')
  const time = page.getByTestId('piece-time')
  await expect(time).toHaveText(/^\d+ s$/)
  expect(parseInt((await time.textContent())!)).toBeGreaterThanOrEqual(3)
  await expect(page.getByText(/practised on 1 day/)).toBeVisible()
})

test('a reload while the music plays keeps the time played so far', async ({ page }) => {
  await page.clock.install()
  await openPieceToPlay(page)
  await page.getByTestId('play').click()
  await expect(page.getByTestId('play')).toHaveAccessibleName('Pause')
  // it is saved every 15 s from when the score opened, however long before
  // playing that was: a jump past 15 s always saves, at its end
  await page.clock.fastForward(16_000)
  await page.waitForTimeout(300)
  await page.goto('/progress')
  const time = page.getByTestId('piece-time')
  await expect(time).toHaveText(/^\d+ s$/)
  expect(parseInt((await time.textContent())!)).toBeGreaterThanOrEqual(15)
})

test('a tool’s button pressed again closes its panel', async ({ page }) => {
  await openPieceToPlay(page)
  const panel = page.locator('[data-reka-popper-content-wrapper]')
  for (const tool of ['loop', 'tempo', 'hands', 'metronome']) {
    await page.getByTestId(`tool-${tool}`).click()
    await expect(panel).toBeVisible()
    await page.getByTestId(`tool-${tool}`).click()
    // closed, and it stays closed
    await expect(panel).toHaveCount(0)
    await page.waitForTimeout(200)
    await expect(panel).toHaveCount(0)
  }
  // from one tool straight to another
  await page.getByTestId('tool-loop').click()
  await page.getByTestId('tool-hands').click()
  await expect(
    page.getByRole('radiogroup', { name: 'Hear' }).getByRole('radio'),
  ).toHaveText(['Left', 'Both', 'Right'])
})

test('loops between measures', async ({ page }) => {
  await openPieceToPlay(page)
  await page.getByTestId('tool-loop').click()
  await page
    .getByRole('group', { name: 'End measure' })
    .getByLabel('Decrease')
    .click()
  await page
    .getByRole('group', { name: 'End measure' })
    .getByLabel('Decrease')
    .click()
  // bars 1–2
  await page.getByLabel('Loop these measures').click()
  await expect(page.getByTestId('loop-label')).toHaveText('1–2')
  // the sheet, its controls and the loop tool say measure, never bar
  await expectNoMusicalBars(page)
  await page.keyboard.press('Escape')
  await page.getByTestId('play').click()
  // with the controls gone, a pill says the loop is on and how to stop it
  await page.mouse.move(5, 5)
  await expect(page.getByTestId('looping')).toHaveText(
    /Looping measures 1–2\s*L\s*stops the loop/,
  )
  await pause(page)
  await page.getByTestId('play').click()
  // every frame, the playhead stays in bars 1–2 and goes from bar 2 back to
  // bar 1 (sampled in the page, from the first frame after play)
  const seen = await page.evaluate(
    () =>
      new Promise<number[]>((resolve) => {
        const bars: number[] = []
        const progress = document.querySelector('[data-testid="progress"]')!
        const sample = () => {
          bars.push(Number(progress.getAttribute('aria-valuenow')))
          const wrapped = bars.at(-2) === 2 && bars.at(-1) === 1
          if (wrapped || bars.length > 3000) resolve(bars)
          else requestAnimationFrame(sample)
        }
        sample()
      }),
  )
  expect(seen.slice(-2)).toEqual([2, 1])
  expect(Math.max(...seen)).toBe(2)
})

test('the shortcuts act whatever control was used last', async ({ page }) => {
  await openPieceToPlay(page)
  // the last control touched: the timeline, which has arrow keys of its own
  const line = (await page.getByTestId('timeline').boundingBox())!
  await page.mouse.click(line.x + 2, line.y + line.height / 2)
  await expect(page.getByTestId('timeline')).toBeFocused()

  await page.keyboard.press('ArrowRight')
  await page.keyboard.press('ArrowRight')
  await expect.poll(() => bar(page)).toBe(3)
  await page.keyboard.press('ArrowLeft')
  await expect.poll(() => bar(page)).toBe(2)
  await page.keyboard.press('r')
  await expect.poll(() => bar(page)).toBe(1)

  const tempo = page.getByTestId('tool-tempo')
  const value = async () =>
    Number((await tempo.textContent())!.replace(/\D+/g, ' ').trim())
  const before = await value()
  await page.keyboard.press('ArrowDown')
  await expect.poll(value).toBeLessThan(before)
  await page.keyboard.press('ArrowUp')
  await expect.poll(value).toBe(before)

  const sound = page.getByRole('button', { name: 'App sound' })
  await page.keyboard.press('s')
  await expect(sound).toHaveAttribute('aria-pressed', 'false')
  await page.keyboard.press('s')
  await expect(sound).toHaveAttribute('aria-pressed', 'true')

  // Space plays and pauses even with a button focused
  await page.getByRole('button', { name: 'Next measure' }).focus()
  await page.keyboard.press(' ')
  await expect(page.getByTestId('play')).toHaveAccessibleName('Pause')
  await page.keyboard.press(' ')
  await expect(page.getByTestId('play')).toHaveAccessibleName('Play')
  // the focused Next measure button never acted on it
  await expect.poll(() => bar(page)).toBeLessThanOrEqual(2)

  // with the playhead focused, Space still plays and pauses, and the music
  // doesn't scroll
  await page.getByTestId('playhead').focus()
  const top = () => page.getByTestId('score').evaluate((el) => el.scrollTop)
  const scrolled = await top()
  await page.keyboard.press(' ')
  await expect(page.getByTestId('play')).toHaveAccessibleName('Pause')
  await page.keyboard.press(' ')
  await expect(page.getByTestId('play')).toHaveAccessibleName('Play')
  expect(await top()).toBe(scrolled)
})

test('a shortcut presses its control and names what it did', async ({
  page,
}) => {
  await openPieceToPlay(page)
  const pill = page.getByTestId('shortcut-pill')
  const said = page.getByTestId('shortcut-status')
  const next = page.getByRole('button', { name: 'Next measure' })

  // the control shows the press while the key is down, as a click would
  // what it did is told for a moment only, so the test listens from the start
  const told = Promise.all([
    expect(pill).toHaveText('Measure 2'),
    expect(said).toHaveText('Measure 2'),
  ])
  await page.keyboard.down('ArrowRight')
  await told
  await expect(next).toHaveAttribute('data-pressed', 'true')
  await expect
    .poll(() => next.evaluate((el) => getComputedStyle(el).scale))
    .toBe('0.92')
  await page.keyboard.up('ArrowRight')
  await expect(next).not.toHaveAttribute('data-pressed')

  // each shortcut replaces the last one's pill
  await page.keyboard.down('ArrowDown')
  await expect(page.getByTestId('tool-tempo')).toHaveAttribute(
    'data-pressed',
    'true',
  )
  await page.keyboard.up('ArrowDown')
  // the beat unit is drawn; its name is what the page's text says
  await Promise.all([
    expect(pill).toHaveText(/Tempo 95% · quarter = 76$/),
    expect(said).toHaveText('Tempo 95%, 76 quarter notes per minute'),
  ])
  await page.keyboard.press('s')
  await expect(pill).toHaveText('Sound off')
  await page.keyboard.press('l')
  await expect(pill).toHaveText(/Loop \d+–\d+$/)
  await page.keyboard.press('r')
  await expect(pill).toHaveText('Back to the loop start')
  await page.keyboard.press('l')
  await expect(pill).toHaveText('Loop off')
  await page.keyboard.press('r')
  await expect(pill).toHaveText('Back to measure 1')
  await expect(pill).toHaveCount(1)
  await page.keyboard.press(' ')
  await expect(pill).toHaveText('Playing')
  await page.keyboard.press(' ')
  await expect(pill).toHaveText('Paused')
  await expect(pill).toHaveCount(0)

  // a click answers on the control itself
  await next.click()
  await page.waitForTimeout(300)
  await expect(pill).toHaveCount(0)

  // the focused timeline announces its own value; the pill stays quiet
  const line = (await page.getByTestId('timeline').boundingBox())!
  await page.mouse.click(line.x + 2, line.y + line.height / 2)
  await page.keyboard.press('ArrowRight')
  await expect(pill).toHaveText('Measure 2')
  await expect(said).toHaveText('')
})

test("counts the tempo in the score's beat unit: dotted quarters in 6/8", async ({
  page,
}, testInfo) => {
  // four bars of 6/8 marked "♩. = 51"
  const bar = (n: number) =>
    `<measure number="${n}">${n === 1 ? '<attributes><divisions>2</divisions><key><fifths>0</fifths></key><time><beats>6</beats><beat-type>8</beat-type></time><clef><sign>G</sign><line>2</line></clef></attributes><direction placement="above"><direction-type><metronome><beat-unit>quarter</beat-unit><beat-unit-dot/><per-minute>51</per-minute></metronome></direction-type><sound tempo="76.5"/></direction>' : ''}<note><pitch><step>C</step><octave>5</octave></pitch><duration>3</duration><type>quarter</type><dot/></note><note><pitch><step>G</step><octave>4</octave></pitch><duration>3</duration><type>quarter</type><dot/></note></measure>`
  const file = testInfo.outputPath('barcarolle.musicxml')
  writeFileSync(
    file,
    `<?xml version="1.0"?><score-partwise version="3.1"><work><work-title>Barcarolle</work-title></work><part-list><score-part id="P1"><part-name>Piano</part-name></score-part></part-list><part id="P1">${[1, 2, 3, 4].map(bar).join('')}</part></score-partwise>`,
  )
  await openPiece(page, file)
  const tempo = page.getByTestId('tool-tempo')
  // the tool shows the number alone
  await expect(tempo).toHaveText(/Tempo\s*51$/)
  await page.keyboard.press('ArrowDown')
  const pill = page.getByTestId('shortcut-pill')
  await expect(pill).toHaveText(/Tempo 95% · dotted quarter = 48$/)
  await expect(pill.getByTestId('beat-unit')).toHaveAttribute(
    'data-quarters',
    '1.5',
  )
  await expect(page.getByTestId('shortcut-status')).toHaveText(
    'Tempo 95%, 48 dotted quarter notes per minute',
  )
  await tempo.click()
  const panel = page.getByRole('dialog')
  await expect(panel.getByText('dotted quarter per minute')).toBeVisible()
  await expect(page.getByTestId('tempo-value')).toHaveText('48')
  await expect(panel.getByText('95% of dotted quarter = 51')).toBeVisible()
})

test('with reduced motion a shortcut names what it did and still dips', async ({
  page,
}) => {
  await page.emulateMedia({ reducedMotion: 'reduce' })
  await openPiece(page)
  const next = page.getByRole('button', { name: 'Next measure' })
  await page.keyboard.down('ArrowRight')
  await expect(next).toHaveAttribute('data-pressed', 'true')
  await expect(page.getByTestId('shortcut-pill')).toHaveText('Measure 2')
  // motion is always on: the press dips like every other press
  await expect
    .poll(() => next.evaluate((el) => getComputedStyle(el).scale))
    .toBe('0.92')
  await page.keyboard.up('ArrowRight')
})

test('changes the tempo and mutes a hand', async ({ page }) => {
  await openPiece(page)
  const tempo = page.getByTestId('tool-tempo')
  const before = Number(
    (await tempo.textContent())!.replace(/\D+/g, ' ').trim(),
  )
  await tempo.click()
  await page.getByRole('button', { name: 'Slower' }).click()
  await page.getByRole('button', { name: 'Slower' }).click()
  await expect(page.getByText('90% of')).toBeVisible()
  await expect(tempo).not.toContainText(String(before))
  await page.keyboard.press('Escape')

  // both hands read the same at every width
  const hands = page.getByTestId('tool-hands').filter({ visible: true })
  await expect(hands).toContainText('RH + LH')
  await page.setViewportSize({ width: 390, height: 844 })
  await expect(hands).toContainText('RH + LH')
  await page.setViewportSize({ width: 1180, height: 820 })

  await page.getByTestId('tool-hands').click()
  await expect(page.getByText('Hear', { exact: true })).toBeVisible()
  await page.getByRole('radio', { name: 'Left' }).click()
  await expect(page.getByTestId('tool-hands')).toContainText('LH only')
  // the right hand's staff (staff 2) fades; the left hand's stays
  await expect(
    page.locator('.score-page g.staff[data-n="2"]').first(),
  ).toHaveCSS('opacity', '0.3')
  await expect(
    page.locator('.score-page g.staff[data-n="3"]').first(),
  ).toHaveCSS('opacity', '1')
})

test('switches to falling notes and back', async ({ page }) => {
  await openPieceToPlay(page)
  await page.getByRole('radio', { name: 'Falling notes' }).click()
  await expect(page.getByTestId('falling-notes')).toBeVisible()
  await expect(
    page.getByText('Press Space or click Play to start'),
  ).toBeVisible()
  // the lane runs to the top edge of its panel; the keyboard names its Cs
  const falling = page.getByTestId('falling-notes')
  const panel = await falling.locator('..').boundingBox()
  expect((await falling.boundingBox())!.y).toBe(panel!.y)
  await expect(falling.getByText('C4', { exact: true })).toBeVisible()
  // the same practice: keys light up as the music plays
  await page.getByTestId('play').click()
  await expect
    .poll(
      () =>
        page
          .getByTestId('falling-notes')
          .locator('button[class*="piano-lit"]')
          .count(),
      { timeout: 20_000 },
    )
    .toBeGreaterThan(0)
  await clickShown(page, page.getByRole('radio', { name: 'Sheet' }))
  await expect(page.getByTestId('falling-notes')).toHaveCount(0)
  await expect(page.locator('.score-page svg').first()).toBeVisible()
})

// every beat count the lead-in pill shows, in order, as it shows them
const watchLeadIn = (page: Page) =>
  page.evaluate(() => {
    const seen: string[] = []
    ;(window as unknown as { leadIn: string[] }).leadIn = seen
    new MutationObserver(() => {
      const text = document.querySelector(
        '[data-testid="lead-in-beats"]',
      )?.textContent
      if (text && seen.at(-1) !== text) seen.push(text)
      if (!text && seen.length && seen.at(-1) !== '-') seen.push('-')
    }).observe(document.body, {
      subtree: true,
      childList: true,
      characterData: true,
    })
  })
const leadInSeen = (page: Page) =>
  page.evaluate(() => (window as unknown as { leadIn: string[] }).leadIn)

/** The beats shown before a measure of three: 3, 2, 1. WebKit on GitHub draws
 * without a graphics card, some frames more than a beat apart, and never shows
 * the beats between: there they only have to go down. */
function expectCountdown(shown: string[], browserName: string) {
  if (browserName === 'chromium') return expect(shown).toEqual(['3', '2', '1'])
  expect(shown.join('')).toMatch(/^3?2?1?$/)
  expect(shown).not.toEqual([])
}

test('falling notes count in one empty measure from the start', async ({
  page,
  browserName,
}) => {
  await openPieceToPlay(page)
  await page.getByRole('radio', { name: 'Falling notes' }).click()
  await watchLeadIn(page)
  await page.getByTestId('play').click()
  const pill = page.getByTestId('lead-in')
  await expect(pill).toBeVisible()
  await expect(pill).toContainText('Get ready ·')
  // the timeline holds at the start meanwhile
  expect(await bar(page)).toBe(1)
  await expect(pill).toHaveCount(0, { timeout: 10_000 })
  // the beats counted down to 1, then the pill went
  expectCountdown((await leadInSeen(page)).filter((t) => t !== '-'), browserName)

  // a resume plays on at once
  await pause(page)
  await page.getByTestId('play').click()
  await page.waitForTimeout(300)
  await expect(pill).toHaveCount(0)

  // a restart to the start counts in again
  await page.keyboard.press('r')
  await expect(pill).toBeVisible()
})

test('with Countdown after a pause on, a resume counts in one measure', async ({
  page,
  browserName,
}) => {
  await page.goto('/settings')
  await page.getByRole('switch', { name: 'Countdown after a pause' }).click()
  await openPieceToPlay(page)
  await page.getByRole('radio', { name: 'Falling notes' }).click()
  await page.getByTestId('play').click()
  const pill = page.getByTestId('lead-in')
  await expect(pill).toBeVisible()
  await expect(pill).toHaveCount(0, { timeout: 10_000 })
  await expect.poll(() => bar(page), { timeout: 15_000 }).toBeGreaterThan(1)
  await pause(page)
  const paused = await bar(page)

  await watchLeadIn(page)
  await page.getByTestId('play').click()
  await expect(pill).toBeVisible()
  await expect(pill).toContainText('Get ready ·')
  // the timeline holds where it paused meanwhile
  expect(await bar(page)).toBe(paused)
  await expect(pill).toHaveCount(0, { timeout: 10_000 })
  expectCountdown((await leadInSeen(page)).filter((t) => t !== '-'), browserName)
})

for (const view of ['Sheet', 'Falling notes'])
  test(`an empty measure comes before every round of a loop: ${view}`, async ({
    page,
    browserName,
  }) => {
    await openPieceToPlay(page)
    await drag(page, await barPoint(page, 2), await barPoint(page, 3))
    await page.mouse.up()
    await page.getByTestId('tool-loop').click()
    await page.getByRole('switch', { name: 'Empty measure first' }).click()
    await page.keyboard.press('Escape')
    await page.getByRole('radio', { name: view }).click()
    await watchLeadIn(page)
    await page.getByTestId('play').click()
    // two for a moment, as the controls come or go
    const pill = page.getByTestId('lead-in').first()
    await expect(pill).toContainText('Get ready ·')
    // two rounds, each counted down to 1 before the loop starts
    await expect
      .poll(async () => (await leadInSeen(page)).filter((t) => t === '-').length, {
        timeout: 30_000,
      })
      .toBeGreaterThan(1)
    const rounds = (await leadInSeen(page)).join('').split('-')
    for (const round of rounds.slice(0, 2)) expectCountdown([...round], browserName)
    // paused in the empty measure, it stays there and goes on from there
    await page.keyboard.press('r')
    await expect(pill).toBeVisible()
    await page.keyboard.press('Space')
    await expect(page.getByTestId('play')).toHaveAccessibleName('Play')
    await expect(pill).toBeVisible()
    expect(await bar(page)).toBe(2)
    // back to the start is the empty measure's start
    await page.keyboard.press('r')
    await expect(page.getByTestId('lead-in-beats').first()).toHaveText('3')
    await page.keyboard.press('Space')
    await expect(pill).toHaveCount(0, { timeout: 10_000 })
    // the choice is there next time
    await page.reload()
    await page.getByTestId('tool-loop').click()
    await expect(
      page.getByRole('switch', { name: 'Empty measure first' }),
    ).toBeChecked()
  })

test('a loop going back to the start has no lead-in', async ({ page }) => {
  await openPieceToPlay(page)
  await drag(page, await barPoint(page, 1), await barPoint(page, 2))
  await page.mouse.up()
  await expect(page.getByTestId('loop-label')).toHaveText('1–2')
  await page.getByRole('radio', { name: 'Falling notes' }).click()
  await watchLeadIn(page)
  await page.getByTestId('play').click()
  await expect(page.getByTestId('lead-in')).toBeVisible()
  await expect(page.getByTestId('lead-in')).toHaveCount(0, { timeout: 10_000 })
  // round the loop, back from measure 2 to 1 (sampled every frame, as in
  // 'loops between measures')
  const wrapped = await page.evaluate(
    () =>
      new Promise<boolean>((resolve) => {
        const bars: number[] = []
        const progress = document.querySelector('[data-testid="progress"]')!
        const sample = () => {
          bars.push(Number(progress.getAttribute('aria-valuenow')))
          if (bars.at(-2) === 2 && bars.at(-1) === 1) resolve(true)
          else if (bars.length > 3000) resolve(false)
          else requestAnimationFrame(sample)
        }
        sample()
      }),
  )
  expect(wrapped).toBe(true)
  await page.waitForTimeout(500)
  expect((await leadInSeen(page)).at(-1)).toBe('-')
  expect((await leadInSeen(page)).filter((t) => t === '-')).toHaveLength(1)
})

test('the sheet view plays from the start with no lead-in', async ({
  page,
}) => {
  await openPieceToPlay(page)
  await page.getByTestId('play').click()
  // in the falling view at once: the piece is already playing, no count-in
  await clickShown(page, page.getByRole('radio', { name: 'Falling notes' }))
  await expect(page.getByTestId('falling-notes')).toBeVisible()
  await expect(page.getByTestId('lead-in')).toHaveCount(0)
})

interface FakeMidi {
  press(pitch: number): void
  release(pitch: number): void
  unplug(): void
}

/** Replaces Web MIDI with one keyboard the test plays through
 * `window.fakeMidi`, and turns on "Use a MIDI keyboard". */
async function fakeMidi(page: Page) {
  await page.addInitScript(() => {
    localStorage['preferences.useMidi'] ??= 'true'
    const listeners = new Set<(e: { data: Uint8Array }) => void>()
    const input = {
      name: 'Test keyboard',
      state: 'connected',
      addEventListener: (_: string, l: (e: { data: Uint8Array }) => void) =>
        listeners.add(l),
    }
    const inputs = new Map([['1', input]])
    const access = {
      inputs,
      outputs: new Map(),
      onstatechange: null as null | ((e: unknown) => void),
    }
    Object.defineProperty(navigator, 'requestMIDIAccess', {
      configurable: true,
      value: async () => access,
    })
    const send = (data: number[]) =>
      listeners.forEach((l) => l({ data: new Uint8Array(data) }))
    const fake: FakeMidi = {
      press: (pitch) => send([0x90, pitch, 80]),
      release: (pitch) => send([0x80, pitch, 0]),
      unplug() {
        input.state = 'disconnected'
        inputs.delete('1')
        access.onstatechange?.({ port: input })
      },
    }
    ;(window as unknown as { fakeMidi: FakeMidi }).fakeMidi = fake
  })
}
const midi = (page: Page, action: keyof FakeMidi, pitch = 0) =>
  page.evaluate(
    ([a, p]) =>
      (window as unknown as { fakeMidi: FakeMidi }).fakeMidi[
        a as keyof FakeMidi
      ](p as number),
    [action, pitch] as const,
  )

// "Play C♯5 and A♭5 to go on" → [73, 80]
const STEPS = { C: 0, D: 2, E: 4, F: 5, G: 7, A: 9, B: 11 }
const pitchesIn = (label: string) =>
  [...label.matchAll(/([A-G])([♯♭]?)(-?\d)/g)].map(
    ([, step, accid, octave]) =>
      (Number(octave) + 1) * 12 +
      STEPS[step as keyof typeof STEPS] +
      (accid === '♯' ? 1 : accid === '♭' ? -1 : 0),
  )

async function startWaitMode(page: Page) {
  await page.getByRole('radio', { name: 'Falling notes' }).click()
  await page.getByTestId('tool-hands').click()
  await page.getByRole('switch', { name: 'Wait mode' }).click()
  await page.keyboard.press('Escape')
  await page.getByTestId('play').click()
}

test('wait mode stops at each note until the MIDI keyboard plays it', async ({
  page,
}) => {
  await fakeMidi(page)
  await openPieceToPlay(page)
  await startWaitMode(page)
  const pill = page.getByTestId('wait-pill')
  await expect(pill).toBeVisible({ timeout: 20_000 })
  const at = await pill.getAttribute('data-at')
  const keys = pitchesIn((await pill.textContent())!)
  expect(keys.length).toBeGreaterThan(0)

  // a wrong key lights in ember and playback stays
  let wrong = Math.min(...keys) + 1
  while (keys.includes(wrong)) wrong++
  await midi(page, 'press', wrong)
  await expect(
    page.getByTestId('falling-notes').locator('button[class*="piano-wrong"]'),
  ).toHaveCount(1)
  await page.waitForTimeout(500)
  await expect(pill).toHaveAttribute('data-at', at!)
  await midi(page, 'release', wrong)

  // the right keys: playback goes on to the next stop
  for (const key of keys) await midi(page, 'press', key)
  await expect
    .poll(() => pill.getAttribute('data-at').catch(() => null), {
      timeout: 20_000,
    })
    .not.toBe(at)
})

test('unplugging the MIDI keyboard shows a notice', async ({ page }) => {
  await fakeMidi(page)
  await openPiece(page)
  await expect(page.getByText('MIDI keyboard disconnected')).toHaveCount(0)
  await midi(page, 'unplug')
  await expect(page.getByText('MIDI keyboard disconnected')).toBeVisible()
  await expect(
    page.getByText('Wait mode pauses until the keyboard is back'),
  ).toBeVisible()
  // wait mode stays on, paused, without a keyboard
  await page.getByTestId('tool-hands').click()
  await page.getByRole('switch', { name: 'Wait mode' }).click()
  await expect(
    page.getByText('Paused: no MIDI keyboard connected'),
  ).toBeVisible()
  await expect(page.getByTestId('tool-hands')).toContainText('You: both')
  await page.keyboard.press('Escape')

  // dismissed: a quiet line stays, with a way to reconnect
  await page.getByRole('button', { name: 'Dismiss' }).click()
  await expect(page.getByText('MIDI keyboard disconnected')).toHaveCount(0)
  const off = page.getByTestId('midi-off')
  await expect(off).toContainText('MIDI off · Wait mode paused')
  await expect(off.getByRole('button', { name: 'Reconnect' })).toBeVisible()
})

test('wait mode is not offered without Web MIDI', async ({ page }) => {
  await page.addInitScript(() => {
    delete (Navigator.prototype as { requestMIDIAccess?: unknown })
      .requestMIDIAccess
  })
  await openPiece(page)
  await page.getByRole('radio', { name: 'Falling notes' }).click()
  await page.getByTestId('tool-hands').click()
  await expect(page.getByRole('radio', { name: 'Left' })).toBeVisible()
  await expect(page.getByRole('switch', { name: 'Wait mode' })).toHaveCount(0)
})

test('turning Wait mode on turns the MIDI keyboard on, and it stays on for every score', async ({
  page,
}) => {
  await fakeMidi(page)
  await page.addInitScript(() => {
    if (!sessionStorage.off) localStorage.setItem('preferences.useMidi', 'false')
    sessionStorage.off = 'once'
  })
  await openPiece(page)
  await page.getByRole('radio', { name: 'Falling notes' }).click()
  await page.getByTestId('tool-hands').click()
  const inTool = page.getByRole('switch', { name: 'Wait mode' })
  await expect(inTool).not.toBeChecked()
  await inTool.click()
  await expect(page.getByText('Stops at each note until you play it')).toBeVisible()
  await expect(page.getByTestId('tool-hands')).toContainText('You: both')
  await page.keyboard.press('Escape')
  // the same switch behind the cog
  await page.getByRole('button', { name: 'Practice settings' }).click()
  const settings = page.getByRole('dialog', { name: 'Practice settings' })
  const setting = settings.getByRole('switch', { name: 'Wait mode' })
  await expect(setting).toBeChecked()
  await setting.click()
  await page.keyboard.press('Escape')
  await expect(page.getByTestId('tool-hands')).not.toContainText('You')

  await page.goto('/settings')
  await page.getByRole('switch', { name: 'Wait mode' }).click()
  const useMidi = page.getByRole('switch', { name: 'Use a MIDI keyboard' })
  await expect(useMidi).toBeChecked()
  await openPiece(page)
  await expect(page.getByTestId('tool-hands')).toContainText('You: both')
  await page.goto('/settings')
  // without a keyboard to listen to there is nothing to wait for
  await useMidi.click()
  await expect(page.getByRole('switch', { name: 'Wait mode' })).not.toBeChecked()
})

test('a playhead set after the loop plays on, not back into the loop', async ({
  page,
}) => {
  await openPieceToPlay(page)
  await drag(page, await barPoint(page, 1), await barPoint(page, 2))
  await page.mouse.up()
  await expect(page.getByTestId('loop-label')).toHaveText('1–2')
  await clickBar(page, 4)
  await page.getByTestId('play').click()
  await expect.poll(() => bar(page), { timeout: 20_000 }).toBeGreaterThan(4)
  // still playing a measure later, on through the piece, not at its end
  await expect.poll(() => bar(page), { timeout: 20_000 }).toBeGreaterThan(5)
  await reveal(page)
  await expect(page.getByRole('button', { name: 'Pause' })).toBeVisible()
  const now = await bar(page)
  expect(now).toBeGreaterThan(4)
  expect(now).toBeLessThan(15)
})

test('the sheet is never engraved wider than a printed page', async ({
  page,
}) => {
  await openPiece(page)
  const first = page.locator('.score-page svg').first()
  const engraved = () =>
    first.evaluate((svg) => svg.querySelector('svg')?.getAttribute('viewBox'))
  const before = await engraved()
  // A4 width at 100% zoom: 703 px at 70% (PAPER_VIEW)
  expect((await first.boundingBox())!.width).toBeLessThanOrEqual(1005)

  await page.setViewportSize({ width: 1600, height: 900 })
  await page.waitForTimeout(800)
  expect(await engraved()).toBe(before)
  expect((await first.boundingBox())!.width).toBeLessThanOrEqual(1005)
})

test('an upright phone shows four octaves and suggests turning it', async ({
  page,
}, testInfo) => {
  // a grand staff from C1 to C8, most notes around middle C: seven octaves
  const note = (step: string, octave: number, staff: number) =>
    `<note><pitch><step>${step}</step><octave>${octave}</octave></pitch><duration>4</duration><type>whole</type><staff>${staff}</staff></note>`
  const bar = (n: number, high: number, low: number) =>
    `<measure number="${n}">${n === 1 ? '<attributes><divisions>1</divisions><staves>2</staves><clef number="1"><sign>G</sign><line>2</line></clef><clef number="2"><sign>F</sign><line>4</line></clef></attributes>' : ''}${note('C', high, 1)}<backup><duration>4</duration></backup>${note('C', low, 2)}</measure>`
  const bars = [bar(1, 5, 1), bar(2, 5, 4), bar(3, 8, 4), bar(4, 5, 4)]
  const xml = `<?xml version="1.0"?><score-partwise version="4.0"><part-list><score-part id="P1"><part-name>Piano</part-name></score-part></part-list><part id="P1">${bars.join('')}</part></score-partwise>`
  const file = testInfo.outputPath('seven-octaves.musicxml')
  writeFileSync(file, xml)

  await openPiece(page, file)
  await page.setViewportSize({ width: 390, height: 844 })
  await page.getByRole('radio', { name: 'Falling notes' }).click()
  const hint = page.getByTestId('turn-hint')
  await expect(hint).toContainText('This score spans 7 octaves')
  await expect(hint).toContainText('Turn your phone landscape to see every key')
  // at the top, right under the top bar
  const bottomOfBar = await page.locator('header:has(h1)').evaluate((el) => el.getBoundingClientRect().bottom)
  await expect.poll(async () => Math.round((await hint.boundingBox())!.y - bottomOfBar)).toBe(8)
  // four octaves: the notes around middle C and the low C1
  await expect(
    page.getByRole('img', { name: 'Falling notes, C1 to C5' }),
  ).toBeAttached()
  await hint.getByRole('button', { name: 'Dismiss' }).click()
  await expect(hint).toHaveCount(0)

  // sideways: every key, no hint
  await page.setViewportSize({ width: 844, height: 390 })
  await expect(
    page.getByRole('img', { name: 'Falling notes, C1 to C8' }),
  ).toBeAttached()
})

test('a single-staff melody falls in the right hand, with no hands to pick', async ({
  page,
}, testInfo) => {
  const note = (step: string, octave: number) =>
    `<note><pitch><step>${step}</step><octave>${octave}</octave></pitch><duration>1</duration><type>quarter</type></note>`
  const xml = `<?xml version="1.0"?><score-partwise version="4.0"><part-list><score-part id="P1"><part-name>Flute</part-name></score-part></part-list><part id="P1"><measure number="1"><attributes><divisions>1</divisions><time><beats>4</beats><beat-type>4</beat-type></time><clef><sign>G</sign><line>2</line></clef></attributes>${note('C', 5)}${note('E', 5)}${note('G', 5)}${note('E', 5)}</measure></part></score-partwise>`
  const file = testInfo.outputPath('melody.musicxml')
  writeFileSync(file, xml)

  await openPiece(page, file)
  await page.getByRole('radio', { name: 'Falling notes' }).click()
  // the keyboard fits the melody (C5 to G5), not the empty default
  await expect(
    page.getByRole('img', { name: 'Falling notes, C4 to C6' }),
  ).toBeAttached()
  await page.getByTestId('tool-hands').click()
  await expect(page.getByTestId('hands-caption')).toHaveText(
    'This score has one staff, so there are no hands to choose',
  )
  await expect(page.getByRole('radio', { name: 'Left' })).toBeDisabled()
})

test('measure numbers start each line, or sit over every measure when asked', async ({
  page,
}) => {
  // counted at once, from the same pages
  const count = () =>
    page.evaluate(() => {
      const all = (selector: string) =>
        document.querySelectorAll(`.score-page ${selector}`).length
      return {
        numbers: all('.mNum'),
        lines: all('.system'),
        bars: all('.measure'),
      }
    })
  await openPiece(page)
  const lines = await count()
  expect(lines.numbers).toBeLessThanOrEqual(lines.lines)

  await page.evaluate(() =>
    localStorage.setItem('preferences.barNumbers', 'every'),
  )
  await page.reload()
  await expect(page.locator('.score-page svg').first()).toBeVisible({
    timeout: 60_000,
  })
  await laidOut(page)
  const every = await count()
  expect(every.numbers).toBe(every.bars)
})

for (const width of [1180, 390])
  test(`opened directly, the sheet breaks its lines as from the Library (${width} wide)`, async ({
    page,
  }) => {
    // measures per line, line by line, page by page
    const lines = () =>
      page
        .locator('.score-page')
        .evaluateAll((pages) =>
          JSON.stringify(
            pages.map((p) =>
              [...p.querySelectorAll('.system')].map(
                (s) => s.querySelectorAll('.measure').length,
              ),
            ),
          ),
        )
    await page.setViewportSize({ width, height: 844 })
    await page.goto('/')
    await openFromLibrary(page, PIECES.brahms.title)
    const engraved = async () => {
      await expect(page.locator('.score-page .system').first()).toBeVisible({
        timeout: 60_000,
      })
      await laidOut(page)
      return lines()
    }
    const fromLibrary = await engraved()
    await page.reload()
    expect(await engraved()).toBe(fromLibrary)
  })

test('dragging over the music selects no text', async ({ page }) => {
  await openPiece(page)
  const box = (await page.getByTestId('score').boundingBox())!
  await page.mouse.move(box.x + 20, box.y + 60)
  await page.mouse.down()
  await page.mouse.move(box.x + box.width - 20, box.y + 300, { steps: 8 })
  await page.mouse.up()
  expect(await page.evaluate(() => getSelection()?.toString() ?? '')).toBe('')
})

test('Ctrl+P prints only the score, on paper-sized pages', async ({ page }) => {
  await page.addInitScript(() => {
    window.print = () => {
      ;(window as unknown as { printed: number }).printed = 1
    }
  })
  await openPiece(page)
  await page.keyboard.press('ControlOrMeta+p')
  await expect
    .poll(
      () =>
        page.evaluate(
          () => (window as unknown as { printed?: number }).printed,
        ),
      // engraving every page for paper first
      { timeout: 30_000 },
    )
    .toBe(1)
  const sheets = page.locator('.print-page svg')
  expect(await sheets.count()).toBeGreaterThan(0)

  await page.emulateMedia({ media: 'print' })
  await expect(sheets.first()).toBeVisible()
  await expect(page.getByTestId('play')).toBeHidden()
  await page.emulateMedia({ media: 'screen' })
  await expect(sheets.first()).toBeHidden()
})

test('reopens the piece where the learner left it', async ({ page }) => {
  await openPieceToPlay(page)
  await page.getByRole('button', { name: 'Next measure' }).click()
  await page.getByRole('button', { name: 'Next measure' }).click()
  await page.getByTestId('play').click()
  await expect.poll(() => bar(page), { timeout: 20_000 }).toBeGreaterThan(3)
  await pause(page)
  const left = await page.getByTestId('bar-readout').textContent()
  const at = left!.match(/Measure (\S+) of/)![1]

  await clickShown(page, page.getByRole('button', { name: 'Library' }))
  // back is the Library, current in the navigation; the piece says where
  // it was left
  await expect(
    page
      .getByRole('navigation', { name: 'Main' })
      .first()
      .getByRole('link', {
        name: /^Library/,
      }),
  ).toHaveAttribute('aria-current', 'page')
  const pick = (title: string) =>
    tile(page, title).getByRole('button', { name: new RegExp(`^${title}`) }).click()
  await pick(PIECES.brahms.title)
  await expect(player(page)).toContainText(`Measure ${at} of`)
  await expect(
    // the stored pieces, one of them practised
    page.getByText(/^\d+ scores · \d+ learning · practised today$/),
  ).toBeVisible()

  // Progress shows it too
  await page.goto('/progress')
  await expect(page.getByRole('region', { name: 'Scores' })).toContainText(
    `Measure ${at} of`,
  )

  // Open opens it at that bar
  await page.goto('/')
  await pick(PIECES.brahms.title)
  await player(page).getByRole('button', { name: 'Open', exact: true }).click()
  await expect(page.getByTestId('bar-readout')).toContainText(
    `Measure ${at} of`,
  )
})

// --- moving the playhead and drawing loops on the music

/** The middle of the nth bar's staves on the page (1-based), in page
 * pixels (text over a bar can reach past it), after a line's clef, key and
 * time, where the measure takes clicks; in a line's first bar, three
 * quarters of the way along. */
const barPoint = (page: Page, n: number) =>
  page
    .locator('.score-page g.measure')
    .nth(n - 1)
    .evaluate((bar) => {
      const lines = [...bar.querySelectorAll('g.staff > path')].map((l) =>
        l.getBoundingClientRect(),
      )
      const signs = [...bar.querySelectorAll('.clef, .keySig, .meterSig')]
      const left = Math.max(
        ...lines.map((l) => l.left),
        ...signs.map((g) => g.getBoundingClientRect().right),
      )
      const right = Math.max(...lines.map((l) => l.right))
      const top = Math.min(...lines.map((l) => l.top))
      const bottom = Math.max(...lines.map((l) => l.bottom))
      // a line's first bar: past the playhead resting on its first note
      const x = signs.length
        ? left + ((right - left) * 3) / 4
        : (left + right) / 2
      return { x, y: (top + bottom) / 2 }
    })

/** Clicks a bar, which takes the playhead there. A sheet that has only just
 * appeared takes clicks a moment later, once it is measured. */
async function clickBar(page: Page, n: number) {
  const at = await barPoint(page, n)
  await expect(async () => {
    await page.mouse.click(at.x, at.y)
    await expect.poll(() => bar(page), { timeout: 1_000 }).toBe(n)
  }).toPass()
}

/** Presses the mouse at one point and drags to another in small steps. */
async function drag(
  page: Page,
  from: { x: number; y: number },
  to: { x: number; y: number },
) {
  await page.mouse.move(from.x, from.y)
  await page.mouse.down()
  await page.mouse.move(to.x, to.y, { steps: 12 })
}

const started = async (sounds: () => Promise<{ started: number }>) =>
  (await sounds()).started

test('dragging the playhead moves it silently and plays on from there', async ({
  page,
}) => {
  await page.clock.install()
  const sounds = await countSounds(page)
  await openPieceToPlay(page)
  // at half speed the moving playhead is easy to catch
  await page.getByTestId('tool-tempo').click()
  for (let i = 0; i < 10; i++)
    await page.getByRole('button', { name: 'Slower' }).click()
  await page.keyboard.press('Escape')
  await page.getByTestId('play').click()
  await expect
    .poll(() => started(sounds), { timeout: 20_000 })
    .toBeGreaterThan(0)
  const [three, four] = [await barPoint(page, 3), await barPoint(page, 4)]
  const playhead = page.getByTestId('playhead')
  // the playhead moves: with the page's clock stopped it stays where it is
  // until the mouse has pressed it
  await page.clock.pauseAt(await page.evaluate(() => Date.now() + 1_000))
  const before = await bar(page)
  const head = (await playhead.boundingBox())!
  const y = head.y + head.height / 2
  await page.mouse.move(head.x + head.width / 2, y)
  await page.mouse.down()
  await page.clock.resume()
  await page.mouse.move(four.x, four.y, { steps: 12 })
  await expect(playhead).toHaveAttribute('data-grabbed', 'true')
  const during = await started(sounds)
  await page.mouse.move(three.x, y, { steps: 8 })
  await page.waitForTimeout(400)
  // nothing sounds while it moves
  expect(await started(sounds)).toBe(during)
  expect(await bar(page)).toBeGreaterThan(before)
  await page.mouse.up()
  await expect.poll(() => bar(page)).toBe(3)
  // playing again from there
  await expect
    .poll(() => started(sounds), { timeout: 10_000 })
    .toBeGreaterThan(during)
  await reveal(page)
  await expect(page.getByRole('button', { name: 'Pause' })).toBeVisible()
})

test('dragging the playhead to the edge of the sheet scrolls the music', async ({
  page,
}) => {
  await openPiece(page)
  const score = page.getByTestId('score')
  const sheet = (await score.boundingBox())!
  const head = (await page.getByTestId('playhead').boundingBox())!
  const before = await bar(page)
  await page.mouse.move(head.x + head.width / 2, head.y + head.height / 2)
  await page.mouse.down()
  // held just inside the sheet's bottom edge
  await page.mouse.move(head.x + head.width / 2, sheet.y + sheet.height - 8, {
    steps: 8,
  })
  await expect
    .poll(() => score.evaluate((el) => el.scrollTop), { timeout: 5_000 })
    .toBeGreaterThan(100)
  await page.mouse.up()
  expect(await bar(page)).toBeGreaterThan(before)
})

test('scrubbing the timeline is silent too', async ({ page }) => {
  const sounds = await countSounds(page)
  await openPieceToPlay(page)
  await page.getByTestId('play').click()
  await expect
    .poll(() => started(sounds), { timeout: 20_000 })
    .toBeGreaterThan(0)
  await reveal(page)
  const line = (await page.getByTestId('timeline').boundingBox())!
  const y = line.y + line.height / 2
  await drag(page, { x: line.x + 4, y }, { x: line.x + line.width * 0.5, y })
  const during = await started(sounds)
  await page.mouse.move(line.x + line.width * 0.3, y, { steps: 8 })
  await page.waitForTimeout(400)
  expect(await started(sounds)).toBe(during)
  await page.mouse.up()
  await expect
    .poll(() => started(sounds), { timeout: 10_000 })
    .toBeGreaterThan(during)
})

test('the timeline names the current bar, and the bar under a held pointer', async ({
  page,
}) => {
  await openPiece(page)
  const current = page.getByTestId('timeline-current')
  await expect(current).toHaveText('1')
  const line = (await page.getByTestId('timeline').boundingBox())!
  const y = line.y + line.height / 2
  await page.mouse.move(line.x + line.width * 0.5, y)
  await page.mouse.down()
  const held = page.getByTestId('timeline-bar')
  await expect(held).toHaveText(/^Measure \d+$/)
  const label = (await held.textContent())!.replace('Measure ', '')
  await expect(current).toHaveText(label)
  await page.mouse.up()
  await expect(held).toBeHidden()
  await expect(current).toHaveText(label)
})

test('a click on the music jumps to the bar; a drag across bars draws a loop', async ({
  page,
}) => {
  await openPiece(page)
  // a click: the playhead goes to the bar's start
  await clickBar(page, 4)
  await expect(page.getByTestId('loop-label')).toHaveCount(0)

  // a drag from bar 1 to bar 3; Esc cancels it
  await drag(page, await barPoint(page, 1), await barPoint(page, 3))
  await expect(page.getByTestId('loop-label')).toHaveText('1–3')
  await page.keyboard.press('Escape')
  await page.mouse.up()
  await expect(page.getByTestId('loop-label')).toHaveCount(0)

  // dragged back to where it started, no loop is made and nothing moves
  const one = await barPoint(page, 1)
  await drag(page, one, await barPoint(page, 3))
  await expect(page.getByTestId('loop-label')).toHaveText('1–3')
  // anywhere in the bar it started from, not just the spot pressed
  await page.mouse.move(one.x + 12, one.y + 20, { steps: 6 })
  await expect(page.getByTestId('loop-label')).toHaveCount(0)
  await page.mouse.up()
  await expect(page.getByTestId('loop-label')).toHaveCount(0)
  await expect.poll(() => bar(page)).toBe(4)

  // drawn backwards from bar 3 to bar 2, it loops bars 2–3
  await drag(page, await barPoint(page, 3), await barPoint(page, 2))
  await page.mouse.up()
  await expect(page.getByTestId('loop-label')).toHaveText('2–3')
  await expect(page.getByTestId('tool-loop')).toContainText('2–3')

  // dragging the loop's end resizes it by whole bars
  const end = (await page.getByTestId('loop-to').boundingBox())!
  await drag(
    page,
    { x: end.x + end.width / 2, y: end.y + end.height / 2 },
    await barPoint(page, 4),
  )
  await page.mouse.up()
  await expect(page.getByTestId('loop-label')).toHaveText('2–4')
  await expect(
    page.getByRole('slider', { name: 'Loop end, measure 4' }),
  ).toBeVisible()
  // and its start with the arrow keys
  await page.getByRole('slider', { name: 'Loop start, measure 2' }).focus()
  await page.keyboard.press('ArrowLeft')
  await expect(page.getByTestId('loop-label')).toHaveText('1–4')

  // its start dragged past its end drops the loop
  const start = (await page.getByTestId('loop-from').boundingBox())!
  await drag(
    page,
    { x: start.x + start.width / 2, y: start.y + start.height / 2 },
    await barPoint(page, 5),
  )
  await expect(page.getByTestId('loop-label')).toHaveCount(0)
  await page.mouse.up()
  await expect(page.getByTestId('tool-loop')).not.toContainText('1–4')

  // cancelling a new drawing drops the loop that was set too
  await drag(page, await barPoint(page, 2), await barPoint(page, 3))
  await page.mouse.up()
  await expect(page.getByTestId('loop-label')).toHaveText('2–3')
  await drag(page, await barPoint(page, 5), await barPoint(page, 6))
  await page.keyboard.press('Escape')
  await page.mouse.up()
  await expect(page.getByTestId('loop-label')).toHaveCount(0)
  await expect(page.getByTestId('tool-loop')).not.toContainText('2–3')
})

/** The nth bar's staves on the page (1-based): its staff lines' box. */
const barStaves = (page: Page, n: number) =>
  page
    .locator('.score-page g.measure')
    .nth(n - 1)
    .evaluate((bar) => {
      const lines = [...bar.querySelectorAll('g.staff > path')].map((l) =>
        l.getBoundingClientRect(),
      )
      return {
        left: Math.min(...lines.map((l) => l.left)),
        right: Math.max(...lines.map((l) => l.right)),
        top: Math.min(...lines.map((l) => l.top)),
        bottom: Math.max(...lines.map((l) => l.bottom)),
        numbered: bar.querySelector('.mNum') !== null,
      }
    })

test('the bar under the mouse takes a wash and its number; a click moves the playhead there', async ({
  page,
}) => {
  await openPiece(page)
  const wash = page.getByTestId('measure-hover')
  const number = page.getByTestId('measure-hover-number')
  // a bar the score doesn't number
  const bars = await page.locator('.score-page g.measure').count()
  let n = 2
  while (n < bars && (await barStaves(page, n)).numbered) n++
  const staves = await barStaves(page, n)
  const at = await barPoint(page, n)
  // a move while the sheet is still settling is lost; a hand's never is one
  await expect(async () => {
    await page.mouse.move(at.x + 1, at.y)
    await page.mouse.move(at.x, at.y)
    await expect(wash).toBeVisible({ timeout: 500 })
  }).toPass({ timeout: 20_000 })
  const box = (await wash.boundingBox())!
  // across every staff of the bar, 6px past its outer staff lines, square
  // to its barlines
  expect(box.x).toBeCloseTo(staves.left, 0)
  expect(box.x + box.width).toBeCloseTo(staves.right, 0)
  expect(box.y).toBeCloseTo(staves.top - 6, 0)
  expect(box.y + box.height).toBeCloseTo(staves.bottom + 6, 0)
  await expect(number).toHaveText(String(n))
  const label = (await number.boundingBox())!
  expect(label.y + label.height).toBeLessThanOrEqual(box.y)
  expect(
    await page
      .locator('.score-page')
      .first()
      .evaluate((el) => getComputedStyle(el).cursor),
  ).toBe('pointer')

  // a bar the score numbers already gets no second number
  let m = 2
  while (m < bars && !(await barStaves(page, m)).numbered) m++
  if (m < bars) {
    const numbered = await barPoint(page, m)
    await page.mouse.move(numbered.x, numbered.y)
    await expect(wash).toBeVisible()
    await expect(number).toHaveCount(0)
  }

  // a click beside the measures, above the bar's staves, leaves the playhead
  const before = await bar(page)
  await page.mouse.click(at.x, staves.top - 30)
  await page.waitForTimeout(300)
  expect(await bar(page)).toBe(before)

  // the click moves the playhead to the bar under the wash
  await page.mouse.move(at.x, at.y)
  await page.mouse.click(at.x, at.y)
  await expect.poll(() => bar(page)).toBe(n)
  // off the music, it goes
  await page.mouse.move(2, 2)
  await expect(wash).toHaveCount(0)
})

test('no bar wash over the playhead, while dragging, or with a tool open', async ({
  page,
}) => {
  await openPiece(page)
  const wash = page.getByTestId('measure-hover')
  // the playhead's own hover wins
  const head = (await page.getByTestId('playhead').boundingBox())!
  const onHead = { x: head.x + head.width / 2, y: head.y + head.height / 2 }
  await page.mouse.move(onHead.x, onHead.y)
  await expect(page.getByTestId('playhead-hint')).toBeVisible()
  await expect(wash).toHaveCount(0)
  // grabbed and dragged
  await drag(page, onHead, await barPoint(page, 3))
  await expect(wash).toHaveCount(0)
  await page.mouse.up()
  // drawing a loop
  await drag(page, await barPoint(page, 2), await barPoint(page, 4))
  await expect(page.getByTestId('loop-label')).toHaveText('2–4')
  await expect(wash).toHaveCount(0)
  await page.mouse.up()
  const two = await barPoint(page, 2)
  await page.mouse.move(two.x, two.y)
  await expect(wash).toBeVisible()
  // with a tool popover open
  await page.getByTestId('tool-tempo').click()
  await page.mouse.move(two.x, two.y + 4)
  await page.mouse.move(two.x, two.y)
  await expect(wash).toHaveCount(0)
})

test('at phone width the playhead hint and readout stay on the sheet', async ({
  page,
}) => {
  await openPiece(page)
  const engraved = () =>
    page
      .locator('.score-page svg')
      .first()
      .evaluate((svg) => svg.querySelector('svg')?.getAttribute('viewBox'))
  const desktop = await engraved()
  await page.setViewportSize({ width: 390, height: 844 })
  const score = page.getByTestId('score')
  // engraved again for the phone
  await expect.poll(engraved).not.toBe(desktop)
  await laidOut(page)
  expect(
    await page
      .locator('.score-page svg')
      .first()
      .evaluate((svg) => svg.getBoundingClientRect().width),
  ).toBeLessThanOrEqual(390)
  await settled(async () => (await score.boundingBox())!.width)
  const sheet = (await score.boundingBox())!
  const hint = page.getByTestId('playhead-hint')
  const inside = async () => {
    const box = (await hint.boundingBox())!
    expect(box.x).toBeGreaterThanOrEqual(sheet.x + 7.5)
    expect(box.x + box.width).toBeLessThanOrEqual(sheet.x + sheet.width - 7.5)
    // one line, never wrapped
    expect(box.height).toBeLessThanOrEqual(30)
  }
  const onHead = async () => {
    const head = (await page.getByTestId('playhead').boundingBox())!
    return { x: head.x + head.width / 2, y: head.y + head.height / 2 }
  }

  // grabbed and dragged to the end of the line, the readout stays on it
  const from = await onHead()
  await page.mouse.move(from.x, from.y)
  await expect(hint).toHaveText('Drag to move · snaps to notes')
  await inside()
  await page.mouse.down()
  await page.mouse.move(sheet.x + sheet.width - 12, from.y, { steps: 12 })
  await expect(hint).toContainText('silent while moving')
  await inside()
  await page.mouse.up()

  // let go there, the hint flips to the line's left
  await page.mouse.move(sheet.x + 4, sheet.y + 4)
  const at = await onHead()
  expect(at.x).toBeGreaterThan(sheet.x + sheet.width / 2)
  await page.mouse.move(at.x, at.y)
  await expect(hint).toHaveText('Drag to move · snaps to notes')
  await inside()
  expect((await hint.boundingBox())!.x).toBeLessThan(at.x)
})

test.describe('on a touch screen', () => {
  test.use({ hasTouch: true })

  /** Sends a finger's pointer event to the music at a page point. */
  const finger = (
    page: Page,
    type: 'pointerdown' | 'pointermove' | 'pointerup',
    at: { x: number; y: number },
  ) =>
    page.evaluate(
      ([type, x, y]) => {
        document.elementFromPoint(x, y)!.dispatchEvent(
          new PointerEvent(type, {
            pointerType: 'touch',
            pointerId: 7,
            isPrimary: true,
            clientX: x,
            clientY: y,
            bubbles: true,
          }),
        )
      },
      [type, at.x, at.y] as const,
    )

  test('a tap shows the controls', async ({ page }) => {
    await openPieceToPlay(page)
    await page.getByTestId('play').click()
    await page.mouse.move(5, 5)
    await expect(page.getByTestId('player-bar')).toHaveCount(0, {
      timeout: 10_000,
    })
    const two = await barPoint(page, 2)
    await finger(page, 'pointerdown', two)
    await finger(page, 'pointerup', two)
    await expect(page.getByTestId('player-bar')).toBeVisible()
    await expect(page.getByTestId('loop-label')).toHaveCount(0)
  })

  test('a long-press and a drag draws a loop', async ({ page }) => {
    // the piano's samples hold up the page while they load, and the finger
    await openPieceToPlay(page)
    const two = await barPoint(page, 2)
    const four = await barPoint(page, 4)
    await finger(page, 'pointerdown', two)
    // caught once held: the bar takes the loop's wash
    await expect(page.getByTestId('loop-label')).toHaveText('2')
    await finger(page, 'pointermove', four)
    await finger(page, 'pointerup', four)
    await expect(page.getByTestId('loop-label')).toHaveText('2–4')
  })

  test('a quick swipe scrolls the music instead', async ({
    page,
    browserName,
  }) => {
    test.skip(browserName !== 'chromium', 'real touch input needs CDP')
    await openPiece(page)
    const top = () => page.getByTestId('score').evaluate((el) => el.scrollTop)
    const at = await barPoint(page, 5)
    const cdp = await page.context().newCDPSession(page)
    const touch = (type: 'touchStart' | 'touchMove' | 'touchEnd', y: number) =>
      cdp.send('Input.dispatchTouchEvent', {
        type,
        touchPoints: type === 'touchEnd' ? [] : [{ x: at.x, y }],
      })
    await touch('touchStart', at.y)
    for (let i = 1; i <= 8; i++) await touch('touchMove', at.y - i * 30)
    await touch('touchEnd', at.y - 240)
    await expect.poll(top).toBeGreaterThan(50)
    await page.waitForTimeout(600)
    await expect(page.getByTestId('loop-label')).toHaveCount(0)
  })
})

// --- wait mode on the sheet, the hands' wording, app sound, following

test('wait mode stops on the sheet, the awaited notes in indigo', async ({
  page,
}) => {
  await fakeMidi(page)
  await openPieceToPlay(page)
  await page.getByTestId('tool-hands').click()
  await page.getByRole('switch', { name: 'Wait mode' }).click()
  await page.keyboard.press('Escape')
  await page.getByTestId('play').click()
  const pill = page.getByTestId('wait-pill')
  await expect(pill).toBeVisible({ timeout: 20_000 })
  await expect(pill).toContainText('Wait mode')
  const at = await pill.getAttribute('data-at')
  await expect
    .poll(() => page.locator('.score-page .awaited').count())
    .toBeGreaterThan(0)
  const keys = pitchesIn((await pill.textContent())!)
  expect(keys.length).toBeGreaterThan(0)
  // the playhead stays put while it waits
  const x = await playheadX(page)
  await page.waitForTimeout(500)
  expect(await playheadX(page)).toBe(x)

  // the keys one after another, each let go: still waiting
  if (keys.length > 1) {
    for (const key of keys) {
      await midi(page, 'press', key)
      await midi(page, 'release', key)
    }
    await page.waitForTimeout(300)
    await expect(pill).toHaveAttribute('data-at', at!)
  }
  // held together: on to the next stop
  for (const key of keys) await midi(page, 'press', key)
  await expect
    .poll(() => pill.getAttribute('data-at').catch(() => null), {
      timeout: 20_000,
    })
    .not.toBe(at)
})

test('the hands are worded by what the learner does', async ({ page }) => {
  await fakeMidi(page)
  await openPiece(page)
  await page.getByTestId('tool-hands').click()
  await expect(page.getByText('Hear', { exact: true })).toBeVisible()
  await page.getByRole('radio', { name: 'Right' }).click()
  await expect(page.getByTestId('tool-hands')).toContainText('RH only')
  await expect(page.getByTestId('hands-caption')).toHaveCount(0)

  await page.getByRole('switch', { name: 'Wait mode' }).click()
  await expect(page.getByText('You play', { exact: true })).toBeVisible()
  await expect(page.getByTestId('hands-caption')).toHaveText(
    'The app plays the left hand',
  )
  await expect(page.getByTestId('tool-hands')).toContainText('You: RH')
  await page.getByRole('radio', { name: 'Both' }).click()
  await expect(page.getByTestId('hands-caption')).toHaveText(
    'The app waits for every note and stays silent',
  )
  await page.getByRole('radio', { name: 'Right' }).click()
  // the left hand, played by the app, is still faded: not the learner's
  await expect(
    page.locator('.score-page g.staff[data-n="3"]').first(),
  ).toHaveCSS('opacity', '0.3')
  await page.keyboard.press('Escape')
  await page.getByRole('radio', { name: 'Falling notes' }).click()
  await expect(page.getByTestId('falling-notes')).toHaveAttribute(
    'data-faded',
    'lh',
  )
})

/** Desktop and tablet: opens the top bar's ⋯ menu. */
async function openMore(page: Page) {
  await page.getByRole('button', { name: 'More', exact: true }).click()
  return page.getByRole('menu')
}
/** Moves the mouse to a submenu's item as a hand does, and clicks it: the
 * submenu closes under a pointer that jumps there. */
async function clickAcross(page: Page, item: Locator) {
  await settled(async () => (await item.boundingBox())?.x ?? 0)
  const box = (await item.boundingBox())!
  await page.mouse.move(box.x + box.width / 2, box.y + box.height / 2, { steps: 20 })
  await item.click()
}
const breaksRow = async (page: Page) =>
  (await openMore(page)).getByRole('menuitemcheckbox', { name: /^Page breaks/ })

/** Sets what the metronome clicks on. */
async function clickOn(page: Page, on: string) {
  await page.getByTestId('tool-metronome').click()
  await page.getByRole('radio', { name: on, exact: true }).click()
  await page.getByTestId('tool-metronome').click()
}

test('the metronome clicks on measures, beats or half beats', async ({ page }) => {
  await openPieceToPlay(page)
  const tool = page.getByTestId('tool-metronome')
  await expect(tool).toContainText('Off')
  await tool.click()
  const caption = page.getByTestId('metronome-caption')
  const perMinute = async () => parseInt((await caption.textContent())!)
  await page.getByRole('radio', { name: 'Beat', exact: true }).click()
  await expect(tool).toContainText('Beat')
  await expect(caption).toHaveText(/^\d+ clicks a minute$/)
  const beats = await perMinute()
  await page.getByRole('radio', { name: '½ beat' }).click()
  expect(Math.abs((await perMinute()) - beats * 2)).toBeLessThan(2)
  await page.getByRole('radio', { name: '2 beats' }).click()
  expect(Math.abs((await perMinute()) * 2 - beats)).toBeLessThan(2)
  await page.getByRole('radio', { name: 'Measure' }).click()
  await expect(caption).toHaveText('Clicks on the first beat of each measure')
  await page.getByRole('radio', { name: 'Off' }).click()
  await expect(tool).toContainText('Off')
})

test('the cross beside the loop’s label removes the loop', async ({ page }) => {
  await openPieceToPlay(page)
  await page.keyboard.press('l')
  await expect(page.getByTestId('loop-label')).toBeVisible()
  await page.getByRole('button', { name: 'Remove the loop' }).click()
  await expect(page.getByTestId('loop-label')).toHaveCount(0)
  await expect(page.getByTestId('tool-loop')).toContainText('Off')
})

test('the Sound tool mutes the app and leaves the metronome', async ({
  page,
}) => {
  const sounds = await countSounds(page)
  await openPieceToPlay(page)
  await clickOn(page, 'Beat')
  const sound = page.getByRole('button', { name: 'App sound' })
  await expect(sound).toHaveAttribute('aria-pressed', 'true')
  await expect(sound).toHaveAttribute(
    'title',
    'Turn off app sound · hear only your keyboard',
  )
  await sound.click()
  await expect(sound).toHaveAttribute('aria-pressed', 'false')
  // remembered the next time the app opens
  await page.reload()
  await expect(sound).toHaveAttribute('aria-pressed', 'false')
  await expect(page.getByTestId('play')).not.toHaveAttribute(
    'aria-busy',
    'true',
    { timeout: 60_000 },
  )
  await clickOn(page, 'Beat')
  const before = await sounds()
  await page.getByTestId('play').click()
  await expect
    .poll(async () => (await sounds()).clicks, { timeout: 20_000 })
    .toBeGreaterThan(before.clicks + 2)
  expect((await sounds()).started).toBe(before.started)

  // on again: the piano sounds
  await clickShown(page, sound)
  await expect
    .poll(async () => (await sounds()).started, { timeout: 20_000 })
    .toBeGreaterThan(before.started)
})

test('scrolling by hand shows the follow chip, which brings the playhead back', async ({
  page,
}) => {
  await openPieceToPlay(page)
  const chip = page.getByTestId('follow-playhead')
  await page.getByTestId('play').click()
  await expect(chip).toHaveCount(0)
  const box = (await page.getByTestId('score').boundingBox())!
  await page.mouse.move(box.x + box.width / 2, box.y + box.height / 2)
  await page.mouse.wheel(0, 2000)
  await expect(chip).toBeVisible()
  await expect(page.getByTestId('playhead')).not.toBeInViewport()
  await chip.click()
  await expect(chip).toHaveCount(0)
  await expect(page.getByTestId('playhead')).toBeInViewport()
})

test('the music stops when the app goes out of sight', async ({ page }) => {
  await openPieceToPlay(page)
  await page.getByTestId('play').click()
  const start = await playheadX(page)
  await expect.poll(() => playheadX(page), { timeout: 15_000 }).toBeGreaterThan(start + 10)
  await page.evaluate(() => {
    Object.defineProperty(document, 'visibilityState', { value: 'hidden', configurable: true })
    document.dispatchEvent(new Event('visibilitychange'))
  })
  await expect(page.getByTestId('play')).toHaveAccessibleName('Play')
  const stopped = await playheadX(page)
  await page.waitForTimeout(500)
  expect(await playheadX(page)).toBe(stopped)
})

/** Calibrate, behind the cog. */
async function openCalibration(page: Page) {
  await page.getByRole('button', { name: 'Practice settings' }).click()
  await calibrateAgain(page)
}
/** From the settings that Done and Back go back to. */
const calibrateAgain = (page: Page) =>
  page
    .getByRole('dialog', { name: 'Practice settings' })
    .getByRole('button', { name: 'Calibrate' })
    .click()

for (const width of [1280, 768, 390])
  test(`the cog stops the music and has the practice settings, ${width} px wide`, async ({
    page,
  }) => {
    await openPieceToPlay(page)
    await page.setViewportSize({ width, height: 844 })
    const play = page.getByTestId('play')
    await play.click()
    await expect(play).toHaveAccessibleName('Pause')
    await page.getByRole('button', { name: 'Practice settings' }).click()
    const settings = page.getByRole('dialog', { name: 'Practice settings' })
    const countdown = settings.getByRole('switch', { name: 'Countdown after a pause' })
    await countdown.click()
    await expect(countdown).toBeChecked()
    await expect(settings.getByText('Loops: time to get ready before each round.')).toBeVisible()
    await expect(settings.getByText('0 ms')).toBeVisible()
    await page.keyboard.press('Escape')
    await expect(settings).toHaveCount(0)
    await expect(play).toHaveAccessibleName('Play')
    await page.goto('/settings#practice')
    await expect(page.getByRole('switch', { name: 'Countdown after a pause' })).toBeChecked()
  })

for (const width of [1280, 390])
  test(`Back goes from the test to the calibration and on to the settings, ${width} px wide`, async ({
    page,
  }) => {
    await openPieceToPlay(page)
    await page.setViewportSize({ width, height: 844 })
    await openCalibration(page)
    const calibration = page.getByRole('dialog', { name: 'Calibrate sound' })
    const back = calibration.getByRole('button', { name: 'Back' })
    for (const way of ['Take the test', 'Adjust by hand']) {
      await calibration.getByRole('button', { name: way }).click()
      await expect(calibration.getByRole('button', { name: way })).toHaveCount(0)
      // the keys that tap in the test still press the button they are on
      await back.press('Enter')
      await expect(calibration.getByText('Use the speakers or headphones')).toBeVisible()
    }
    await back.click()
    await expect(calibration).toHaveCount(0)
    const settings = page.getByRole('dialog', { name: 'Practice settings' })
    await expect(settings).toBeVisible()
    // Escape leaves altogether, from the calibration too
    await calibrateAgain(page)
    await expect(calibration).toBeVisible()
    await page.keyboard.press('Escape')
    await expect(page.getByRole('dialog')).toHaveCount(0)
  })

test('tapping along finds the sound’s delay, and Done keeps it', async ({ page }) => {
  await openPieceToPlay(page)
  await openCalibration(page)
  const game = page.getByTestId('calibrate')
  await game.getByRole('button', { name: 'Take the test' }).click()
  // eight taps at once come equally late, so they agree
  const tap = () =>
    page.evaluate(() => {
      for (let i = 0; i < 8; i++)
        window.dispatchEvent(new KeyboardEvent('keydown', { key: ' ', cancelable: true }))
    })
  const heading = game.getByRole('heading')
  await expect(async () => {
    await tap()
    await expect(heading).toHaveText(/line reaches each note/, { timeout: 100 })
  }).toPass()
  await expect(async () => {
    await tap()
    await expect(heading).toHaveText(/^Your sound is/, { timeout: 100 })
  }).toPass()
  // the taps never reached the player behind it
  await expect(page.getByTestId('play')).toHaveAttribute('aria-label', 'Play')
  const value = game.getByRole('group', { name: 'Sound delay' }).getByRole('status')
  await game.getByRole('button', { name: 'Decrease' }).or(game.getByRole('button', { name: 'Increase' })).and(page.locator(':enabled')).first().click()
  const kept = parseInt((await value.textContent())!)
  await game.getByRole('button', { name: 'Done' }).click()
  await expect(game).toHaveCount(0)
  // the settings keep it, to test again or set by hand: the line and the click
  // go on together, and the line follows each step
  await calibrateAgain(page)
  await expect(game).toContainText(`${kept} ms`)
  await game.getByRole('button', { name: 'Adjust by hand' }).click()
  await expect(heading).toHaveText('Match the line to the click')
  const line = () => game.locator('svg g').last().getAttribute('transform')
  const at = await line()
  await expect.poll(line).not.toBe(at)
  await game.getByRole('button', { name: 'Increase' }).click()
  await expect(value).toContainText(String(kept + 10))
})

test.describe('another sound output', () => {
  test.use({ guides: true })
  test('suggests calibrating, once, and says when the output seems to have changed', async ({
    page,
  }) => {
    // the output's delay as the system reports it, in seconds
    await page.addInitScript(() => {
      // the stored pieces come with the tips off
      localStorage.setItem('preferences.tipsAndGuides', 'true')
      Object.assign(window, { late: 0.04 })
      Object.defineProperty(AudioContext.prototype, 'outputLatency', {
        get: () => (window as unknown as { late: number }).late,
      })
      AudioContext.prototype.getOutputTimestamp = () => ({ contextTime: 0, performanceTime: 0 })
    })
    await openPieceToPlay(page)
    const play = page.getByTestId('play')
    const notice = page.getByTestId('sound-notice')
    /** Plays for a good while on an output reported this late, and stops. */
    const listen = async (late: number) => {
      await page.evaluate((s) => void Object.assign(window, { late: s }), late)
      await play.click()
      await expect(play).toHaveAccessibleName('Pause')
      await expect(notice).toHaveCount(0)
      await page.evaluate(() => {
        const now = performance.now.bind(performance)
        performance.now = () => now() + 6_000
      })
      await play.click()
      await expect(play).toHaveAccessibleName('Play')
    }
    const stored = (key: string) =>
      page.evaluate((k) => localStorage.getItem(`preferences.${k}`), key)

    await listen(0.04)
    await expect(notice).toContainText('Is the playhead ahead of the sound?')
    await notice.getByRole('button', { name: 'Dismiss' }).click()
    await expect(notice).toHaveCount(0)
    await listen(0.04)
    await expect(notice).toHaveCount(0)

    // calibrated on headphones reported 180 ms late, then the speakers
    await page.evaluate(() => {
      localStorage.setItem('preferences.soundDelayMs', '200')
      localStorage.setItem('preferences.soundOutputs', '[{"reportedMs":180,"delayMs":200}]')
    })
    await page.reload()
    await expect(play).not.toHaveAttribute('aria-busy', 'true', { timeout: 60_000 })
    await listen(0.18)
    await expect(notice).toHaveCount(0)
    await listen(0.04)
    await expect(notice).toContainText('Your sound output seems to have changed')
    await expect(notice.getByRole('button', { name: 'Calibrate' })).toBeVisible()
    // set by hand for the speakers and left at that, then the headphones again
    await notice.getByRole('button', { name: 'Dismiss' }).click()
    await expect.poll(() => stored('soundOutputs')).toMatch(/180,"delayMs":200.*,"delayMs":200/)
    await page.evaluate(() => {
      localStorage.setItem('preferences.soundDelayMs', '0')
      localStorage.setItem(
        'preferences.soundOutputs',
        '[{"reportedMs":180,"delayMs":200},{"reportedMs":45,"delayMs":0}]',
      )
    })
    await page.reload()
    await expect(play).not.toHaveAttribute('aria-busy', 'true', { timeout: 60_000 })
    await listen(0.18)
    await notice.getByRole('button', { name: 'Use 200 ms' }).click()
    await expect(notice).toHaveCount(0)
    expect(await stored('soundDelayMs')).toBe('200')
  })

  test('remembers the delay of each device by name, once allowed', async ({ page }) => {
    await page.addInitScript(() => {
      const names = ['Headphones', 'Speakers', 'TV']
      const at = { used: 'Headphones', allowed: false, asked: 0 }
      const media = Object.assign(new EventTarget(), {
        enumerateDevices: async () =>
          ['default', ...names].map((id) => ({
            kind: 'audiooutput',
            deviceId: at.allowed ? id : '',
            groupId: '',
            label: !at.allowed ? '' : id === 'default' ? `Default - ${at.used}` : id,
          })),
        getUserMedia: async () => {
          at.asked++
          at.allowed = true
          return { getTracks: () => [{ stop: () => at.asked-- }] }
        },
      })
      Object.defineProperty(navigator, 'mediaDevices', { value: media })
      Object.assign(window, {
        at,
        plug: (used: string) => {
          at.used = used
          media.dispatchEvent(new Event('devicechange'))
        },
      })
    })
    await openPieceToPlay(page)
    const plug = (used: string) =>
      page.evaluate((u) => (window as unknown as { plug(u: string): void }).plug(u), used)
    const game = page.getByTestId('calibrate')
    const value = game.getByRole('group', { name: 'Sound delay' })
    await openCalibration(page)
    await game.getByRole('button', { name: 'Adjust by hand' }).click()
    await value.getByRole('button', { name: 'Increase' }).click()
    await game.getByRole('button', { name: 'Done' }).click()
    await calibrateAgain(page)
    await game.getByRole('switch', { name: 'Remember this for each device' }).click()
    await expect(game).toContainText('Headphones')
    // asked once, and the microphone let go of
    expect(await page.evaluate(() => (window as unknown as { at: { asked: number } }).at.asked)).toBe(0)
    await page.keyboard.press('Escape')

    // a new device is told of, and set
    const notice = page.getByTestId('sound-notice')
    await plug('Speakers')
    await expect(notice).toContainText('New sound output: Speakers')
    await notice.getByRole('button', { name: 'Calibrate' }).click()
    await game.getByRole('button', { name: 'Adjust by hand' }).click()
    await value.getByRole('button', { name: 'Decrease' }).click()
    await game.getByRole('button', { name: 'Done' }).click()
    await expect(notice).toHaveCount(0)

    // a known one gets its own delay without a word
    await plug('Headphones')
    await expect
      .poll(() => page.evaluate(() => localStorage.getItem('preferences.soundDelayMs')))
      .toBe('10')
    await expect(notice).toHaveCount(0)
  })
})

test('hours out of sight or asleep are no practice time', async ({ page }) => {
  await openPieceToPlay(page)
  const pass = (hours: number) =>
    page.evaluate((ms) => {
      const now = Date.now
      Date.now = () => now() + ms
    }, hours * 3_600_000)
  const show = (visibility: string) =>
    page.evaluate((value) => {
      Object.defineProperty(document, 'visibilityState', {
        value,
        configurable: true,
      })
      document.dispatchEvent(new Event('visibilitychange'))
    }, visibility)
  const play = page.getByTestId('play')
  const start = await playheadX(page)
  await play.click()
  await expect
    .poll(() => playheadX(page), { timeout: 15_000 })
    .toBeGreaterThan(start + 10)
  // the app is left for three hours
  await show('hidden')
  await expect(play).toHaveAccessibleName('Play')
  await pass(3)
  await show('visible')
  // then the computer sleeps for five in the middle of the music
  await play.click()
  await expect(play).toHaveAccessibleName('Pause')
  await pass(5)
  await play.click()
  await expect(play).toHaveAccessibleName('Play')
  const playedMs = () =>
    page.evaluate(async () => {
      const { name } = (await indexedDB.databases())[0]!
      const db = await new Promise<IDBDatabase>((done) => {
        const open = indexedDB.open(name!)
        open.onsuccess = () => done(open.result)
      })
      const store = [...db.objectStoreNames].find((s) => /practice/.test(s))!
      const all = await new Promise<{ playedMs: Record<string, number> }[]>(
        (done) => {
          const get = db.transaction(store).objectStore(store).getAll()
          get.onsuccess = () => done(get.result)
        },
      )
      db.close()
      return all
        .flatMap((r) => Object.values(r.playedMs))
        .reduce((a, b) => a + b, 0)
    })
  await expect.poll(playedMs).toBeGreaterThan(29_000)
  expect(await playedMs()).toBeLessThan(90_000)
})

test('with the music stopped the follow chip shows once the playhead is out of view', async ({
  page,
}) => {
  await openPieceToPlay(page)
  const chip = page.getByTestId('follow-playhead')
  const box = (await page.getByTestId('score').boundingBox())!
  await page.mouse.move(box.x + box.width / 2, box.y + box.height / 2)
  await page.mouse.wheel(0, 20)
  await page.waitForTimeout(300)
  await expect(chip).toHaveCount(0)
  await page.mouse.wheel(0, 2000)
  await expect(page.getByTestId('playhead')).not.toBeInViewport()
  await expect(chip).toBeVisible()
  await chip.click()
  await expect(chip).toHaveCount(0)
  await expect(page.getByTestId('playhead')).toBeInViewport()
})

test('changing the layout keeps the playhead where it was on screen', async ({
  page,
}) => {
  await openPiece(page)
  await clickBar(page, 8)
  const head = page.getByTestId('playhead')
  const y = async () => (await head.boundingBox())!.y
  const before = await settled(y)
  await (await breaksRow(page)).click()
  await expect(page.getByTestId('page-number').first()).toBeVisible({
    timeout: 60_000,
  })
  await laidOut(page)
  expect(Math.abs((await settled(y)) - before)).toBeLessThan(24)
  await (await breaksRow(page)).click()
  await expect(page.getByTestId('page-number')).toHaveCount(0)
  await laidOut(page)
  expect(Math.abs((await settled(y)) - before)).toBeLessThan(24)
  // following, from Continuous back to Page the playhead's line is where
  // following keeps it, with no scroll on the way
  await page.getByRole('radio', { name: 'Continuous' }).click()
  await laidOut(page)
  await settled(async () => (await head.boundingBox())!.x)
  await page.getByRole('radio', { name: 'Page', exact: true }).click()
  await laidOut(page)
  expect(Math.abs((await settled(y)) - before)).toBeLessThan(24)
})

test('Continuous brings a view left far behind straight back to the playhead', async ({
  page,
}) => {
  await openPieceToPlay(page)
  await page.getByRole('radio', { name: 'Continuous' }).click()
  await page.getByTestId('play').click()
  await expect.poll(() => bar(page), { timeout: 20_000 }).toBeGreaterThan(1)
  // the view the sheet keeps while falling notes show: far behind the
  // playhead, which moves every frame
  const score = page.getByTestId('score')
  await score.evaluate((el) => (el.scrollLeft = 0))
  const box = (await score.boundingBox())!
  const centre = box.x + box.width / 2
  await expect
    .poll(
      async () => {
        const head = (await page.getByTestId('playhead').boundingBox())!
        return Math.abs(head.x - centre) < 40
      },
      { timeout: 1_000 },
    )
    .toBe(true)
})

test.describe('on a touch tablet', () => {
  test.use({ hasTouch: true })

  test('a double-tap moves the playhead to the bar', async ({ page }) => {
    // the piano's samples hold up the page while they load, and the finger
    await openPieceToPlay(page)
    const four = await barPoint(page, 4)
    // whether the sheet kept each tap from the browser, which would zoom
    await page.evaluate(() => {
      const kept: boolean[] = []
      Object.assign(window, { kept })
      window.addEventListener('touchend', (e) => kept.push(e.defaultPrevented))
    })
    const kept = () => page.evaluate(() => (window as unknown as { kept: boolean[] }).kept.splice(0))
    // on a busy machine the second tap can come too late to make a pair
    await expect(async () => {
      await kept()
      await page.waitForTimeout(500)
      await page.touchscreen.tap(four.x, four.y)
      await page.waitForTimeout(80)
      await page.touchscreen.tap(four.x, four.y)
      await expect.poll(() => bar(page), { timeout: 1_000 }).toBe(4)
      expect(await kept()).toEqual([false, true])
    }).toPass({ timeout: 20_000 })
    // two taps far apart in time are two taps
    const six = await barPoint(page, 6)
    await page.touchscreen.tap(six.x, six.y)
    await page.waitForTimeout(600)
    await page.touchscreen.tap(six.x, six.y)
    await page.waitForTimeout(300)
    expect(await bar(page)).toBe(4)
    expect(await kept()).toEqual([false, false])
    // a finger on a bar takes no hover wash
    await expect(page.getByTestId('measure-hover')).toHaveCount(0)
  })

  test('Place playhead puts it on the measure tapped next', async ({ page }) => {
    await openPieceToPlay(page)
    await expect(page.getByTestId('place-playhead')).toHaveCount(0)
    const score = page.getByTestId('score')
    const scrollAway = async () => {
      await score.evaluate((el) => {
        el.dispatchEvent(new TouchEvent('touchmove', { bubbles: true }))
        el.scrollTop = el.scrollHeight
      })
      await expect(page.getByTestId('playhead')).not.toBeInViewport()
    }
    await scrollAway()
    const place = page.getByTestId('place-playhead')
    await place.tap()
    await expect(place).toHaveText('Tap a measure')
    await page.getByRole('button', { name: 'Cancel' }).tap()
    await expect(place).toHaveText('Place playhead')
    // cancelled, a tap places nothing
    const last = (await score.locator('g.measure').count()) - 1
    const at = (await score.locator('g.measure').nth(last - 1).boundingBox())!
    const x = at.x + at.width / 2
    const y = at.y + at.height / 3
    await page.touchscreen.tap(x, y)
    await page.waitForTimeout(500)
    expect(await bar(page)).toBe(1)

    await place.tap()
    await page.touchscreen.tap(x, y)
    await expect.poll(() => bar(page)).toBeGreaterThan(1)
    await expect(page.getByTestId('playhead')).toBeInViewport()
    await expect(place).toHaveCount(0)
  })

  test('a tap keeps the controls up for a while, never hides them', async ({
    page,
  }) => {
    await page.clock.install()
    await openPieceToPlay(page)
    await page.getByTestId('play').click()
    const playerBar = page.getByTestId('player-bar')
    await page.clock.runFor(3_000)
    await expect(playerBar).toHaveCount(0)
    const two = await barPoint(page, 2)
    // from here only runFor moves the time, however slow the machine is
    await page.clock.pauseAt(await page.evaluate(() => Date.now() + 5_000))
    await page.touchscreen.tap(two.x, two.y)
    await expect(playerBar).toBeVisible()
    await page.clock.runFor(1_500)
    // a second tap while they show keeps them, and starts the 3 s again
    await page.touchscreen.tap(two.x, two.y)
    await page.clock.runFor(400)
    await expect(playerBar).toBeVisible()
    await page.clock.runFor(2_000)
    await expect(playerBar).toBeVisible()
    await page.clock.runFor(700)
    await page.clock.resume()
    await expect(playerBar).toHaveCount(0)
  })
})

test('page breaks show the printed pages in Page layout, and are remembered', async ({
  page,
}) => {
  await openPiece(page)
  // room for the page to grow until its music is as large as at 100%
  await page.setViewportSize({ width: 1600, height: 900 })
  await settled(
    async () =>
      (await page.locator('.score-page svg').first().boundingBox())!.width,
  )
  let breaks = await breaksRow(page)
  await expect(breaks).toHaveAttribute('aria-checked', 'false')
  await page.keyboard.press('Escape')
  await expect(page.getByTestId('page-number')).toHaveCount(0)
  const head = page.locator('.score-page g.notehead').first()
  // the pages are being drawn again: there may be no note yet
  await expect.poll(async () => (await head.boundingBox())?.width ?? 0).toBeGreaterThan(0)
  const size = (await head.boundingBox())!.width
  await (await breaksRow(page)).click()
  // the music stays as large as without the breaks
  await expect(page.getByTestId('page-number').first()).toBeVisible()
  expect((await head.boundingBox())!.width).toBeCloseTo(size, 0)
  const number = page.getByTestId('page-number').first()
  await expect(number).toHaveText(/^Page 1 of \d+$/)
  // the pages are A4 sheets, each numbered in its bottom margin, centred
  // both read at once: the view may still be scrolling to the playhead
  const [sheet, box] = await number.evaluate((n) =>
    [n.closest('.score-page')!, n].map((e) => {
      const r = e.getBoundingClientRect()
      return { x: r.x, y: r.y, width: r.width, height: r.height }
    }),
  )
  expect(sheet!.height / sheet!.width).toBeCloseTo(297 / 210, 2)
  const scale = sheet!.width / 794
  expect(box!.x + box!.width / 2).toBeCloseTo(sheet!.x + sheet!.width / 2, 0)
  expect(sheet!.y + sheet!.height - (box!.y + box!.height)).toBeCloseTo(
    16 * scale,
    0,
  )
  // the number is interface text: 11px whatever the page's scale
  await expect(number).toHaveCSS('font-size', '11px')
  // the playhead is on the music
  await expect(page.getByTestId('playhead')).toBeVisible()

  // the breaks are remembered, the layout isn't: a score opens as Page
  await page.getByRole('radio', { name: 'Continuous' }).click()
  await page.reload()
  await expect(page.locator('.score-page svg').first()).toBeVisible({
    timeout: 60_000,
  })
  await expect(
    page.getByRole('radio', { name: 'Page', exact: true }),
  ).toBeChecked()
  breaks = await breaksRow(page)
  await expect(breaks).toHaveAttribute('aria-checked', 'true')
  await page.keyboard.press('Escape')

  // Continuous has no pages; Two pages always has them
  await page.getByRole('radio', { name: 'Continuous' }).click()
  await breaksRow(page)
  await expect(breaks).toBeDisabled()
  await expect(breaks).toContainText('Show in Page layout')
  await page.keyboard.press('Escape')
  await expect(page.getByTestId('page-number')).toHaveCount(0)
  await page.getByRole('radio', { name: 'Two pages' }).click()
  await breaksRow(page)
  await expect(breaks).toBeDisabled()
  await expect(breaks).toHaveAttribute('aria-checked', 'true')
})

test('phone: More holds zoom, the layout and a Page breaks switch, off in Continuous', async ({
  page,
}) => {
  await openPiece(page)
  await page.setViewportSize({ width: 390, height: 844 })
  await page.getByTestId('score').click()
  await page.getByRole('button', { name: 'More' }).click()
  const more = page.getByRole('dialog', { name: 'More' })
  await expect(more.getByRole('group', { name: 'Zoom' })).toBeVisible()
  await expect(more).toContainText('Shows the pages as they print')
  const breaks = more.getByRole('switch', { name: 'Page breaks' })
  await breaks.click()
  await expect(breaks).toBeChecked()
  await expect(page.getByTestId('page-number').first()).toHaveText(
    /^Page 1 of \d+$/,
  )
  await more.getByRole('radio', { name: 'Continuous' }).click()
  await expect(breaks).not.toBeChecked()
  await expect(breaks).toBeDisabled()
  await more.getByRole('button', { name: 'Done' }).click()
  await expect(more).toBeHidden()
})

test('Two pages is offered only where the sheet has room, else Page with breaks', async ({
  page,
}) => {
  await openPiece(page, 'long')
  await page.getByRole('radio', { name: 'Two pages' }).click()
  const label = page.getByTestId('page-number')
  await expect(label).toHaveText([/^Page 1 of \d+$/, /^Page 2 of \d+$/])
  await expect(page.locator('.score-page')).toHaveCount(2)

  // a portrait tablet: no Two pages, the pages one under another
  await page.setViewportSize({ width: 834, height: 1194 })
  await expect(page.getByRole('radio', { name: 'Two pages' })).toHaveCount(0)
  await expect(
    page.getByRole('radio', { name: 'Page', exact: true }),
  ).toBeChecked()
  await expect(await breaksRow(page)).toHaveAttribute('aria-checked', 'true')
  await page.keyboard.press('Escape')
  await expect(label.first()).toHaveText(/^Page 1 of \d+$/)

  // room again: Two pages comes back
  await page.setViewportSize({ width: 1180, height: 820 })
  await expect(page.getByRole('radio', { name: 'Two pages' })).toBeChecked()
})

test('a piece on one page can’t use Two pages, and opens as Page after a score that did', async ({
  page,
}) => {
  await openPiece(page, 'long')
  await page.getByRole('radio', { name: 'Two pages' }).click()
  await expect(page.locator('.score-page')).toHaveCount(2)

  await openPiece(page, 'short')
  const two = page.getByRole('radio', { name: 'Two pages' })
  await expect(two).toBeDisabled({ timeout: 30_000 })
  await expect(two).toHaveAttribute('title', 'This score fits on one page')
  await expect(
    page.getByRole('radio', { name: 'Page', exact: true }),
  ).toBeChecked()
  await expect(page.getByTestId('page-number')).toHaveCount(0)
  await expect(page.getByTestId('spread')).toHaveCount(0)
})

test('Two pages turns with the playhead, and by hand with PageDown and the wheel', async ({
  page,
}) => {
  await openPieceToPlay(page, 'long')
  await page.getByRole('radio', { name: 'Two pages' }).click()
  const spreads = page.getByTestId('spread')
  const first = spreads.getByTestId('page-number').first()
  await expect(first).toHaveText(/^Page 1 of \d+$/)
  const pages = Number((await first.textContent())!.match(/of (\d+)/)![1])
  expect(pages).toBeGreaterThan(3)
  // the spread whose left page is `left`; a turn has the spread before
  // fading out under the one after it
  const shows = async (left: number, timeout = 5_000) => {
    await expect(
      spreads.filter({
        has: page.getByText(`Page ${left} of ${pages}`, { exact: true }),
      }),
    ).toBeVisible({ timeout })
    await expect(spreads).toHaveCount(1)
  }

  // by hand: the playhead stays on the first spread
  await page.keyboard.press('PageDown')
  await shows(3)
  await expect(page.getByTestId('playhead')).toHaveCount(0)
  await page.keyboard.press('PageUp')
  await shows(1)
  const score = (await page.getByTestId('score').boundingBox())!
  await page.mouse.move(score.x + score.width / 2, score.y + score.height / 2)
  await page.mouse.wheel(0, 120)
  await shows(3)

  // following: the spread turns to the playhead (the end of the piece)
  const line = (await page.getByTestId('timeline').boundingBox())!
  await page.mouse.click(line.x + line.width - 2, line.y + line.height / 2)
  const last = Math.ceil(pages / 2) * 2 - 1
  await shows(last)
  await expect(page.getByTestId('playhead')).toBeVisible()

  // playing on from the first spread's last measure turns the page
  for (let i = 0; i < pages; i += 2) await page.keyboard.press('PageUp')
  await shows(1)
  const end = page.locator('.score-page').nth(1).locator('g.measure').last()
  const lastOnSpread = await end.getAttribute('data-n')
  await end.click({ force: true })
  await expect(page.getByTestId('bar-readout')).toContainText(
    `Measure ${lastOnSpread} of`,
  )
  await page.getByTestId('play').click()
  await shows(3, 15_000)
})

test('a loop across a page break shows on both pages', async ({ page }) => {
  await openPiece(page, 'long')
  await page.getByRole('radio', { name: 'Two pages' }).click()
  await expect(page.locator('.score-page')).toHaveCount(2)
  await laidOut(page)
  const sheets = page.locator('.score-page')
  const from = (await sheets.nth(0).locator('g.measure').last().boundingBox())!
  const to = (await sheets.nth(1).locator('g.measure').first().boundingBox())!
  await page.mouse.move(from.x + from.width / 2, from.y + from.height / 2)
  await page.mouse.down()
  await page.mouse.move(to.x + to.width / 2, to.y + to.height / 2, {
    steps: 10,
  })
  await page.mouse.up()
  const bands = page.getByTestId('loop-band')
  await expect(bands).toHaveCount(2)
  const left = (await sheets.nth(0).boundingBox())!
  const right = (await sheets.nth(1).boundingBox())!
  const [one, two] = [
    (await bands.nth(0).boundingBox())!,
    (await bands.nth(1).boundingBox())!,
  ]
  expect(one.x + one.width).toBeLessThanOrEqual(left.x + left.width)
  expect(two.x).toBeGreaterThanOrEqual(right.x)
})

for (const layout of ['Continuous', 'Page'] as const)
  test(`playback from ${layout} plays on through falling notes and back`, async ({
    page,
  }) => {
    // the top bar leaves with the controls, so the bar is read from the
    // page as it is, never by waiting for the controls to come back
    const now = () =>
      page.evaluate(() =>
        Number(
          document
            .querySelector('[data-testid="progress"]')!
            .getAttribute('aria-valuenow'),
        ),
      )
    await openPieceToPlay(page)
    await page.getByRole('radio', { name: layout, exact: true }).click()
    await page.getByTestId('play').click()
    await expect(page.getByTestId('play')).toHaveAccessibleName('Pause')
    await clickShown(page, page.getByRole('radio', { name: 'Falling notes' }))
    // no more measures than the time passed holds, 2.25 s each, with the
    // pickup and the one under way
    const since = Date.now()
    const from = await now()
    const furthest = () => from + (Date.now() - since) / 2250 + 2
    // past the controls leaving (3 s), the music goes on bar by bar
    await expect(page.getByTestId('player-bar')).toHaveCount(0, {
      timeout: 10_000,
    })
    await expect.poll(now, { timeout: 10_000 }).toBeGreaterThan(from)
    const later = await now()
    expect(later).toBeLessThanOrEqual(furthest())
    await reveal(page)
    await expect(page.getByRole('button', { name: 'Pause' })).toBeVisible()
    await clickShown(page, page.getByRole('radio', { name: 'Sheet' }))
    // on from where it was, never back
    await expect.poll(now, { timeout: 10_000 }).toBeGreaterThan(later)
    expect(await now()).toBeLessThanOrEqual(furthest())
    await reveal(page)
    await expect(page.getByRole('button', { name: 'Pause' })).toBeVisible()
  })

// --- moving the piece between stages: only by hand

test('the end of the piece offers Mark as done; reaching it alone moves nothing', async ({
  page,
}) => {
  await openPieceToPlay(page, 'short')
  await page.getByTestId('play').click()
  const end = page.getByTestId('end-of-piece')
  await expect(end).toBeVisible({ timeout: 30_000 })
  await expect(end.getByRole('button')).toHaveText([
    'Play again',
    'Mark as done',
    'Back to Library',
  ])

  // finishing alone: the piece stays in Learning, Open opens its place
  await end.getByRole('button', { name: 'Back to Library' }).click()
  const stage = (name: RegExp) =>
    page.getByRole('group', { name: 'Stage' }).getByRole('button', { name })
  await expect(stage(/^Done 0$/)).toBeVisible()
  const pick = () => tile(page, 'short').getByRole('button', { name: /^short/ }).click()
  await pick()
  await expect(player(page)).toContainText(/Measure \d+ of 8/)

  // taking the offer
  await player(page).getByRole('button', { name: 'Open', exact: true }).click()
  await expect(page.getByTestId('play')).not.toHaveAttribute(
    'aria-busy',
    'true',
    {
      timeout: 60_000,
    },
  )
  await page.getByTestId('play').click()
  await expect(end).toBeVisible({ timeout: 30_000 })
  await end.getByRole('button', { name: 'Mark as done' }).click()
  await expect(page.getByTestId('stage-toast')).toContainText(
    'short moved to Done',
  )
  await expect(end.getByRole('button', { name: 'Mark as done' })).toBeHidden()
  await end.getByRole('button', { name: 'Back to Library' }).click()
  await stage(/^Learning/).click()
  await expect(tile(page, 'short')).toHaveCount(0)
  await stage(/^Done 1$/).click()
  await expect(tile(page, 'short')).toBeVisible()

  // back to Learning brings its place back
  await page.getByRole('button', { name: 'More for short' }).first().click()
  await page.getByRole('menuitem', { name: /^Move to/ }).click()
  await page.getByRole('menuitemcheckbox', { name: 'Learning' }).click()
  await stage(/^Learning/).click()
  await pick()
  await expect(player(page)).toContainText(/Measure \d+ of 8/)
})

test('desktop: Move to in the ⋯ menu moves the score', async ({ page }) => {
  await openPiece(page, 'short')
  await page.getByTestId('score').click()
  const move = (await openMore(page)).getByRole('menuitem', { name: /^Move to/ })
  await expect(move).toContainText('Learning')
  await move.click()
  await expect(
    page.getByRole('menuitemcheckbox', { name: 'Learning' }),
  ).toHaveAttribute('aria-checked', 'true')
  await clickAcross(page, page.getByRole('menuitemcheckbox', { name: 'Backlog' }))
  const toast = page.getByTestId('stage-toast')
  await expect(toast).toContainText('short moved to Backlog')
  await toast.getByRole('button', { name: 'Undo' }).click()
  await openMore(page)
  await expect(move).toContainText('Learning')
})

for (const [name, width] of [
  ['desktop', 1180],
  ['phone', 390],
] as const)
  test(`${name}: Add to collection in the ⋯ menu puts the score in a new collection, and takes it out`, async ({
    page,
  }) => {
    await openPiece(page, 'short')
    await page.setViewportSize({ width, height: 844 })
    await page.getByTestId('score').click()
    const open = async () => {
      await page.getByRole('button', { name: 'More', exact: true }).click()
      await page
        .getByRole(name === 'phone' ? 'button' : 'menuitem', { name: /^Add to collection/ })
        .click()
    }
    await open()
    await clickAcross(
      page,
      page.getByRole(name === 'phone' ? 'button' : 'menuitem', { name: 'New collection…' }),
    )
    const dialog = page.getByRole('dialog', { name: 'New collection' })
    await dialog.getByRole('textbox').fill('Recital')
    await dialog.getByRole('button', { name: /^Create/ }).click()
    await expect(dialog).toBeHidden()
    await open()
    const row = page.getByRole(name === 'phone' ? 'checkbox' : 'menuitemcheckbox', {
      name: 'Recital',
    })
    await expect(row).toHaveAttribute('aria-checked', 'true')
    await clickAcross(page, row)
    await expect(row).toHaveAttribute('aria-checked', 'false')
  })

test('phone: More’s Move to row opens the Move to sheet', async ({ page }) => {
  await openPiece(page, 'short')
  await page.setViewportSize({ width: 390, height: 844 })
  await page.getByTestId('score').click()
  await page.getByRole('button', { name: 'More' }).click()
  const more = page.getByRole('dialog', { name: 'More' })
  await expect(more.getByRole('button', { name: /^Move to/ })).toContainText(
    'Learning · on it now',
  )
  await more.getByRole('button', { name: /^Move to/ }).click()
  const sheet = page.getByRole('dialog', { name: 'Move to' })
  await sheet.getByRole('menuitemradio', { name: /^Done/ }).click()
  await expect(sheet).toBeHidden()
  await expect(page.getByTestId('stage-toast')).toContainText(
    'short moved to Done',
  )

  await page.getByRole('button', { name: 'More' }).click()
  await expect(more.getByRole('button', { name: /^Move to/ })).toContainText(
    'Done · can play it',
  )
})

// Safari starts a smooth scroll over each time it is asked for, so asking
// again on every frame would leave the page crawling after the music
test('following asks for one scroll when the music goes to a new line', async ({ page }) => {
  await page.addInitScript(() => {
    const asked: number[] = []
    Object.assign(window, { asked })
    const scrollTo = Element.prototype.scrollTo
    Element.prototype.scrollTo = function (this: Element, ...args: unknown[]) {
      const to = args[0] as ScrollToOptions | undefined
      if (to?.behavior === 'smooth') asked.push(Math.round(to.top ?? 0))
      return (scrollTo as (...args: unknown[]) => void).apply(this, args)
    }
  })
  await page.setViewportSize({ width: 1180, height: 600 })
  await openPieceToPlay(page)
  await page.getByTestId('play').click()
  const asked = () => page.evaluate(() => (window as unknown as { asked: number[] }).asked)
  await expect
    .poll(async () => new Set(await asked()).size, { timeout: 60_000 })
    .toBeGreaterThan(2)
  const all = await asked()
  expect(all).toEqual([...new Set(all)])
})

for (const [name, width, height] of [
  ['desktop', 1180, 820],
  ['tablet', 820, 1180],
  ['phone', 390, 844],
] as const)
  test(`zoomed in past the view's width, following scrolls along the line too (${name})`, async ({
    page,
  }) => {
    await openPieceToPlay(page)
    await page.setViewportSize({ width, height })
    const score = page.getByTestId('score')
    // printed pages at the largest zoom: their lines are wider than the view
    if (name === 'phone') {
      await score.click()
      await page.getByRole('button', { name: 'More' }).click()
      const more = page.getByRole('dialog', { name: 'More' })
      await more.getByRole('switch', { name: 'Page breaks' }).click()
      const increase = more
        .getByRole('group', { name: 'Zoom' })
        .getByRole('button', { name: 'Increase' })
      while (await increase.isEnabled()) await increase.click()
      await more.getByRole('button', { name: 'Done' }).click()
    } else {
      await (await breaksRow(page)).click()
      const increase = page
        .getByRole('group', { name: 'Zoom' })
        .getByRole('button', { name: 'Increase' })
      while (await increase.isEnabled()) await increase.click()
    }
    await laidOut(page)
    await settled(() => score.evaluate((el) => el.scrollWidth))
    expect(
      await score.evaluate((el) => el.scrollWidth > el.clientWidth * 1.5),
    ).toBe(true)

    await page.getByTestId('play').click()
    const chip = page.getByTestId('follow-playhead')
    const head = page.getByTestId('playhead')
    // ahead along a line, then back to the next line's start; the view may
    // be on its way (a smooth scroll) for a moment, never for long
    let ahead = 0
    let away = 0
    let back = false
    let lastTop = await score.evaluate((el) => el.scrollTop)
    const until = Date.now() + 30_000
    while (Date.now() < until && !back) {
      const [view, at, left, top] = await Promise.all([
        score.boundingBox(),
        head.boundingBox(),
        score.evaluate((el) => el.scrollLeft),
        score.evaluate((el) => el.scrollTop),
      ])
      const inView =
        !!view && !!at && at.x >= view.x && at.x <= view.x + view.width
      away = inView ? 0 : away + 1
      expect(away, 'the playhead stays in view').toBeLessThan(6)
      expect(await chip.count(), 'following is not scrolling by hand').toBe(0)
      ahead = Math.max(ahead, left)
      if (ahead > 0 && top > lastTop + 20 && left < ahead / 2) back = true
      lastTop = top
      await page.waitForTimeout(150)
    }
    expect(ahead, 'the view moved ahead along the line').toBeGreaterThan(0)
    expect(back, 'a new line goes back to its start').toBe(true)

    // scrolling by hand still stops following
    if (name === 'phone') {
      await score.evaluate((el) =>
        el.dispatchEvent(new TouchEvent('touchmove', { bubbles: true })),
      )
    } else {
      const box = (await score.boundingBox())!
      await page.mouse.move(box.x + box.width / 2, box.y + box.height / 2)
      await page.mouse.wheel(400, 0)
    }
    await expect(chip).toBeVisible()
  })

test('a pause keeps the time another device practised meanwhile', async ({ page }) => {
  await openPieceToPlay(page)
  const play = page.getByTestId('play')
  await play.click()
  await expect(play).toHaveAccessibleName('Pause')
  await pause(page)
  /** Reads the piece's times, once `other` is put in as a sync would. */
  const times = (other?: string) =>
    page.evaluate(async (other) => {
      const db = await new Promise<IDBDatabase>((resolve) => {
        const open = indexedDB.open('musical-sight')
        open.onsuccess = () => resolve(open.result)
      })
      const store = db.transaction('practice', 'readwrite').objectStore('practice')
      const [record] = await new Promise<{ playedMs: Record<string, number> }[]>((resolve) => {
        const all = store.getAll()
        all.onsuccess = () => resolve(all.result)
      })
      if (record && other) {
        record.playedMs[other] = 3_600_000
        store.put(record)
      }
      db.close()
      return record?.playedMs ?? {}
    }, other)
  const own = async () =>
    Object.entries(await times()).find(([key]) => /^\d{4}-\d\d-\d\d \w{8}$/.test(key))?.[1] ?? 0
  await expect.poll(own).toBeGreaterThan(0)
  const before = await own()
  await times('2026-01-01 other')
  await play.click()
  await expect(play).toHaveAccessibleName('Pause')
  await pause(page)
  await expect.poll(own).toBeGreaterThan(before)
  expect((await times())['2026-01-01 other']).toBe(3_600_000)
})

test('a score opens again with its practice tempo and hands', async ({ page }) => {
  await openPieceToPlay(page)
  const tempo = page.getByTestId('tool-tempo')
  const hands = page.getByTestId('tool-hands')
  await tempo.click()
  await page.getByRole('button', { name: 'Slower' }).click()
  await page.getByRole('button', { name: 'Slower' }).click()
  await page.keyboard.press('Escape')
  await hands.click()
  await page.getByRole('radio', { name: /^Left/ }).click()
  await page.keyboard.press('Escape')
  await expect(hands).toContainText('LH only')
  const slow = (await tempo.textContent())!
  const play = page.getByTestId('play')
  await play.click()
  await expect(play).toHaveAccessibleName('Pause')
  await pause(page)
  await page.goto('/')
  await openPieceToPlay(page)
  await expect(hands).toContainText('LH only')
  await expect(tempo).toHaveText(slow)
})

test('Back closes an open sheet before it leaves the score', async ({ page }) => {
  await page.setViewportSize({ width: 390, height: 844 })
  await openPieceToPlay(page)
  const at = page.url()
  await page.getByTestId('tool-loop').click()
  const sheet = page.getByRole('dialog')
  await expect(sheet).toBeVisible()
  await page.goBack()
  await expect(sheet).toHaveCount(0)
  await expect(page).toHaveURL(at)
  await expect(page.getByTestId('play')).toBeVisible()
  await page.goBack()
  await expect(page).not.toHaveURL(at)
  await expect(page.getByTestId('play')).toHaveCount(0)
})
