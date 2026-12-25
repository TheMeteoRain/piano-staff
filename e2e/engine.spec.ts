import { expect, test, type Page } from './test'

const FIXTURES = 'packages/engine/test/fixtures'
const position = async (page: Page) =>
  Number(await page.getByTestId('position').textContent())

async function open(page: Page, file: string) {
  await page.goto('/dev/engine')
  await page.getByTestId('file').setInputFiles(`${FIXTURES}/${file}`)
  // the piano samples load after the score; playing needs both
  await expect(page.getByTestId('ready')).toBeVisible({ timeout: 60_000 })
}

test('loads, engraves and plays a score', async ({ page }) => {
  await open(page, 'schumann-op25-18-venetianische-lieder-2.mxl')
  await expect(page.getByTestId('title')).toContainText('Schumann')
  await expect(
    page.getByTestId('page').locator('svg g.note').first(),
  ).toBeVisible()

  await page.getByTestId('play').click()
  await expect
    .poll(() => position(page), { timeout: 15_000 })
    .toBeGreaterThan(500)

  await page.getByTestId('pause').click()
  // the readout updates once per frame; let it catch up before comparing
  await page.waitForTimeout(200)
  const paused = await position(page)
  await page.waitForTimeout(500)
  expect(await position(page)).toBe(paused)

  // resumes where it paused
  await page.getByTestId('play').click()
  await expect.poll(() => position(page)).toBeGreaterThan(paused)
  await page.getByTestId('stop').click()
  await expect.poll(() => position(page)).toBe(0)
})

test('switches to continuous layout and toggles practice tools', async ({
  page,
}) => {
  await open(page, 'schumann-op48-04-wenn-ich-in-deine-augen-seh.musicxml')
  await page.getByTestId('continuous').click()
  await expect(page.getByTestId('continuous')).toHaveText('continuous')
  await expect(page.getByTestId('page').locator('svg').first()).toBeVisible()
  await page.getByTestId('mute-rh').click()
  await page.getByTestId('metronome').click()
  await page.getByTestId('tempo').selectOption('0.5')
  await page.getByTestId('play').click()
  await expect
    .poll(() => position(page), { timeout: 15_000 })
    .toBeGreaterThan(200)
  await expect(page.getByTestId('error')).toHaveCount(0)
})

test('rejects a file that is not a score', async ({ page }) => {
  await page.goto('/dev/engine')
  await page.getByTestId('file').setInputFiles({
    name: 'notes.musicxml',
    mimeType: 'text/xml',
    buffer: Buffer.from('not a score'),
  })
  await expect(page.getByTestId('error')).toBeVisible({ timeout: 30_000 })
})
