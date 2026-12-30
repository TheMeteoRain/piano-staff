import { openFromLibrary, openPieceToPlay, PIECES, storedPieces, tile } from './pieces'
import { fakeMidi } from './fake-midi'
import { expect, later, test } from './test'


// First steps on Profile (FEATURES.md › First steps)

test.use({ firstSteps: true })
// with accounts, on the one kept in memory
test.beforeEach(({ page }) =>
  page.addInitScript(() => localStorage.setItem('dev:fake-account', '')),
)

test('the empty Library leads to Profile, whose first steps open their places', async ({
  page,
}) => {
  await fakeMidi(page)
  await page.goto('/')
  await page
    .getByRole('region', { name: 'Get to know the app' })
    .getByRole('link')
    .click()
  await expect(page).toHaveURL(/\/profile$/)
  const steps = page.getByRole('region', { name: 'First steps' })
  await expect(steps).toContainText('0 of 14 done')
  // under Practice, which never changes its height
  const practice = (await page
    .getByRole('region', { name: 'Practice' })
    .boundingBox())!
  expect((await steps.boundingBox())!.y).toBeGreaterThan(
    practice.y + practice.height,
  )

  // the first group is open; another takes its place
  await expect(steps.getByRole('link', { name: 'Import a score from the shared library' })).toHaveAttribute(
    'href',
    '/shared',
  )
  // with no score yet the rest of it waits, and says for what
  await expect(steps.getByRole('listitem')).toHaveCount(9)
  // and the MIDI keyboard at the end
  await expect(steps.getByRole('link')).toHaveCount(4)
  await expect(steps.getByText('Import a score first').first()).toBeVisible()
  await steps.getByRole('button', { name: /^Collections/ }).click()
  await expect(steps.getByText('Play a score')).toHaveCount(0)
  await expect(
    steps.getByRole('list', { name: 'Optional steps' }),
  ).toContainText('Have 5 scores in a collection')
  await steps.getByRole('link', { name: 'Make a collection' }).click()
  await expect(page).toHaveURL(/\/collections$/)
})

test('steps done stay done; the optional ones stay as challenges; what is hidden is shown again in place', async ({
  page,
}) => {
  await fakeMidi(page)
  await page.addInitScript(() => {
    localStorage.setItem(
      'preferences.firstStepsDone',
      'settings,import,shared,play,learning,practise-10,practise-30,practise-60,exercise,exercise-10,exercise-30,exercise-60,collection',
    )
  })
  await page.goto('/profile')
  const steps = page.getByRole('region', { name: 'First steps' })
  await expect(steps).toContainText('13 of 14 done')
  // the group with something left is the open one
  await expect(steps.getByText('Add a score to a collection')).toBeVisible()
  await expect(steps.getByText('Make a collection first').first()).toBeVisible()

  await page.addInitScript(() => {
    localStorage.setItem(
      'preferences.firstStepsDone',
      `${localStorage.getItem('preferences.firstStepsDone')},collect,finish`,
    )
  })
  await page.reload()
  const next = page.getByRole('region', { name: 'Next challenges' })
  await expect(next).toContainText('1 of 7 done')
  await expect(next.getByRole('listitem')).toHaveCount(7)
  await next.getByRole('button', { name: 'Hide next challenges' }).click()
  await expect(next.getByRole('listitem')).toHaveCount(0)
  await page.reload()
  await expect(next).toContainText('1 of 7 done')
  await expect(next.getByRole('listitem')).toHaveCount(0)
  await next.getByRole('button', { name: 'Show next challenges' }).click()
  await expect(next.getByRole('listitem')).toHaveCount(7)
})

test('a MIDI keyboard stands out until one is connected; the settings are done once they are left', async ({
  page,
}) => {
  await fakeMidi(page)
  await page.addInitScript(() => (localStorage['preferences.firstStepsDone'] ??= 'collection'))
  await page.goto('/profile')
  const steps = page.getByRole('region', { name: 'First steps' })
  const keyboard = steps.getByRole('link', { name: /^Connect a MIDI keyboard/ })
  await keyboard.click()
  await expect(page).toHaveURL(/\/settings#midi-keyboard$/)
  await expect(page.getByText('Test Keyboard').first()).toBeVisible()
  const notice = page.getByTestId('step-notice')
  await expect(notice).toHaveCount(0)
  await page.goBack()
  await expect(notice).toContainText('2 steps done')
  await expect(keyboard).toHaveCount(0)
  await steps.getByRole('button', { name: /^Settings/ }).click()
  await expect(steps.getByText('Go through the settings, done')).toBeVisible()
})

test('signing in is optional and opens its dialog', async ({ page }) => {
  await page.goto('/profile')
  const steps = page.getByRole('region', { name: 'First steps' })
  await steps.getByRole('button', { name: /^Account Optional/ }).click()
  await steps.getByRole('button', { name: 'Sign in' }).click()
  await expect(page.getByRole('dialog', { name: 'Sign in' })).toBeVisible()
  await page.keyboard.press('Escape')
  await expect(steps).toContainText('0 of 14 done')
})

test.describe('with scores in the Library', () => {
  test.use(storedPieces)

  test('the steps that waited for one open', async ({ page }) => {
    await page.goto('/profile')
    const steps = page.getByRole('region', { name: 'First steps' })
    await expect(steps).toContainText('Import a score from your files, done')
    await expect(steps.getByText('Import a score first')).toHaveCount(0)
    await steps.getByRole('link', { name: 'Practise for 10 minutes' }).click()
    await expect(page).toHaveURL(/\/practice\//)
  })

  test('a step done says so after the score is left, never in it', async ({ page }) => {
    test.setTimeout(120_000)
    await page.clock.install()
    const notice = page.getByTestId('step-notice')
    await openPieceToPlay(page)
    await page.getByTestId('play').click()
    await expect(page.getByTestId('play')).toHaveAccessibleName('Pause')
    await page.clock.fastForward(1_500)
    await page.getByTestId('play').click()
    // saved by now, and still nothing after the time the message would take
    await later(page, 2_500)
    await expect(notice).toHaveCount(0)

    await page.goBack()
    // the pieces that were there already say nothing
    await expect(notice).toContainText('Done: Play a score')
    await page.screenshot({ path: 'test-results/step-notice.png' })
    // into a score again: gone at once, and told only once
    await openFromLibrary(page, PIECES.brahms.title)
    await expect(page).toHaveURL(/\/practice\//)
    await expect(notice).toHaveCount(0)
    await page.goBack()
    await expect(tile(page, PIECES.brahms.title)).toBeVisible()
    await later(page, 2_500)
    await expect(notice).toHaveCount(0)

    // on an ordinary page, once the dialog is shut
    await page.goto('/profile')
    await page
      .getByRole('region', { name: 'First steps' })
      .getByRole('button', { name: /^Collections/ })
      .click()
    await page.getByRole('link', { name: 'Make a collection' }).click()
    await page.getByRole('button', { name: /New collection/ }).first().click()
    const dialog = page.getByRole('dialog')
    await dialog.getByRole('textbox').fill('Exam')
    await dialog.getByRole('button', { name: /^(Create|Make)/ }).click()
    await expect(notice).toContainText('Done: Make a collection')
    await notice.getByRole('link', { name: 'See steps' }).click()
    // on the group of what was done
    await expect(page).toHaveURL(/\/profile\?steps=collections$/)
    await expect(
      page.getByRole('region', { name: 'First steps' }).getByText('Make a collection, done'),
    ).toBeInViewport()
    await expect(notice).toHaveCount(0)
  })

  test('a move that completes a step shows the step’s message alone, the next move its own', async ({ page }) => {
    await page.goto('/')
    const move = async (title: string, stage: string) => {
      await tile(page, title).click({ button: 'right' })
      await page.getByRole('menuitem', { name: /^Move to/ }).click()
      await page.getByRole('menuitemcheckbox', { name: stage }).click()
    }
    const step = page.getByTestId('step-notice')
    const moved = page.getByTestId('stage-toast')
    await expect(tile(page, PIECES.short.title)).toBeVisible()
    // the steps already done are noted a moment after the start
    await expect
      .poll(() => page.evaluate(() => localStorage.getItem('preferences.firstStepsDone')))
      .toContain('learning')
    await move(PIECES.short.title, 'Done')
    await expect(step).toContainText('Done: Move a score to Done')
    await expect(moved).toHaveCount(0)
    await move(PIECES.long.title, 'Done')
    await expect(moved).toContainText('long moved to Done')
  })
})
