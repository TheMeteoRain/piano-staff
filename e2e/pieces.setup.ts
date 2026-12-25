import { expect, test as setup } from './test'
import { PIECES, stateFile } from './pieces'

// Imports the stored pieces through the real import UI once per browser and
// saves the browser's storage (IndexedDB included) for the specs that
// test.use(storedPieces). Rebuilt every run, so a database upgrade is safe.
setup('imports the stored pieces', async ({ page, browserName }) => {
  setup.setTimeout(120_000)
  await page.goto('/')
  for (const piece of Object.values(PIECES)) {
    await page.getByTestId('import-input').setInputFiles(
      'file' in piece
        ? piece.file
        : {
            name: piece.name,
            mimeType: 'application/xml',
            buffer: Buffer.from(piece.xml),
          },
    )
    await page.getByRole('button', { name: 'Add to library' }).click()
    await expect(page.getByRole('status')).toHaveText(
      `${piece.title} was added to your library`,
      { timeout: 30_000 },
    )
  }
  // imports start in Backlog; the specs start with every piece in Learning
  const count = Object.keys(PIECES).length
  const stages = page.getByRole('group', { name: 'Stage' })
  await stages.getByRole('button', { name: `Backlog ${count}` }).click()
  await page.getByRole('button', { name: 'Select', exact: true }).click()
  await page.getByRole('button', { name: `Select all ${count}` }).click()
  await page.getByRole('toolbar', { name: 'Chosen pieces' }).getByRole('button', { name: 'Move' }).click()
  await page.getByRole('menuitemcheckbox', { name: 'Learning' }).click()
  await expect(stages.getByRole('button', { name: `Learning ${count}` })).toBeVisible()
  await page
    .context()
    .storageState({ path: stateFile(browserName), indexedDB: true })
})
