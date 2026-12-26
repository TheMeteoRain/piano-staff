import { expect, test, type Page } from './test'

// Exercises on a phone: a card for each exercise, two to a row, and a sheet
// with the modes of the one pressed.

const cards = (page: Page) => page.getByRole('main').getByRole('listitem')
const sheet = (page: Page) => page.getByRole('dialog')

// (Pixel 10 is 412 wide at 2.625)
for (const [width, height, deviceScaleFactor] of [
  [412, 915, 2.625],
  [390, 844, 3],
  [360, 640, 3],
] as const)
  test.describe(`at ${width}×${height}, ${deviceScaleFactor}×`, () => {
    test.use({ viewport: { width, height }, deviceScaleFactor, hasTouch: true, isMobile: true })

    test('every exercise is a card of its own, two to a row', async ({ page }) => {
      await page.goto('/exercises')
      await expect(cards(page)).toHaveCount(9)
      const boxes = await cards(page).evaluateAll((els) =>
        els.map((el) => {
          const { left, right, top, bottom } = el.getBoundingClientRect()
          return { left, right, top, bottom, spills: el.scrollWidth > el.clientWidth }
        }),
      )
      // Reading music has 4, Keys and scales 5
      for (const row of [[0, 1], [2, 3], [4, 5], [6, 7]] as const) {
        const [a, b] = row.map((i) => boxes[i]!) as [(typeof boxes)[0], (typeof boxes)[0]]
        expect(a.top).toBe(b.top)
        expect(b.left - a.right).toBeGreaterThanOrEqual(11)
      }
      expect(boxes[2]!.top - boxes[0]!.bottom).toBeGreaterThanOrEqual(11)
      expect(boxes.filter((b) => b.spills || b.left < 0 || b.right > width)).toEqual([])
    })
  })

test.describe('pressing a card', () => {
  test.use({ viewport: { width: 390, height: 844 }, hasTouch: true, isMobile: true })

  test('a sheet offers its modes, each opening its page', async ({ page }) => {
    for (const [mode, url] of [
      ['Play', /\/exercises\/notes-treble$/],
      ['Flash cards', /\/exercises\/notes-treble\/cards$/],
      ['Look up', /\/cheat-sheets\/notes-on-the-staff\?topic=notes-treble$/],
    ] as const) {
      await page.goto('/exercises')
      await page.getByRole('button', { name: 'Treble clef', exact: true }).tap()
      await expect(sheet(page).getByRole('heading', { name: 'Treble clef' })).toBeVisible()
      await expect(page.getByRole('menu')).toHaveCount(0)
      await sheet(page).getByRole('link', { name: new RegExp(`^${mode}`) }).tap()
      await expect(page).toHaveURL(url)
    }
  })

  test('key signatures have no Play; Chords starts at once', async ({ page }) => {
    await page.goto('/exercises')
    await page.getByRole('button', { name: 'All keys', exact: true }).tap()
    await expect(sheet(page).getByRole('link')).toHaveText([/^Flash cards/, /^Look up/])
    await page.keyboard.press('Escape')
    await expect(sheet(page)).toHaveCount(0)
    await page.getByRole('link', { name: 'Chords', exact: true }).tap()
    await expect(page).toHaveURL(/\/exercises\/chords-triads$/)
  })
})
