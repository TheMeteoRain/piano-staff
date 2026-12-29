import { expect, type Page } from '@playwright/test'

// The pieces the setup project (pieces.setup.ts) imports once per browser
// through the real import UI. Specs that `test.use(storedPieces)` start with
// them in the library.
export const FIXTURES = 'packages/engine/test/fixtures'

/** A two-hand piano piece of `count` four-quarter measures, C E G E in each
 * hand, at a quarter = 240. */
export function longPiece(count: number) {
  const note = (step: string, octave: number, staff: number) =>
    `<note><pitch><step>${step}</step><octave>${octave}</octave></pitch><duration>1</duration><type>quarter</type><staff>${staff}</staff></note>`
  const hand = (staff: number, octave: number) =>
    ['C', 'E', 'G', 'E'].map((s) => note(s, octave, staff)).join('')
  const bars = Array.from(
    { length: count },
    (_, i) =>
      `<measure number="${i + 1}">${i === 0 ? '<attributes><divisions>1</divisions><time><beats>4</beats><beat-type>4</beat-type></time><staves>2</staves><clef number="1"><sign>G</sign><line>2</line></clef><clef number="2"><sign>F</sign><line>4</line></clef></attributes><sound tempo="240"/>' : ''}${hand(1, 5)}<backup><duration>4</duration></backup>${hand(2, 3)}</measure>`,
  )
  return `<?xml version="1.0"?><score-partwise version="4.0"><part-list><score-part id="P1"><part-name>Piano</part-name></score-part></part-list><part id="P1">${bars.join('')}</part></score-partwise>`
}

/** New piece in the Library: a menu, or a sheet of buttons on a phone. */
export async function newPieceBy(page: Page, way: 'import' | 'write') {
  await page.getByRole('button', { name: 'New score', exact: true }).click()
  const name = way === 'import' ? /^Import a score/ : /^Write from scratch/
  await page.getByRole('menuitem', { name }).or(page.getByRole('button', { name })).click()
}

/** The stored pieces, by the title the Library shows: a fixture file, or a
 * generated one (file name and MusicXML). */
export const PIECES = {
  // a song: voice on staff 1, the piano's right hand on 2 and left hand on 3
  brahms: {
    title: 'Scheiden und Meiden',
    file: `${FIXTURES}/brahms-op19-2-scheiden-und-meiden.mxl`,
  },
  long: { title: 'long', name: 'long.musicxml', xml: longPiece(120) },
  short: { title: 'short', name: 'short.musicxml', xml: longPiece(8) },
} as const

export type StoredPiece = keyof typeof PIECES

export const stateFile = (browser: string) => `e2e/.state/${browser}.json`

/** test.use(storedPieces) starts each test with the stored pieces. */
export const storedPieces = {
  storageState: async (
    { browserName }: { browserName: string },
    use: (path: string) => Promise<void>,
  ) => use(stateFile(browserName)),
}

/** A piece in the Library's list: its tile, whichever way it is shown. */
export const tile = (page: Page, title: string) =>
  page
    .getByRole('list', { name: 'Scores', exact: true })
    .getByRole('listitem')
    .filter({
      has: page
        .getByRole('button', { name: new RegExp(`^${title}`) })
        .or(page.getByRole('checkbox', { name: new RegExp(`^${title}`) })),
    })

/** What the app keeps in one of its stores. */
export const stored = (page: Page, store: string) =>
  page.evaluate(async (store) => {
    const db = await new Promise<IDBDatabase>((resolve, reject) => {
      const open = indexedDB.open('musical-sight')
      open.onsuccess = () => resolve(open.result)
      open.onerror = () => reject(open.error)
    })
    const all = await new Promise<Record<string, unknown>[]>((resolve) => {
      const read = db.transaction(store).objectStore(store).getAll()
      read.onsuccess = () => resolve(read.result)
    })
    db.close()
    return all
  }, store)

/** The bar at the bottom with the piece picked in a list. */
export const player = (page: Page) => page.getByRole('region', { name: 'Player' })

/** Opens a piece from the Library, as a learner does: pressing it, then
 * Open in the player bar. */
export async function openFromLibrary(page: Page, title: string) {
  await tile(page, title).getByRole('button', { name: new RegExp(`^${title}`) }).click()
  await player(page)
    .getByRole('button', { name: 'Open', exact: true })
    .click()
}

/** Opens a stored piece on Practice, once its sheet shows. A file path
 * imports that file through the Library first. */
export async function openPiece(
  page: Page,
  piece: StoredPiece | string = 'brahms',
) {
  await page.setViewportSize({ width: 1180, height: 820 })
  if (piece in PIECES) {
    // from the Library, as a learner gets there
    await page.goto('/')
    await openFromLibrary(page, PIECES[piece as StoredPiece].title)
  } else {
    await page.goto('/')
    await page.getByTestId('import-input').setInputFiles(piece)
    await page.getByRole('button', { name: 'Add to library' }).click()
    await expect(page.getByRole('status')).toContainText(
      'added to your library',
      { timeout: 30_000 },
    )
    // the piece just imported is in the player bar
    await player(page).getByRole('button', { name: 'Open', exact: true }).click()
  }
  await expect(page.locator('.score-page svg').first()).toBeVisible({
    timeout: 60_000,
  })
  // engraved for the sheet's size, not still being laid out again
  await expect(page.getByTestId('score')).toHaveAttribute('aria-busy', 'false')
}

/** Opens a piece as openPiece does, and waits for the piano samples too, which
 * load after the score: playing needs both. */
export async function openPieceToPlay(
  page: Page,
  piece: StoredPiece | string = 'brahms',
) {
  await openPiece(page, piece)
  await expect(page.getByTestId('play')).not.toHaveAttribute(
    'aria-busy',
    'true',
    { timeout: 60_000 },
  )
}
