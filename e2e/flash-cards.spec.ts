import { expect, test, type Page } from './test'
import {
  KEY_SIGNATURES,
  defaultLandmarks,
  drillItems,
} from '../packages/core/src'

// Exercise modes (FEATURES.md › Exercise modes): pressing a topic in
// Exercises, flash card decks and the topic and mode switcher.

test.describe.configure({ timeout: 90_000 })

const card = (page: Page) => page.getByTestId('flash-card')
const count = (page: Page) =>
  page.getByText(/^Card \d+ of \d+$/).filter({ visible: true })

/** Turns the card showing with Space and marks it with ← or →. */
async function grade(page: Page, knew: boolean) {
  await expect(card(page)).not.toHaveAttribute('data-flipped')
  await page.keyboard.press('Space')
  await expect(card(page)).toHaveAttribute('data-flipped', 'true')
  await page.keyboard.press(knew ? 'ArrowRight' : 'ArrowLeft')
}

/** What pressing a topic offers: its card's or row's menu. */
const choices = (page: Page) => page.getByRole('menu').getByRole('menuitem')

test.describe('off a phone', () => {
  test.use({ deviceView: 'auto' })
  for (const width of [1180, 390]) {
    test(`Exercises offers each topic's modes at ${width}px`, async ({
      page,
    }) => {
      await page.setViewportSize({ width, height: 900 })
      await page.goto('/exercises')
      const staves = page
        .getByRole('list', { name: 'Reading music' })
        .filter({ visible: true })
      for (const name of ['Treble clef', 'Bass clef', 'Grand staff']) {
        await staves.getByRole('button', { name, exact: true }).click()
        await expect(choices(page)).toHaveText([
          /^\s*Play/,
          /^Flash cards/,
          /^Look up\s*Notes on the staff/,
        ])
        await page.keyboard.press('Escape')
        await expect(choices(page)).toHaveCount(0)
      }

      const keys = page
        .getByRole('list', { name: 'Keys and scales' })
        .filter({ visible: true })
      await expect(keys.getByRole('listitem')).toHaveCount(5)
      for (const name of ['Sharps', 'Flats', 'All keys']) {
        await keys.getByRole('button', { name, exact: true }).click()
        // no Play for the key topics for now
        await expect(choices(page)).toHaveText([
          /^Flash cards/,
          /^Look up\s*Key signatures/,
        ])
        await page.keyboard.press('Escape')
        await expect(choices(page)).toHaveCount(0)
      }

      await keys.getByRole('button', { name: 'Flats', exact: true }).click()
      await choices(page).filter({ hasText: 'Flash cards' }).click()
      await expect(page).toHaveURL(/\/exercises\/keys-flats\/cards$/)
      await expect(card(page)).toBeVisible()
    })
  }
})

test('a key deck turns with Space, marks with the arrows and brings a Not yet card back', async ({
  page,
}) => {
  await page.goto('/exercises/keys-sharps/cards')
  await expect(count(page)).toHaveText('Card 1 of 7')
  await expect(page.getByText('Which key is this?')).toBeVisible()
  await expect(card(page)).toHaveAccessibleName(
    /^Key signature with \d sharps?\. Which key is this\?$/,
  )
  const sharps = Number(
    /\d/.exec((await card(page).getAttribute('aria-label'))!)![0],
  )

  // the back names the major with that many sharps and its relative minor,
  // which shares the key signature
  await page.keyboard.press('Space')
  const key = KEY_SIGNATURES.find((k) => k.key.accidentals === sharps)!
  await expect(card(page)).toHaveAccessibleName(
    `${key.major}, relative minor ${key.minor}`,
  )
  const first = await card(page).getAttribute('aria-label')
  // turned back with a tap, then over again
  await card(page).click()
  await expect(card(page)).not.toHaveAttribute('data-flipped')
  await page.keyboard.press('Space')
  await page.keyboard.press('ArrowLeft')

  // the Not yet card joins the end: one more card, one more segment
  await expect(count(page)).toHaveText('Card 2 of 8')
  for (let i = 0; i < 6; i++) await grade(page, true)
  await expect(count(page)).toHaveText('Card 8 of 8')
  await page.keyboard.press('Space')
  await expect(card(page)).toHaveAttribute('aria-label', first!)
  await page.keyboard.press('ArrowLeft')

  // it came back once only: the deck ends
  await expect(page.getByRole('heading', { name: 'Deck done' })).toBeVisible()
  await expect(
    page.getByText(
      'You knew 6 of 7 at first sight. 1 came back a second time.',
    ),
  ).toBeVisible()
  // the card that came back is the strip's last segment, in the Not yet colour
  const segments = page.locator('[data-state]').filter({ visible: true })
  await expect(segments).toHaveCount(8)
  await expect(segments.last()).toHaveAttribute('data-state', 'again')
  await expect(
    page.locator('[data-state="again"]').filter({ visible: true }),
  ).toHaveCount(1)
  const again = page.getByRole('list', { name: 'To go through again' })
  await expect(again.getByRole('listitem')).toHaveCount(1)
  // no percentage, nothing marked wrong
  await expect(page.getByText('%')).toHaveCount(0)
  await expect(page.locator('[data-state="wrong"]')).toHaveCount(0)

  await page.getByRole('button', { name: 'Go through these again' }).click()
  await expect(count(page)).toHaveText('Card 1 of 1')
  await grade(page, true)
  await expect(page.getByText('You knew 1 of 1 at first sight.')).toHaveText(
    'You knew 1 of 1 at first sight.',
  )
  await expect(
    page.getByRole('button', { name: 'Go through these again' }),
  ).toHaveCount(0)

  // decks count as played but never as the score
  await page.getByRole('button', { name: 'Done' }).click()
  await expect(page).toHaveURL(/\/exercises$/)
  await expect(page.getByText(/· 2 played this week/)).toBeVisible()
  await expect(page.getByText('%')).toHaveCount(0)
})

test('a treble deck shows each note with its place and key', async ({
  page,
}) => {
  const notes = drillItems('notes-treble')
  await page.goto('/exercises/notes-treble/cards')
  await expect(count(page)).toHaveText(`Card 1 of ${notes.length}`)
  await expect(page.getByText('Which note is this?')).toBeVisible()
  await expect(card(page)).toHaveAccessibleName(
    'A note on the treble staff. Which note is this?',
  )
  await page.getByRole('button', { name: 'Show answer' }).click()
  await expect(card(page)).toHaveAccessibleName(/^[A-G][4-6], the .+$/)
  await page.getByRole('button', { name: 'Knew it' }).click()
  // the default landmarks, middle C and treble G, say so on their backs
  const landmarks = defaultLandmarks('treble')
  for (let i = 1; i < notes.length; i++) {
    await page.keyboard.press('Space')
    const note = (await card(page).getAttribute('aria-label'))!.split(',')[0]!
    await expect(page.getByText('Your landmark')).toBeVisible({
      visible: landmarks.includes(note),
    })
    await page.keyboard.press('ArrowRight')
  }
  await expect(
    page.getByText(
      `You knew ${notes.length} of ${notes.length} at first sight.`,
    ),
  ).toBeVisible()
  await page.keyboard.press('Escape')
  await expect(page).toHaveURL(/\/exercises$/)
})

test('the switcher changes topic and mode', async ({ page }) => {
  await page.goto('/exercises/notes-treble/cards')
  const switcher = page.getByTestId('topic-switcher')
  await expect(switcher).toContainText('Treble clef')
  await switcher.click()
  const menu = page.getByRole('dialog', { name: 'Switch topic or mode' })
  await expect(
    menu.getByRole('button', { name: 'Treble clef' }),
  ).toHaveAttribute('aria-current', 'true')
  // pressed again it closes, and once more opens it
  await switcher.click()
  await expect(menu).toHaveCount(0)
  await switcher.click()
  await menu.getByRole('button', { name: 'Bass clef' }).click()
  await expect(page).toHaveURL(/\/exercises\/notes-bass\/cards$/)
  await expect(count(page)).toHaveText(
    `Card 1 of ${drillItems('notes-bass').length}`,
  )

  // Play lists only the staff topics
  await switcher.click()
  await menu.getByRole('radio', { name: 'Play' }).click()
  await expect(menu.getByRole('button')).toHaveText([
    'Treble clef',
    'Bass clef',
    'Grand staff',
  ])
  await menu.getByRole('button', { name: 'Grand staff' }).click()
  await expect(page).toHaveURL(/\/exercises\/notes-mixed$/)

  // from Play back to a key topic's flash cards, then its Look up
  await switcher.click()
  await menu.getByRole('radio', { name: 'Flash cards' }).click()
  await menu.getByRole('button', { name: 'Key signatures: sharps' }).click()
  await expect(page).toHaveURL(/\/exercises\/keys-sharps\/cards$/)
  await switcher.click()
  await menu.getByRole('radio', { name: 'Look up' }).click()
  // the key signatures share a sheet, so Look up lists them once
  await expect(menu.getByRole('button')).toHaveText([
    'Treble clef',
    'Bass clef',
    'Grand staff',
    'Key signatures',
  ])
  await menu.getByRole('button', { name: 'Key signatures' }).click()
  await expect(page).toHaveURL(
    /\/exercises\/cheat-sheets\/key-signatures\?topic=keys-sharps$/,
  )
  await expect(switcher).toHaveText('Key signatures')

  // each staff opens as itself, also from the sheet they share
  const staff = page.getByRole('radiogroup', { name: 'Staff' })
  for (const [topic, chosen] of [
    ['Bass clef', 'Bass'],
    ['Grand staff', 'Grand staff'],
    ['Treble clef', 'Treble'],
  ] as const) {
    await switcher.click()
    await menu.getByRole('button', { name: topic }).click()
    await expect(staff.getByRole('radio', { name: chosen })).toBeChecked()
  }
})

test('the switcher is a bottom sheet on phone', async ({ page }) => {
  await page.setViewportSize({ width: 390, height: 844 })
  await page.goto('/exercises/keys-mixed/cards')
  await expect(page.getByTestId('topic-switcher')).toContainText(
    'Key signatures · All keys · Flash cards',
  )
  await page.getByTestId('topic-switcher').click()
  const sheet = page.getByRole('dialog', { name: 'Switch topic or mode' })
  await sheet.getByRole('button', { name: 'Treble clef' }).click()
  await expect(page).toHaveURL(/\/exercises\/notes-treble\/cards$/)
})
