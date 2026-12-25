import { expect, test, type Page } from './test'
import { PIECES, storedPieces, newPieceBy } from './pieces'

// Helper guides (DESIGN.md, Helper guides): the guide for New piece with an
// empty Library, the photos heads-up after the first MusicXML import, the
// tip on the UI kit, and Settings › App › Tips and guides.
test.use({ guides: true })

const FIXTURES = 'packages/engine/test/fixtures'
const GUIDE = 'Bring in a piece to practise'
const HEADS_UP = 'Photos and PDFs work too'

async function newPiece(page: Page) {
  await page.goto('/')
  await expect(page.getByText('No scores yet')).toBeVisible()
  await newPieceBy(page, 'write')
}

const BRAHMS = [
  'brahms-op19-2-scheiden-und-meiden.mxl',
  'Scheiden und Meiden',
] as const
const SCHUMANN = [
  'schumann-op48-04-wenn-ich-in-deine-augen-seh.musicxml',
  'Wenn ich in deine Augen seh',
] as const

async function importFixture(
  page: Page,
  [file, title]: readonly [string, string],
) {
  await page.getByTestId('import-input').setInputFiles(`${FIXTURES}/${file}`)
  await page.getByRole('button', { name: 'Add to library' }).click()
  await expect(
    page.getByText(new RegExp(`^${title}.? was added to your library$`)),
  ).toBeAttached({
    timeout: 30_000,
  })
}

test.beforeEach(async ({ page }) => {
  await page.addInitScript(() =>
    localStorage.setItem(
      'dev:fake-photo-reader',
      '{}',
    ),
  )
  await page.setViewportSize({ width: 1180, height: 820 })
})

test('New piece with an empty Library steers to Import, once', async ({
  page,
}) => {
  await newPiece(page)
  const guide = page.getByRole('dialog', { name: GUIDE })
  await expect(guide).toContainText(
    'New piece is for writing music from scratch in the editor.',
  )
  await guide.getByRole('button', { name: 'Import a piece' }).click()
  await expect(guide).toBeHidden()
  await expect(page.getByRole('dialog', { name: /Import/ })).toBeVisible()
  await expect(page).toHaveURL(/\/$/)

  // shown once: New piece now goes straight to the editor
  await newPiece(page)
  await expect(page.getByRole('dialog', { name: 'New piece' })).toBeVisible()
  await expect(page.getByRole('dialog', { name: GUIDE })).toHaveCount(0)
})

test('Write a new piece anyway, or Escape, opens the New piece dialog', async ({
  page,
}) => {
  await newPiece(page)
  await page
    .getByRole('dialog', { name: GUIDE })
    .getByRole('button', { name: 'Write a new piece anyway' })
    .click()
  await expect(page.getByRole('dialog', { name: 'New piece' })).toBeVisible()

  // Escape means the same, once Show tips again brought the guide back
  await page.goto('/settings')
  await page.getByRole('button', { name: 'Show again' }).click()
  await expect(page.getByRole('button', { name: 'Show again' })).toBeDisabled()
  // the empty Library's own Write a new piece row asks the same
  await page.goto('/')
  await page.getByRole('button', { name: 'Write a new piece' }).click()
  await expect(page.getByRole('dialog', { name: GUIDE })).toBeVisible()
  await page.keyboard.press('Escape')
  await expect(page.getByRole('dialog', { name: 'New piece' })).toBeVisible()
})

test('the first MusicXML import shows the photos heads-up; Show me opens Import on photos', async ({
  page,
}) => {
  await page.goto('/')
  await importFixture(page, BRAHMS)
  const headsUp = page.getByRole('status').filter({ hasText: HEADS_UP })
  await expect(headsUp).toContainText(
    'Maestro can transcribe printed music from photos, screenshots or a PDF into a piece you can practise.',
  )
  await headsUp.getByRole('button', { name: 'Show me' }).click()
  await expect(headsUp).toBeHidden()
  const dialog = page.getByRole('dialog', { name: /Import/ })
  await expect(
    dialog.getByRole('button', { name: 'Choose files' }),
  ).toBeFocused()
  await page.keyboard.press('Escape')

  // shown once
  await importFixture(page, SCHUMANN)
  await expect(page.getByText(HEADS_UP)).toHaveCount(0)
})

test('closing the heads-up is remembered', async ({ page }) => {
  await page.goto('/')
  await importFixture(page, BRAHMS)
  const headsUp = page.getByRole('status').filter({ hasText: HEADS_UP })
  await headsUp.getByRole('button', { name: 'Dismiss' }).click()
  await expect(headsUp).toBeHidden()
  await page.reload()
  await importFixture(page, SCHUMANN)
  await expect(page.getByText(HEADS_UP)).toHaveCount(0)
})

test('Tips and guides off hides them; Settings search finds both rows', async ({
  page,
}) => {
  await page.goto('/settings')
  const search = page.getByRole('searchbox', { name: /Search/ })
  await search.fill('tips')
  await expect(page.getByText('Tips and guides', { exact: true })).toBeVisible()
  await expect(page.getByText('Show tips again', { exact: true })).toBeVisible()
  const tips = page.getByRole('switch', { name: 'Tips and guides' })
  await expect(tips).toBeChecked()
  await tips.click()
  await expect(tips).not.toBeChecked()

  await newPiece(page)
  await expect(page.getByRole('dialog', { name: 'New piece' })).toBeVisible()
  await expect(page.getByRole('dialog', { name: GUIDE })).toHaveCount(0)

  await page.goto('/')
  await importFixture(page, BRAHMS)
  await expect(page.getByText(HEADS_UP)).toHaveCount(0)
})

test('a tip rings its control, which keeps focus, and goes on Got it, Escape or use', async ({
  page,
}) => {
  await page.goto('/dev/ui')
  const control = page.getByRole('button', { name: 'Write notes' })
  const show = page.getByRole('button', { name: 'Show tip' })
  const tip = page
    .getByRole('status')
    .filter({ hasText: 'Clicks select in this mode.' })

  await show.click()
  await expect(tip).toBeVisible()
  await expect(control).toHaveAttribute('data-tip-target', '')
  await expect(show).toBeFocused()
  await tip.getByRole('button', { name: 'Got it' }).click()
  await expect(tip).toBeHidden()
  await expect(control).not.toHaveAttribute('data-tip-target')

  await show.click()
  await page.keyboard.press('Escape')
  await expect(tip).toBeHidden()

  await show.click()
  await control.click()
  await expect(tip).toBeHidden()

  await show.click()
  await tip.getByRole('button', { name: 'Turn it on' }).click()
  await expect(
    page.getByRole('button', { name: 'Writing notes' }),
  ).toBeVisible()
})

test.describe('in the editor', () => {
  test.use(storedPieces)

  test('three clicks on empty staff in select mode point at Write notes', async ({
    page,
  }) => {
    test.setTimeout(120_000)
    await page.goto('/')
    // the stored pieces were saved with guides off
    await page.evaluate(() =>
      localStorage.setItem('preferences.tipsAndGuides', 'true'),
    )
    await page.reload()
    await page
      .getByRole('button', { name: `More for ${PIECES.short.title}` })
      .first()
      .click()
    await page.getByRole('menuitem', { name: 'Edit' }).click()
    await expect(page.getByTestId('caret')).toBeVisible({ timeout: 60_000 })

    const write = page.getByTestId('write-notes')
    const tip = page
      .getByRole('status')
      .filter({ hasText: 'Clicks select in this mode.' })
    // above the first staff of measure 2
    const lines = page
      .locator('.score-page g.measure')
      .nth(1)
      .locator('g.staff')
      .first()
      .locator(':scope > path')
    const top = (await lines.first().boundingBox())!
    const click = (dx: number) =>
      page.mouse.click(top.x + top.width / 2 + dx, top.y - 12)
    await click(0)
    await click(8)
    await expect(tip).toHaveCount(0)
    await click(16)
    await expect(tip).toContainText(
      'Clicks select in this mode. To write notes with the mouse, turn on Write notes (N).',
    )
    await expect(write).toHaveAttribute('data-tip-target', '')
    await tip.getByRole('button', { name: 'Turn it on' }).click()
    await expect(tip).toBeHidden()
    await expect(write).toHaveAttribute('aria-pressed', 'true')
    await expect(write).not.toHaveAttribute('data-tip-target')

    // shown once
    await page.keyboard.press('Escape')
    await expect(write).toHaveAttribute('aria-pressed', 'false')
    for (const dx of [0, 8, 16]) await click(dx)
    await expect(tip).toHaveCount(0)
  })
})
