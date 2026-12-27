import { expect, test, type Page } from './test'
import { seededRandom, startRound } from '../packages/core/src'

// each test waits for Verovio to start in a fresh browser
test.describe.configure({ timeout: 90_000 })

test('Progress starts empty and shows a drill after a played round', async ({
  page,
}) => {
  await page.goto('/progress')
  await expect(
    page.getByText('Last 14 days · no practice yet'),
  ).toBeVisible()
  await expect(
    page.getByText('Play a drill to see its score here.'),
  ).toBeVisible()

  // seed 5 asks the bass clef F3, A3, G2 (as in the Exercises tests)
  const [first, second, third] = startRound('notes-bass', {
    length: 3,
    random: seededRandom(5),
  }).ahead(3)
  // at your own pace, with the page clock moved by the test: each note
  // answers at once, a second apart
  await page.addInitScript(() =>
    localStorage.setItem('preferences.ownPace', 'true'),
  )
  await page.clock.install({ time: new Date('2026-10-24T10:00:00') })
  await page.clock.pauseAt(new Date('2026-10-24T10:00:01'))
  await page.goto('/exercises/notes-bass?seed=5&length=3')
  await expect(page.getByText('Name the note on the line')).toBeVisible({
    timeout: 30_000,
  })
  const answers = page.getByRole('group', { name: 'Answers' })
  const wrong = second!.item[0] === 'C' ? 'D' : 'C'
  for (const [letter, n] of [
    [first!.item[0]!, '1 correct'],
    [wrong, 'you played'],
    [third!.item[0]!, '2 correct'],
  ]) {
    await answers.getByRole('button', { name: letter, exact: true }).click()
    await expect(page.getByText(n!).first()).toBeVisible()
    await page.clock.runFor(1_000)
  }
  await page.clock.runFor(1_000)
  await expect(page).toHaveURL(/\/exercises\/results\//)

  await page.goto('/progress')
  await expect(page.getByText(/practised on 1 day/)).toBeVisible()
  const accuracy = page.getByRole('region', { name: 'Drill accuracy' })
  await expect(accuracy.getByText('Bass clef')).toBeVisible()
  await expect(accuracy.getByText('67%', { exact: true })).toBeVisible()
  await expect(accuracy.getByText('Best 67% · 1 round')).toBeVisible()
  const missed = page.getByRole('region', { name: 'Missed most' })
  await expect(missed.getByText(second!.item, { exact: true })).toBeVisible()

  // Profile counts the days in a row
  await page.goto('/profile')
  const practice = page.getByRole('region', { name: 'Practice' })
  await expect(practice.getByText('Current streak')).toBeVisible()
  await expect(practice.getByText('1 day', { exact: true })).toBeVisible()
})

/** Two weeks of drills ending on Friday 23 October 2026, in minutes a day,
 * as the Penpot boards draw them. */
const MINUTES = [12, 0, 25, 18, 30, 22, 0, 15, 28, 35, 20, 0, 26, 32]

async function seedTwoWeeks(page: Page) {
  await page.clock.setFixedTime(new Date('2026-10-23T18:00:00'))
  await page.goto('/progress')
  await expect(page.getByText(/no practice yet/)).toBeVisible()
  await page.evaluate(async (minutes) => {
    const db = await new Promise<IDBDatabase>((resolve, reject) => {
      const open = indexedDB.open('musical-sight')
      open.onsuccess = () => resolve(open.result)
      open.onerror = () => reject(open.error)
    })
    const store = db.transaction('drillResults', 'readwrite')
    minutes.forEach((m, i) => {
      if (!m) return
      const end = new Date(2026, 9, 10 + i, 9)
      const at = end.toISOString()
      store.objectStore('drillResults').put({
        id: `seed-${i}`,
        drill: 'notes-treble',
        startedAt: new Date(end.getTime() - m * 60_000).toISOString(),
        finishedAt: at,
        asked: 20,
        correct: 18,
        answers: [],
        createdAt: at,
        updatedAt: at,
        deleted: false,
        schemaVersion: 1,
      })
    })
    await new Promise((resolve) => (store.oncomplete = resolve))
    db.close()
  }, MINUTES)
  await page.reload()
  await expect(page.getByText(/practised on 11 days/)).toBeVisible()
}

const chart = (page: Page) =>
  page.getByRole('list', { name: 'Minutes practised per day' })
const detail = (page: Page) => page.getByTestId('chart-detail')

test('the practice-time chart labels its axes and names every day', async ({
  page,
}) => {
  await seedTwoWeeks(page)
  const time = page.getByRole('region', { name: 'Practice time' })
  // the y ticks and the x days (20 is both a tick and a date)
  for (const label of ['min', '0', '20', '40', 'Sat', '10', 'Today', '23'])
    await expect(time.getByText(label, { exact: true }).first()).toBeVisible()
  await expect(
    time.getByText(
      '4 h 23 min on 11 of the last 14 days. Most on Mon 19 Oct: 35 min.',
    ),
  ).toBeAttached()
  await expect(chart(page).getByRole('button')).toHaveCount(14)
  await expect(
    chart(page).getByRole('button', { name: 'Wed 21 Oct: no practice' }),
  ).toBeVisible()
  await expect(
    chart(page).getByRole('button', { name: 'Today, Fri 23 Oct: 32 min' }),
  ).toBeVisible()
})

test('a day’s minutes include the time pieces were played', async ({
  page,
}) => {
  await seedTwoWeeks(page)
  // 8 minutes of a piece today, on top of 32 minutes of drills
  await page.evaluate(async () => {
    const db = await new Promise<IDBDatabase>((resolve, reject) => {
      const open = indexedDB.open('musical-sight')
      open.onsuccess = () => resolve(open.result)
      open.onerror = () => reject(open.error)
    })
    const store = db.transaction('practice', 'readwrite')
    const at = new Date(2026, 9, 23, 17).toISOString()
    store.objectStore('practice').put({
      id: 'seed-practice',
      pieceId: 'seed-piece',
      practisedAt: at,
      positionMs: 0,
      bar: '1',
      lastBar: '8',
      progress: 0,
      loop: null,
      playedMs: { '2026-10-23': 8 * 60_000 },
      playedIn: {},
      createdAt: at,
      updatedAt: at,
      deleted: false,
      schemaVersion: 1,
    })
    await new Promise((resolve) => (store.oncomplete = resolve))
    db.close()
  })
  await page.reload()
  await expect(page.getByText(/4 h 31 min practised on 11 days/)).toBeVisible()
  await expect(
    chart(page).getByRole('button', { name: 'Today, Fri 23 Oct: 40 min' }),
  ).toBeVisible()
})

test('hovering a day shows its minutes and date', async ({ page }) => {
  await seedTwoWeeks(page)
  await expect(detail(page)).toHaveCount(0)
  await chart(page).getByRole('button', { name: 'Mon 19 Oct: 35 min' }).hover()
  await expect(detail(page)).toHaveText(/35 min\s*Mon 19 Oct/)
  await page.mouse.move(5, 5)
  await expect(detail(page)).toHaveCount(0)
})

test('the keyboard moves day by day and shows a day without practice', async ({
  page,
}) => {
  await seedTwoWeeks(page)
  const today = chart(page).getByRole('button', { name: /^Today/ })
  // Tab reaches the chart once, on today
  for (let i = 0; i < 30; i++) {
    await page.keyboard.press('Tab')
    if (await today.evaluate((b) => b === document.activeElement)) break
  }
  await expect(today).toBeFocused()
  await expect(detail(page)).toHaveText(/32 min\s*Fri 23 Oct/)
  await page.keyboard.press('ArrowLeft')
  await page.keyboard.press('ArrowLeft')
  await expect(
    chart(page).getByRole('button', { name: 'Wed 21 Oct: no practice' }),
  ).toBeFocused()
  await expect(detail(page)).toHaveText(/No practice\s*Wed 21 Oct/)
  await page.keyboard.press('Home')
  await expect(detail(page)).toHaveText(/12 min\s*Sat 10 Oct/)
  await page.keyboard.press('End')
  await expect(today).toBeFocused()
  await page.keyboard.press('Escape')
  await expect(detail(page)).toHaveCount(0)
})

test.describe('on a touch screen', () => {
  test.use({ hasTouch: true })

  test('a tap pins a day; a second tap or a tap elsewhere clears it', async ({
    page,
  }) => {
    await seedTwoWeeks(page)
    const monday = chart(page).getByRole('button', { name: /Mon 19 Oct/ })
    await monday.tap()
    await expect(detail(page)).toHaveText(/35 min\s*Mon 19 Oct/)
    await monday.tap()
    await expect(detail(page)).toHaveCount(0)
    await chart(page)
      .getByRole('button', { name: /Thu 22 Oct/ })
      .tap()
    await expect(detail(page)).toHaveText(/26 min\s*Thu 22 Oct/)
    await page.getByRole('heading', { name: 'Progress', level: 1 }).tap()
    await expect(detail(page)).toHaveCount(0)
  })
})
