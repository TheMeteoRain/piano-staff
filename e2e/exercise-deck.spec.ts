import { expect, test, type Page } from './test'

// Exercises as a deck on a phone (FEATURES.md › Exercises as a deck) and
// Developer › Device view, which forces the on-phone views either way.

const PHONE = { width: 390, height: 844 }
const SHORT_PHONE = { width: 390, height: 700 }

const deck = (page: Page) => page.getByTestId('deck')

/** Drags across the deck with a pointer, from its centre by (x, y). */
async function swipe(page: Page, x: number, y: number) {
  const box = (await deck(page).boundingBox())!
  const cx = box.x + box.width / 2
  const cy = box.y + box.height / 2
  await page.mouse.move(cx, cy)
  await page.mouse.down()
  await page.mouse.move(cx + x, cy + y, { steps: 8 })
  await page.mouse.up()
}

/** Waits until the current card has slid and faded all the way in. */
const settle = (page: Page, card?: string) =>
  expect
    .poll(() =>
      page
        .locator(`[data-card${card ? `="${card}"` : ''}]:not([aria-hidden])`)
        .evaluate(
          (el) =>
            getComputedStyle(el.parentElement!).opacity === '1' &&
            !el.closest('[data-testid="deck"]')!.getAnimations({
              subtree: true,
            }).length,
        ),
    )
    .toBe(true)

/** Taps the current card low down, away from its name. */
async function tapCard(page: Page) {
  const card = page.locator('[data-card]:not([aria-hidden])')
  const box = (await card.boundingBox())!
  await card.tap({ position: { x: box.width / 2, y: box.height - 24 } })
}

/** The current card's tap line, or a cheat sheet's Open, pinned to its
 * bottom. */
const cardBottom = (card: ReturnType<Page['locator']>) =>
  card.locator('[data-testid=card-hint], [data-testid=card-actions]')

/** Where the parts that must stay put are: the topic button's y, the
 * current card's height, its bottom line's bottom and the drill row's y. */
async function layout(page: Page) {
  const card = page.locator('[data-card]:not([aria-hidden])')
  // a part between two topics has no box yet: NaN, so a poll tries again
  const y = async (l: ReturnType<Page['locator']>) =>
    Math.round((await l.boundingBox())?.y ?? NaN)
  const bottom = async (l: ReturnType<Page['locator']>) => {
    const box = await l.boundingBox()
    return box ? Math.round(box.y + box.height) : NaN
  }
  return {
    topic: await y(page.getByTestId('deck-topic')),
    card: Math.round((await card.boundingBox())?.height ?? NaN),
    actions: await bottom(cardBottom(card)),
    row: await y(page.getByTestId('deck-row')),
  }
}

async function setDeviceView(page: Page, view: 'Auto' | 'Phone' | 'Desktop') {
  await page.goto('/dev')
  await page.getByRole('radio', { name: view }).click()
  await expect(page.getByRole('radio', { name: view })).toBeChecked()
}

test.describe('on a phone', () => {
  test.use({ viewport: PHONE, hasTouch: true, isMobile: true })

  test('Exercises is a deck', async ({ page }) => {
    await page.goto('/exercises')
    await expect(deck(page)).toBeVisible()
    await expect(deck(page)).toHaveAttribute('data-drill', 'notes-treble')
    await expect(
      page.getByRole('heading', { level: 2, name: 'Suggested next' }),
    ).toHaveCount(0)
  })

  test('swipes change the drill sideways and the topic up and down', async ({
    page,
  }) => {
    await page.goto('/exercises')
    await swipe(page, -120, 0)
    await expect(deck(page)).toHaveAttribute('data-drill', 'notes-bass')
    await swipe(page, 120, 0)
    await expect(deck(page)).toHaveAttribute('data-drill', 'notes-treble')
    await swipe(page, 0, -160)
    await expect(deck(page)).toHaveAttribute('data-topic', 'Key signatures')
    await expect(deck(page)).toHaveAttribute('data-drill', 'keys-sharps')
    await swipe(page, 0, 160)
    await expect(deck(page)).toHaveAttribute('data-topic', 'Note reading')
    // a diagonal drag is neither axis and does nothing
    await swipe(page, -100, -100)
    await expect(deck(page)).toHaveAttribute('data-drill', 'notes-treble')
  })

  test('the row under the card and the topic menu move the deck', async ({
    page,
  }) => {
    await page.goto('/exercises')
    await page.getByRole('button', { name: 'Next: Bass clef' }).click()
    await expect(deck(page)).toHaveAttribute('data-drill', 'notes-bass')
    await page.getByTestId('deck-topic').click()
    const menu = page.getByRole('menu')
    await expect(menu).toBeVisible()
    await expect(
      menu.getByRole('menuitemradio', { name: /Note reading/ }),
    ).toHaveAttribute('aria-checked', 'true')
    await menu.getByRole('menuitemradio', { name: /Cheat sheets/ }).click()
    await expect(deck(page)).toHaveAttribute('data-topic', 'Cheat sheets')
    await expect(
      page.getByRole('link', { name: 'Open Circle of fifths' }),
    ).toBeVisible()
  })

  test('a tap on a card opens its modes, a swipe does not', async ({
    page,
  }) => {
    await page.goto('/exercises')
    const sheet = page.getByRole('dialog', { name: 'Treble clef' })
    // a swipe that starts on the card moves the deck and opens nothing
    await swipe(page, -120, 0)
    await expect(deck(page)).toHaveAttribute('data-drill', 'notes-bass')
    await swipe(page, 120, 0)
    await expect(deck(page)).toHaveAttribute('data-drill', 'notes-treble')
    await settle(page, 'notes-treble')
    await expect(page.getByRole('dialog')).toHaveCount(0)

    // a tap anywhere on the card
    await tapCard(page)
    await expect(sheet).toBeVisible()
    await expect(sheet.getByRole('link')).toHaveText([
      /^\s*Play\s*$/,
      /^Flash cards\s*No timer, no score$/,
      /^Look up\s*Notes on the staff$/,
    ])
    await sheet.getByRole('link', { name: /^Play/ }).click()
    await expect(page).toHaveURL(/\/exercises\/notes-treble$/)
  })

  test('a key signature sheet has no Play; Chords starts at once', async ({
    page,
  }) => {
    await page.goto('/exercises')
    await deck(page).focus()
    await page.keyboard.press('ArrowDown')
    await expect(deck(page)).toHaveAttribute('data-topic', 'Key signatures')
    await settle(page, 'keys-sharps')
    await tapCard(page)
    const sheet = page.getByRole('dialog', { name: 'Sharps' })
    await expect(sheet.getByRole('link')).toHaveText([
      /^Flash cards/,
      /^Look up\s*Key signatures$/,
    ])
    await page.keyboard.press('Escape')
    await expect(sheet).toHaveCount(0)

    await deck(page).focus()
    await page.keyboard.press('ArrowDown')
    await expect(deck(page)).toHaveAttribute('data-topic', 'Theory')
    await settle(page, 'chords-triads')
    await tapCard(page)
    await expect(page).toHaveURL(/\/exercises\/chords-triads$/)
  })

  test('screenshots of the sheet', async ({ page }) => {
    test.skip(!process.env.PRESS_SHOTS, 'screenshots on request')
    await page.goto('/exercises')
    await expect(
      deck(page).locator('[data-card] .staff-thumbnail svg').first(),
    ).toBeVisible()
    await settle(page)
    await page.screenshot({
      path: `${process.env.PRESS_SHOTS}/phone-390-closed.png`,
    })
    await tapCard(page)
    const sheet = page.getByRole('dialog')
    await expect(sheet).toBeVisible()
    await sheet.evaluate((el) =>
      Promise.all(el.getAnimations().map((a) => a.finished)),
    )
    await page.screenshot({
      path: `${process.env.PRESS_SHOTS}/phone-390-sheet.png`,
    })
  })

  test('the arrow keys move the deck', async ({ page }) => {
    await page.goto('/exercises')
    await deck(page).focus()
    await page.keyboard.press('ArrowRight')
    await expect(deck(page)).toHaveAttribute('data-drill', 'notes-bass')
    await page.keyboard.press('ArrowDown')
    await expect(deck(page)).toHaveAttribute('data-topic', 'Key signatures')
    const card = page.locator('[data-card]:not([aria-hidden])')
    await expect(card.getByTestId('card-hint')).toHaveText(
      'Tap to select mode',
    )
    await page.keyboard.press('ArrowDown')
    await expect(deck(page)).toHaveAttribute('data-topic', 'Theory')
    await expect(card.getByTestId('card-hint')).toHaveText('Tap to play')
    await page.keyboard.press('ArrowUp')
    await expect(deck(page)).toHaveAttribute('data-topic', 'Key signatures')
    await expect(
      page.getByText('Sharps, 1 of 3, Key signatures'),
    ).toBeAttached()
  })

  test('drills loop within a topic and topics stop at their ends', async ({
    page,
  }) => {
    await page.goto('/exercises')
    // left of the first drill is the last, and both neighbours are named
    await expect(
      page.getByRole('button', { name: 'Previous: Grand staff' }),
    ).toBeVisible()
    await swipe(page, 120, 0)
    await expect(deck(page)).toHaveAttribute('data-drill', 'notes-mixed')
    await expect(
      page.getByRole('button', { name: 'Next: Treble clef' }),
    ).toBeVisible()
    // past the last comes the first again
    await swipe(page, -120, 0)
    await expect(deck(page)).toHaveAttribute('data-drill', 'notes-treble')
    await deck(page).focus()
    for (const drill of ['notes-bass', 'notes-mixed', 'notes-treble']) {
      await page.keyboard.press('ArrowRight')
      await expect(deck(page)).toHaveAttribute('data-drill', drill)
    }
    await page.keyboard.press('ArrowLeft')
    await expect(deck(page)).toHaveAttribute('data-drill', 'notes-mixed')
    await expect(
      page.getByText('Grand staff, mixed, 3 of 3, Note reading'),
    ).toBeAttached()
    // the first topic has none above it
    await page.keyboard.press('ArrowUp')
    await expect(deck(page)).toHaveAttribute('data-topic', 'Note reading')
    await swipe(page, 0, 160)
    await expect(deck(page)).toHaveAttribute('data-topic', 'Note reading')
    // Theory's one drill does not move sideways and has no row buttons
    await page.keyboard.press('ArrowDown')
    await page.keyboard.press('ArrowDown')
    await expect(deck(page)).toHaveAttribute('data-topic', 'Theory')
    await expect(
      page.getByRole('button', { name: /^(Previous|Next):/ }),
    ).toHaveCount(0)
    await swipe(page, -120, 0)
    await expect(deck(page)).toHaveAttribute('data-drill', 'chords-triads')
    // the last topic has none below it
    await page.keyboard.press('ArrowDown')
    await expect(deck(page)).toHaveAttribute('data-topic', 'Cheat sheets')
    await page.keyboard.press('ArrowDown')
    await expect(deck(page)).toHaveAttribute('data-topic', 'Cheat sheets')
    // a two-sheet topic loops too, with both neighbours named
    await expect(page.getByRole('button', { name: /^Previous:/ })).toBeVisible()
    await page.keyboard.press('ArrowLeft')
    await expect(deck(page)).toHaveAttribute('data-drill', 'chords-and-scales')
  })

  test('the deck sits centred and says how each drill works', async ({
    page,
  }) => {
    await page.goto('/exercises')
    const card = page.locator('[data-card]:not([aria-hidden])')
    await expect(
      card.getByText(
        'A note appears on the staff. Name it before time runs out: tap its letter or its piano key, or play it on a MIDI keyboard.',
      ),
    ).toBeVisible()
    await expect(
      card.getByText('20 notes a round · 5 s each · both set in Settings'),
    ).toBeVisible()
    await expect(card.getByTestId('card-hint')).toHaveText(
      'Tap to select mode',
    )
    await expect(
      page.getByText('Swipe sideways for drills, up or down for topics'),
    ).toBeVisible()
  })

  test('every card has one height, so nothing moves', async ({ page }) => {
    await page.goto('/exercises')
    await expect(deck(page)).toHaveAttribute('data-drill', 'notes-treble')
    const base = await layout(page)
    await swipe(page, -120, 0)
    await expect(deck(page)).toHaveAttribute('data-drill', 'notes-bass')
    await expect.poll(() => layout(page)).toEqual(base)
    for (const topic of ['Key signatures', 'Theory', 'Cheat sheets']) {
      await swipe(page, 0, -160)
      await expect(deck(page)).toHaveAttribute('data-topic', topic)
      await expect.poll(() => layout(page)).toEqual(base)
    }
  })

  test('Theory shows no dots; a cheat sheet says how it works', async ({
    page,
  }) => {
    await page.goto('/exercises')
    await expect(page.getByTestId('deck-dots').locator('span')).toHaveCount(3)
    await deck(page).focus()
    await page.keyboard.press('ArrowDown')
    await page.keyboard.press('ArrowDown')
    await expect(deck(page)).toHaveAttribute('data-topic', 'Theory')
    await expect(page.getByTestId('deck-dots')).toHaveCount(0)
    await page.keyboard.press('ArrowDown')
    await expect(deck(page)).toHaveAttribute('data-topic', 'Cheat sheets')
    const card = page.locator('[data-card]:not([aria-hidden])')
    await expect(
      card.getByText(
        'Majors round the outside, their relative minors inside. Tap a key to see its signature and hear its chord, or play a ring in turn.',
      ),
    ).toBeVisible()
    await page.keyboard.press('ArrowRight')
    await expect(
      card.getByText(
        "Pick a chord, a scale or a key's degrees, then the key and type. It shows on the piano or the staff with its fingering; tap it to hear it.",
      ),
    ).toBeVisible()
  })

  test("the picture takes the card's leftover height, its chord centred", async ({
    page,
  }) => {
    await page.goto('/exercises')
    const card = page.locator('[data-card]:not([aria-hidden])')
    const frame = card.locator('.staff-thumbnail')
    await expect(deck(page)).toHaveAttribute('data-drill', 'notes-treble')
    const notes = (await frame.boundingBox())!
    const height = (await card.boundingBox())!.height
    await deck(page).focus()
    await page.keyboard.press('ArrowDown')
    await page.keyboard.press('ArrowDown')
    await expect(deck(page)).toHaveAttribute('data-topic', 'Theory')
    await settle(page, 'chords-triads')
    // the same card height, the leftover in the picture
    expect((await card.boundingBox())!.height).toBe(height)
    const chords = (await frame.boundingBox())!
    expect(chords.height).toBeGreaterThanOrEqual(notes.height)
    const chord = (await frame.locator('.chord').boundingBox())!
    expect(
      Math.abs(chord.x + chord.width / 2 - (chords.x + chords.width / 2)),
    ).toBeLessThan(chords.width * 0.05)
    // the staff's window has a space above and below it, so its middle is
    // the staff's
    const staff = (await frame.locator('svg[style*="--spaces"]').boundingBox())!
    expect(
      Math.abs(staff.y + staff.height / 2 - (chords.y + chords.height / 2)),
    ).toBeLessThan(2)
  })

  test('Device view Desktop keeps the page', async ({ page }) => {
    await setDeviceView(page, 'Desktop')
    await page.goto('/exercises')
    await expect(
      page.getByRole('heading', { level: 2, name: /Note reading/ }),
    ).toBeVisible()
    await expect(deck(page)).toHaveCount(0)
  })
})

test.describe('on a short phone', () => {
  test.use({ viewport: SHORT_PHONE, hasTouch: true, isMobile: true })

  test('the deck fits so nothing scrolls', async ({ page }) => {
    await page.goto('/exercises')
    await expect(deck(page)).toBeVisible()
    await expect(
      page.locator('[data-card]:not([aria-hidden])').getByTestId('card-hint'),
    ).toHaveText('Tap to select mode')
    // every topic's cards have the same height, so none scrolls
    const main = page.locator('main')
    await deck(page).focus()
    for (const topic of ['Key signatures', 'Theory', 'Cheat sheets']) {
      expect(
        await main.evaluate((el) => el.scrollHeight - el.clientHeight),
      ).toBeLessThanOrEqual(0)
      await page.keyboard.press('ArrowDown')
      await expect(deck(page)).toHaveAttribute('data-topic', topic)
    }
    expect(
      await main.evaluate((el) => el.scrollHeight - el.clientHeight),
    ).toBeLessThanOrEqual(0)
  })
})

test.describe('at phone width with a mouse', () => {
  test.use({ viewport: PHONE, deviceView: 'auto' })

  test('Exercises keeps the page', async ({ page }) => {
    await page.goto('/exercises')
    await expect(
      page.getByRole('heading', { level: 2, name: /Note reading/ }),
    ).toBeVisible()
    await expect(deck(page)).toHaveCount(0)
  })

  test('Device view Phone shows the deck', async ({ page }) => {
    await setDeviceView(page, 'Phone')
    await page.goto('/exercises')
    await expect(deck(page)).toBeVisible()
  })
})

// every topic's drills in deck order
const CARDS = [
  ['Note reading', ['notes-treble', 'notes-bass', 'notes-mixed']],
  ['Key signatures', ['keys-sharps', 'keys-flats', 'keys-mixed']],
  ['Theory', ['chords-triads']],
  ['Cheat sheets', ['circle-of-fifths', 'chords-and-scales']],
] as const

/** How far the page scrolls: 0 once the deck fits. */
const overflow = (page: Page) =>
  page.locator('main').evaluate((el) => el.scrollHeight - el.clientHeight)

// Phone sizes at whole and fractional device pixel ratios (Pixel 10 is
// 412 wide at 2.625)
for (const [width, height, deviceScaleFactor] of [
  [412, 915, 2.625],
  [412, 923, 2.75],
  [412, 915, 3],
  [412, 915, 1.25],
  [412, 915, 1.5],
  [390, 700, 3],
  [375, 667, 2],
  [360, 760, 3],
  [360, 640, 3],
] as const)
  test.describe(`at ${width}×${height}, ${deviceScaleFactor}×`, () => {
    test.use({
      viewport: { width, height },
      deviceScaleFactor,
      hasTouch: true,
      isMobile: true,
    })

    test('every card holds its buttons and nothing scrolls', async ({
      page,
    }) => {
      await page.goto('/exercises')
      await expect(deck(page)).toHaveAttribute('data-drill', 'notes-treble')
      await expect.poll(() => overflow(page)).toBeLessThanOrEqual(0)
      await deck(page).focus()
      for (const [topic, drills] of CARDS) {
        await expect(deck(page)).toHaveAttribute('data-topic', topic)
        for (const drill of drills) {
          await expect(deck(page)).toHaveAttribute('data-drill', drill)
          await settle(page, drill)
          const card = page.locator(`[data-card="${drill}"]:not([aria-hidden])`)
          // the bottom line inside the card's padding
          const outside = await card.evaluate((el) => {
            const c = el.getBoundingClientRect()
            return [
              ...el.querySelectorAll(
                '[data-testid=card-actions] a, [data-testid=card-hint]',
              ),
            ]
              .map((a) => a.getBoundingClientRect())
              .filter(
                (a) =>
                  a.left < c.left + 15.5 ||
                  a.right > c.right - 15.5 ||
                  a.bottom > c.bottom - 15.5,
              ).length
          })
          expect(outside).toBe(0)
          expect(await overflow(page)).toBeLessThanOrEqual(0)
          await page.keyboard.press('ArrowRight')
        }
        await page.keyboard.press('ArrowDown')
      }
    })
  })

test.describe('screenshots', () => {
  test.use({
    viewport: { width: 412, height: 915 },
    deviceScaleFactor: 2.625,
    hasTouch: true,
    isMobile: true,
  })

  for (const colorScheme of ['light', 'dark'] as const)
    test(colorScheme, async ({ page }) => {
      test.skip(!process.env.DECK_SHOTS, 'screenshots on request')
      await page.emulateMedia({ colorScheme })
      await page.goto('/exercises')
      await expect(
        deck(page).locator('[data-card] .paper svg').first(),
      ).toBeVisible()
      // a note drill, Theory and the cheat sheets, on a Pixel 10 and a small
      // phone
      const shots = async (name: string, card: string) => {
        await expect(
          deck(page).locator(`[data-card="${card}"]:not([aria-hidden])`),
        ).toBeVisible()
        await expect(
          deck(page).locator('[data-card]:not([aria-hidden])'),
        ).toHaveCount(1)
        await expect.poll(() => overflow(page)).toBeLessThanOrEqual(0)
        await settle(page)
        await page.screenshot({
          path: `${process.env.DECK_SHOTS}/deck-${name}-412x915-${colorScheme}.png`,
        })
        await page.setViewportSize({ width: 360, height: 640 })
        await expect(page.locator('[data-compact]')).toHaveCount(1)
        await expect.poll(() => overflow(page)).toBeLessThanOrEqual(0)
        await page.screenshot({
          path: `${process.env.DECK_SHOTS}/deck-${name}-360x640-${colorScheme}.png`,
        })
        await page.setViewportSize({ width: 412, height: 915 })
        await expect(page.locator('[data-compact]')).toHaveCount(0)
      }
      await shots('notes', 'notes-treble')
      await deck(page).focus()
      await page.keyboard.press('ArrowDown')
      await page.keyboard.press('ArrowDown')
      await expect(deck(page)).toHaveAttribute('data-topic', 'Theory')
      await shots('theory', 'chords-triads')
      await page.keyboard.press('ArrowDown')
      await expect(deck(page)).toHaveAttribute('data-topic', 'Cheat sheets')
      await shots('circle', 'circle-of-fifths')
      await page.keyboard.press('ArrowRight')
      await shots('chords-and-scales', 'chords-and-scales')
      await page.getByTestId('deck-topic').click()
      const menu = page.getByRole('menu')
      await expect(menu).toBeVisible()
      await menu.evaluate((el) =>
        Promise.all(el.getAnimations().map((a) => a.finished)),
      )
      await page.screenshot({
        path: `${process.env.DECK_SHOTS}/deck-menu-${colorScheme}.png`,
      })
    })
})
