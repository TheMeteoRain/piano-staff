import { expect, test } from './test'

test('fewer exercises stand on a row in a narrower window', async ({ page }) => {
  await page.goto('/exercises')
  const keys = page.getByRole('list', { name: 'Keys and scales' }).getByRole('listitem')
  await expect(keys).toHaveCount(5)
  for (const [width, inRow] of [[1440, 5], [1180, 4], [730, 3]] as const) {
    await page.setViewportSize({ width, height: 900 })
    await expect
      .poll(async () => {
        const boxes = await Promise.all((await keys.all()).map((k) => k.boundingBox()))
        return boxes.filter((b) => Math.abs(b!.y - boxes[0]!.y) < 2).length
      })
      .toBe(inRow)
  }
})
