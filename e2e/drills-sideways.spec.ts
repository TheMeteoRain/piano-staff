import { expect, test } from './test'

// A drill on a phone held sideways: the staff on the left, the answers on the
// right, everything on the screen at once. And no staff is cut off by its card.

for (const [width, height] of [
  [844, 390],
  [667, 375],
  [568, 320],
] as const)
  test.describe(`at ${width}×${height}`, () => {
    test.use({ viewport: { width, height }, hasTouch: true, isMobile: true })

    for (const drill of [
      'notes-treble',
      'notes-mixed',
      'keys-sharps',
      'chords-triads',
    ])
      test(`${drill} has the staff left and the answers right`, async ({
        page,
      }) => {
        await page.goto(`/exercises/${drill}?seed=1`)
        const answers = page.getByRole('group', { name: 'Answers' })
        const staff = page.locator('.paper svg').first()
        await expect(answers).toBeVisible()
        await expect(staff).toBeVisible()
        const card = (await page.locator('.paper').boundingBox())!
        const drawn = (await staff.boundingBox())!
        const side = (await answers.boundingBox())!
        expect(card.x + card.width).toBeLessThan(side.x)
        expect(drawn.height).toBeGreaterThan(50)
        expect(drawn.y).toBeGreaterThanOrEqual(card.y)
        expect(drawn.y + drawn.height).toBeLessThanOrEqual(card.y + card.height)
        for (const button of await page
          .getByRole('main')
          .getByRole('button')
          .all()) {
          const box = (await button.boundingBox())!
          expect(box.y + box.height).toBeLessThanOrEqual(height)
          expect(box.x + box.width).toBeLessThanOrEqual(width)
        }
      })
  })

test('a key with one sharp fits its card on a laptop', async ({ page }) => {
  await page.setViewportSize({ width: 1366, height: 625 })
  await page.goto('/exercises/keys-sharps?seed=1')
  const drawn = (await page.locator('.paper svg').first().boundingBox())!
  const card = (await page.locator('.paper').boundingBox())!
  expect(drawn.y).toBeGreaterThanOrEqual(card.y)
  expect(drawn.y + drawn.height).toBeLessThanOrEqual(card.y + card.height)
})
