import { expect, test, type Page } from './test'
import {
  ANSWER_GRACE_MS,
  HOLD_RIGHT_MS,
  HOLD_WRONG_MS,
  START_DELAY_MS,
  choiceLabel,
  itemPitches,
  majorKey,
  midiAnswer,
  notePitch,
  seededRandom,
  startRound,
  type DrillId,
} from '../packages/core/src'
import { contrast } from './contrast'
import { countSounds, fakeMidi, pianoLoads } from './fake-midi'
import { stored } from './pieces'

// The questions a seeded round asks: the game page takes ?seed= and
// ?length= in developer builds, which these tests run against.
function questions(drill: DrillId, seed: number, length: number) {
  return startRound(drill, {
    length,
    random: seededRandom(seed),
  }).ahead(length)
}

async function open(
  page: Page,
  drill: DrillId,
  seed: number,
  length: number,
  { timer = false } = {},
) {
  // choice drills: a fixed clock stops the question timer, so a slow machine
  // never answers for the test; the pause after an answer still runs. Note
  // drills: the page clock runs only when the test moves it (`asked`), so
  // the notes move and the timer runs exactly as far as the test says.
  if (drill.startsWith('notes')) {
    await page.clock.install({ time: new Date('2026-10-24T10:00:00') })
    await page.clock.pauseAt(new Date('2026-10-24T10:00:01'))
  } else if (!timer)
    await page.clock.setFixedTime(new Date('2026-10-24T10:00:00'))
  await page.goto(`/exercises/${drill}?seed=${seed}&length=${length}`)
  // the first question waits for the notation engine to start
  await expect(page.locator('[data-phase]')).not.toHaveAttribute(
    'data-phase',
    'loading',
    { timeout: 30_000 },
  )
  await expect(page.locator('main svg').first()).toBeAttached()
}

// each test waits for Verovio to start in a fresh browser
test.describe.configure({ timeout: 90_000 })

const phase = (page: Page) =>
  page.locator('[data-phase]').getAttribute('data-phase')

/** Runs the page clock until the next note reaches the question line, then
 * past the moment a press there is dropped (ANSWER_GRACE_MS); returns the
 * page time that took. */
async function asked(page: Page) {
  let ms = 0
  await expect
    .poll(
      async () => {
        await page.clock.runFor(100)
        ms += 100
        return phase(page)
      },
      { timeout: 60_000, intervals: [20] },
    )
    .toBe('asking')
  await page.clock.runFor(ANSWER_GRACE_MS)
  return ms
}

/** The left edge of a moving note on the page. */
const noteX = async (page: Page, index: number) =>
  (await page.locator(`[data-index="${index}"]`).boundingBox())!.x

const answers = (page: Page) => page.getByRole('group', { name: 'Answers' })
const pianoKey = (page: Page, name: string) =>
  page.getByRole('button', { name, exact: true })

test('opens a note drill from Exercises and closes it', async ({ page }) => {
  await page.goto('/exercises')
  await expect(
    page.getByRole('heading', { name: 'Reading music' }),
  ).toBeVisible()
  await page
    .getByRole('button', { name: 'Bass clef', exact: true })
    .filter({ visible: true })
    .click()
  await page.getByRole('menuitem', { name: /^Play/ }).click()
  await expect(page).toHaveURL(/\/exercises\/notes-bass$/)
  await expect(page.getByRole('heading', { name: 'Bass clef' })).toBeVisible()
  await expect(page.getByRole('timer')).toBeVisible({ timeout: 30_000 })
  await page.getByRole('button', { name: 'Close drill' }).click()
  await expect(page).toHaveURL(/\/exercises$/)
})

test.describe('pressing a topic at 1180px', () => {
  test.use({ viewport: { width: 1180, height: 900 } })

  const topic = (page: Page, list: string, name: string) =>
    page
      .getByRole('list', { name: list })
      .filter({ visible: true })
      .getByRole('button', { name, exact: true })
  const items = (page: Page) => page.getByRole('menu').getByRole('menuitem')

  test('a staff topic offers Play, Flash cards and Look up, each opening its page', async ({
    page,
  }) => {
    for (const [mode, url] of [
      ['Play', /\/exercises\/notes-treble$/],
      ['Flash cards', /\/exercises\/notes-treble\/cards$/],
      ['Look up', /\/cheat-sheets\/notes-on-the-staff\?topic=notes-treble$/],
    ] as const) {
      await page.goto('/exercises')
      const card = topic(page, 'Reading music', 'Treble clef')
      await expect(card).toHaveAttribute('aria-haspopup', 'menu')
      await card.click()
      await expect(card).toHaveAttribute('aria-expanded', 'true')
      await expect(items(page)).toHaveText([
        /^\s*Play\s*$/,
        /^Flash cards$/,
        /^Look up\s*Notes on the staff$/,
      ])
      // 8px under the card, at its width or 220px, once it has popped in
      await page
        .getByRole('menu')
        .evaluate((el) =>
          Promise.all(el.getAnimations().map((a) => a.finished)),
        )
      const c = (await card.boundingBox())!
      const m = (await page.getByRole('menu').boundingBox())!
      expect(Math.round(m.y - (c.y + c.height))).toBe(8)
      expect(Math.round(m.width)).toBe(Math.max(220, Math.round(c.width)))
      await items(page).filter({ hasText: mode }).click()
      await expect(page).toHaveURL(url)
    }
  })

  test('a key signature topic has no Play, and one menu opens at a time', async ({
    page,
  }) => {
    await page.goto('/exercises')
    await topic(page, 'Keys and scales', 'Sharps').click()
    await expect(items(page)).toHaveText([
      /^Flash cards$/,
      /^Look up\s*Key signatures$/,
    ])
    await topic(page, 'Keys and scales', 'Flats').click()
    await expect(page.getByRole('menu')).toHaveCount(1)
    await expect(topic(page, 'Keys and scales', 'Sharps')).toHaveAttribute(
      'aria-expanded',
      'false',
    )
    // a click outside closes it
    await page.getByRole('heading', { name: 'Exercises', level: 1 }).click()
    await expect(page.getByRole('menu')).toHaveCount(0)
  })

  test('Chords has one mode and starts it at once', async ({ page }) => {
    await page.goto('/exercises')
    const chords = page
      .getByRole('list', { name: 'Reading music' })
      .filter({ visible: true })
      .getByRole('link', { name: 'Chords', exact: true })
    await expect(chords).not.toHaveAttribute('aria-haspopup')
    await chords.click()
    await expect(page).toHaveURL(/\/exercises\/chords-triads$/)
  })

  test('the keyboard opens the menu, moves through it, picks and closes', async ({
    page,
  }) => {
    await page.goto('/exercises')
    const card = topic(page, 'Reading music', 'Bass clef')
    await card.focus()
    await page.keyboard.press('Enter')
    await expect(page.getByRole('menu')).toBeVisible()
    await expect(items(page).first()).toBeFocused()
    await page.keyboard.press('ArrowDown')
    await expect(items(page).nth(1)).toBeFocused()
    await page.keyboard.press('Escape')
    await expect(page.getByRole('menu')).toHaveCount(0)
    await expect(card).toBeFocused()
    await page.keyboard.press(' ')
    await expect(page.getByRole('menu')).toBeVisible()
    await page.keyboard.press('ArrowDown')
    await page.keyboard.press('ArrowDown')
    await page.keyboard.press('Enter')
    await expect(page).toHaveURL(
      /\/cheat-sheets\/notes-on-the-staff\?topic=notes-bass$/,
    )
  })

  test('screenshots', async ({ page }) => {
    test.skip(!process.env.PRESS_SHOTS, 'screenshots on request')
    await page.goto('/exercises')
    await expect(page.locator('main .drill-staff svg').first()).toBeVisible()
    await page.screenshot({
      path: `${process.env.PRESS_SHOTS}/desktop-1180-closed.png`,
      fullPage: true,
    })
    await topic(page, 'Reading music', 'Treble clef').click()
    const menu = page.getByRole('menu')
    await menu.evaluate((el) =>
      Promise.all(el.getAnimations().map((a) => a.finished)),
    )
    await page.mouse.move(0, 0)
    await page.screenshot({
      path: `${process.env.PRESS_SHOTS}/desktop-1180-menu.png`,
      fullPage: true,
    })
  })
})

test('plays a round by button and piano, shows results and keeps the last result', async ({
  page,
}) => {
  const [first, second, third] = questions('notes-bass', 5, 3)
  await open(page, 'notes-bass', 5, 3)
  // the staff, engraved once: it keeps its size and place to the last note
  const staff = page.locator('main .drill-staff > svg').first()
  await asked(page)
  const firstBox = await staff.boundingBox()

  // right, with a letter button
  await answers(page)
    .getByRole('button', { name: first!.item[0], exact: true })
    .click()
  await expect(page.getByText('1 correct')).toBeVisible()

  // wrong, with a key of the on-screen piano
  const wrong = second!.item[0] === 'C' ? 'D' : 'C'
  await asked(page)
  await expect(page.getByText('Name the note on the line')).toBeVisible()
  await pianoKey(page, `${wrong}4`).click()
  await expect(page.getByText(`you played ${wrong}`)).toBeVisible()
  // the missed note keeps its wrong look as it moves on (the notes are drawn
  // on animation frames, which run with the page clock)
  await page.clock.runFor(100)
  await expect(page.locator('[data-index="1"]')).toHaveAttribute(
    'data-mark',
    'wrong',
  )

  // right, with the piano
  await asked(page)
  expect(await staff.boundingBox()).toEqual(firstBox)
  await expect(page.locator('[data-index="1"]')).toHaveAttribute(
    'data-mark',
    'wrong',
  )
  await pianoKey(page, `${third!.item[0]}3`).click()
  await page.clock.runFor(HOLD_RIGHT_MS)

  await expect(page).toHaveURL(/\/exercises\/results\//)
  await expect(page.getByText('2 of 3 correct')).toBeVisible()
  await expect(page.getByText('Drill finished · 3 questions')).toBeVisible()
  await expect(
    page.getByText(second!.item, { exact: true }).first(),
  ).toBeVisible()

  await page.getByRole('button', { name: 'Back to exercises' }).first().click()
  await expect(page).toHaveURL(/\/exercises$/)
  await page.reload()
  const card = page
    .getByRole('list', { name: 'Reading music' })
    .filter({ visible: true })
    .getByRole('listitem')
    .filter({ hasText: 'Bass clef' })
  await expect(card).toContainText('67%')
  // the card's menu shows the last result beside Play
  await card.getByRole('button').click()
  await expect(page.getByRole('menuitem', { name: /^Play/ })).toContainText(
    '67% · Today',
  )
  await page.keyboard.press('Escape')
  // the weakest drill is suggested, to a screen reader too
  await expect(card).toContainText('Suggested next')
  await expect(card.getByRole('button')).toHaveAttribute('aria-description', 'Suggested next. 67%, Today')
})

test('a question whose time runs out counts as a miss', async ({ page }) => {
  await open(page, 'notes-treble', 2, 2)
  await asked(page)
  // a note has five seconds once it reaches the line
  await page.clock.runFor(5_000)
  await expect(page.getByText('time ran out')).toBeVisible()
  await expect(page.getByRole('timer')).toHaveAccessibleName('0 seconds left')
})

test('notes move from right to left onto the question line', async ({
  page,
}) => {
  await open(page, 'notes-treble', 3, 3)
  await page.clock.runFor(START_DELAY_MS)
  await expect(page.locator('[data-index="1"]')).toBeAttached()
  const before = await noteX(page, 1)
  await page.clock.runFor(1_000)
  const after = await noteX(page, 1)
  expect(after).toBeLessThan(before - 10)
  // the first note reaches the line after the default three seconds
  expect(await asked(page)).toBeGreaterThanOrEqual(1_900)
})

test('the note travel time from Settings sets how fast notes come', async ({
  page,
}) => {
  await page.goto('/settings')
  const travel = page.getByRole('group', { name: 'Note travel time' })
  await expect(travel).toContainText('3s')
  await travel.getByRole('button', { name: 'Decrease' }).click()
  await travel.getByRole('button', { name: 'Decrease' }).click()
  await expect(travel).toContainText('1s')
  await page.reload()
  await expect(travel).toContainText('1s')

  await open(page, 'notes-treble', 3, 3)
  // one second of travel after the pause before the first move
  expect(await asked(page)).toBeLessThanOrEqual(START_DELAY_MS + 1_100)
})

test('answering at your own pace takes the leading note at once', async ({
  page,
}) => {
  await page.goto('/settings')
  await page.getByRole('switch', { name: 'Answer at your own pace' }).click()
  const [first] = questions('notes-treble', 4, 3)
  await open(page, 'notes-treble', 4, 3)
  // no timer, and the note answers while it is still on its way
  await expect(page.getByRole('timer')).toHaveCount(0)
  await page.keyboard.press(first!.item[0]!)
  await expect(page.getByText('1 correct')).toBeVisible()
  expect(await phase(page)).toBe('moving')
})

test('every drill takes the time to answer from Settings', async ({ page }) => {
  await page.addInitScript(() =>
    localStorage.setItem('preferences.noteAnswerSeconds', '3'),
  )
  await open(page, 'chords-triads', 2, 2)
  await expect(page.getByRole('timer')).toHaveAccessibleName('3 seconds left')
})

test('names a key signature by button and by the number keys', async ({
  page,
}) => {
  const [first, second] = questions('keys-sharps', 5, 2)
  await open(page, 'keys-sharps', 5, 2)
  await expect(page.getByText('Which major key?')).toBeVisible()
  await expect(page.locator('main svg .keySig').first()).toBeAttached()

  await answers(page)
    .getByRole('button', {
      name: choiceLabel('keys-sharps', first!.item),
      exact: true,
    })
    .click()
  await expect(page.getByText('1 correct')).toBeVisible()

  // a wrong answer by its number shows the right key and its sharps
  const wrong = second!.choices.findIndex((c) => c !== second!.item)
  await page.keyboard.press(String(wrong + 1))
  await expect(page.getByText(/It was .* major/)).toBeVisible()
  await expect(page).toHaveURL(/\/exercises\/results\//)
  await expect(page.getByText('1 of 2 correct')).toBeVisible()
})

test('results name what the misses share', async ({ page }) => {
  await page.setViewportSize({ width: 1180, height: 820 })
  const asked = questions('keys-mixed', 3, 8)
  const hard = (item: string) => Math.abs(majorKey(item).accidentals) >= 3
  // this seed asks keys with 3 or more accidentals and keys with fewer
  const missed = new Set(asked.filter((q) => hard(q.item)).map((q) => q.item))
  expect(missed.size).toBeGreaterThanOrEqual(2)
  expect(asked.some((q) => !hard(q.item))).toBe(true)
  const least = Math.min(
    ...[...missed].map((i) => Math.abs(majorKey(i).accidentals)),
  )

  await open(page, 'keys-mixed', 3, 8)
  for (const [i, q] of asked.entries()) {
    await expect(page.locator('[data-phase]')).toHaveAttribute(
      'data-phase',
      'asking',
    )
    const pick = hard(q.item) ? q.choices.find((c) => c !== q.item)! : q.item
    await answers(page)
      .getByRole('button', {
        name: choiceLabel('keys-mixed', pick),
        exact: true,
      })
      .click()
    if (i < asked.length - 1)
      await expect(page.locator('[data-phase]')).toHaveAttribute(
        'data-phase',
        'answered',
      )
  }
  await expect(page).toHaveURL(/\/exercises\/results\//)
  await expect(
    page.getByText(
      `${missed.size === 2 ? 'Both misses' : `All ${['three', 'four', 'five', 'six', 'seven'][missed.size - 3]} misses`} had ${least} or more accidentals.`,
    ),
  ).toBeVisible()
  // Play again names its key, R
  await expect(
    page.getByRole('button', { name: 'Play again' }).first(),
  ).toHaveAttribute('aria-keyshortcuts', 'r')
})

test('names a chord', async ({ page }) => {
  const [first] = questions('chords-triads', 5, 1)
  await open(page, 'chords-triads', 5, 1)
  await expect(page.getByText('Which chord?')).toBeVisible()
  await answers(page)
    .getByRole('button', {
      name: choiceLabel('chords-triads', first!.item),
      exact: true,
    })
    .click()
  await expect(page).toHaveURL(/\/exercises\/results\//)
  await expect(page.getByText('1 of 1 correct')).toBeVisible()
})

test('the round strip shows the questions to come against the page', async ({
  page,
}) => {
  await open(page, 'keys-sharps', 5, 8)
  const todo = page.locator('[data-state="todo"]').filter({ visible: true })
  await expect(todo).toHaveCount(8)
  const segment = await todo
    .first()
    .evaluate((el) => getComputedStyle(el).backgroundColor)
  const ground = await page.evaluate(() =>
    getComputedStyle(document.documentElement).getPropertyValue('--ground'),
  )
  expect(contrast(segment, ground)).toBeGreaterThanOrEqual(3)
})

test('a MIDI keyboard answers a note drill with the exact key', async ({
  page,
}) => {
  const midi = await fakeMidi(page)
  const [first, second] = questions('notes-bass', 5, 2)
  await open(page, 'notes-bass', 5, 2)
  await expect(
    page.getByText('Test Keyboard').filter({ visible: true }),
  ).toBeVisible()

  await asked(page)
  await midi.press(notePitch(first!.item))
  await midi.release(notePitch(first!.item))
  await expect(page.getByText('1 correct')).toBeVisible()

  // the right letter an octave too high is a miss, shown at the key played
  const wrong = notePitch(second!.item) + 12
  await asked(page)
  await midi.press(wrong)
  await expect(page.getByText(`you played ${midiAnswer(wrong)}`)).toBeVisible()
  await page.clock.runFor(HOLD_WRONG_MS)
  await expect(page).toHaveURL(/\/exercises\/results\//)
  await expect(page.getByText('1 of 2 correct')).toBeVisible()
})

test('a MIDI keyboard answers a chord drill in any inversion, and the chord sounds', async ({
  page,
}) => {
  const sounds = await countSounds(page)
  const midi = await fakeMidi(page)
  const [first, second] = questions('chords-triads', 5, 2)
  await open(page, 'chords-triads', 5, 2)
  await expect(page.getByText('Test Keyboard').first()).toBeVisible()
  // the piano loads when the drill opens
  await pianoLoads(sounds)
  const before = (await sounds()).started

  // first inversion, the third and fifth an octave down
  const [root, third, fifth] = itemPitches('chords-triads', first!.item)
  await midi.press(third! - 12)
  await midi.press(fifth! - 12)
  await expect(page.getByText('0 correct')).toBeVisible()
  await midi.press(root!)
  await expect(page.getByText('1 correct')).toBeVisible()
  await expect
    .poll(async () => (await sounds()).started, { timeout: 60_000 })
    .toBeGreaterThan(before)
  for (const key of [third! - 12, fifth! - 12, root!]) await midi.release(key)

  // another choice's chord is a wrong answer
  await expect.poll(() => phase(page)).toBe('asking')
  const other = second!.choices.find((c) => c !== second!.item)!
  for (const key of itemPitches('chords-triads', other)) await midi.press(key)
  await expect(page.getByText('It was')).toBeVisible()
  await expect(page).toHaveURL(/\/exercises\/results\//)
  await expect(page.getByText('1 of 2 correct')).toBeVisible()
})

test('a drill waits while the app is out of sight', async ({ page }) => {
  await open(page, 'notes-treble', 3, 4)
  await asked(page)
  const show = (visible: boolean) =>
    page.evaluate((visible) => {
      Object.defineProperty(document, 'visibilityState', {
        value: visible ? 'visible' : 'hidden',
        configurable: true,
      })
      Object.defineProperty(document, 'hidden', { value: !visible, configurable: true })
      document.dispatchEvent(new Event('visibilitychange'))
    }, visible)
  await show(false)
  await page.clock.runFor(60_000)
  await show(true)
  await expect(page.getByText(/Drill finished/)).toHaveCount(0)
  expect(await phase(page)).toBe('asking')
  await expect(page.getByText('Question 1 of 4').filter({ visible: true })).toBeVisible()
  await page.keyboard.press(questions('notes-treble', 3, 4)[0]!.item[0]!)
  await expect(page.locator('[data-phase]')).toHaveAttribute('data-phase', 'answered')
})

test('a drill left early keeps its answers, without counting as a round', async ({ page }) => {
  await open(page, 'keys-sharps', 5, 6)
  const [first, second] = questions('keys-sharps', 5, 6)
  const press = (label: string) =>
    answers(page).getByRole('button', { name: label, exact: true }).click()
  await press(choiceLabel('keys-sharps', first!.choices.find((c) => c !== first!.item)!))
  await expect(page.getByText('Question 2 of 6').filter({ visible: true })).toBeVisible()
  await press(choiceLabel('keys-sharps', second!.item))
  await page.getByRole('button', { name: 'Close drill' }).click()
  await expect(page).toHaveURL(/\/exercises$/)
  await expect
    .poll(() => stored(page, 'drillResults'))
    .toMatchObject([{ drill: 'keys-sharps', asked: 2, correct: 1, unfinished: true }])
})
