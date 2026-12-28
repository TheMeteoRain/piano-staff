import { expect, test, type Page } from './test'
import { fakeMidi } from './fake-midi'
import { openFromLibrary, PIECES, openPiece, storedPieces, type StoredPiece, newPieceBy } from './pieces'

// engraving takes a while on a cold start
test.describe.configure({ timeout: 120_000 })
test.use(storedPieces)

/** A stored piece's menu item in the Library (its card's ⋯ menu). */
async function pieceMenu(page: Page, title: string, item: string) {
  await page.getByRole('button', { name: `More for ${title}` }).first().click()
  await page.getByRole('menuitem', { name: item }).click()
}

/** Opens a stored piece in the editor from its menu in the Library, once
 * its pages and the caret show. */
async function openEditor(page: Page, piece: StoredPiece = 'short') {
  await page.setViewportSize({ width: 1180, height: 820 })
  await page.goto('/')
  await pieceMenu(page, PIECES[piece].title, 'Edit')
  await expect(page.getByTestId('caret')).toBeVisible({ timeout: 60_000 })
}

// the rests and notes in the first measure's upper staff
const firstStaff = (page: Page) =>
  page.locator('.score-page g.measure').first().locator('g.staff').first()
const rests = (page: Page) => firstStaff(page).locator('g.rest')
const saveLine = (page: Page) => page.getByTestId('save-line')
/** Waits until the unsaved edits are kept on the device as the piece's
 * draft. */
const drafted = (page: Page) =>
  expect
    .poll(() =>
      page.evaluate(async () => {
        const db = await new Promise<IDBDatabase>((resolve, reject) => {
          const open = indexedDB.open('musical-sight')
          open.onsuccess = () => resolve(open.result)
          open.onerror = () => reject(open.error)
        })
        const read = db.transaction('drafts').objectStore('drafts').count()
        const count = await new Promise<number>(
          (resolve) => (read.onsuccess = () => resolve(read.result)),
        )
        db.close()
        return count
      }),
    )
    .toBe(1)

test('types notes at the caret, which replace what is there', async ({
  page,
}) => {
  await openEditor(page)
  await expect(page.getByTestId('status-line')).toContainText(
    'Measure 1 · beat 1 · voice 1 ·',
  )
  await expect(rests(page)).toHaveCount(0)
  // an eighth D over the quarter C leaves an eighth rest after it
  await page.keyboard.press('4')
  await expect(page.getByTestId('length-eighth')).toHaveAttribute(
    'aria-pressed',
    'true',
  )
  await page.keyboard.press('n')
  await page.keyboard.press('d')
  await expect(rests(page)).toHaveCount(1)
  // the note just added is drawn in the accent, and its key is lit
  await expect(page.locator('.score-page .just-added')).toHaveCount(1)
  await expect(page.getByRole('button', { name: 'D5' })).toHaveClass(
    /ring-piano-correct/,
  )
  // a length key changes the note just added: back to a quarter
  await page.keyboard.press('5')
  await expect(rests(page)).toHaveCount(0)
  await expect(page.getByTestId('status-line')).toContainText('beat 2')
  // Shift adds to the chord
  await page.keyboard.press('Shift+F')
  await expect(page.locator('.score-page .just-added')).toHaveCount(2)
})

test('with nothing to save, Open opens the score, and back there goes to the Library', async ({ page }) => {
  await openEditor(page)
  await page.getByTestId('open').click()
  await expect(page).toHaveURL(/\/practice\//)
  await page.goBack()
  await expect(page.getByRole('heading', { level: 1 })).toHaveText('Library')
})

test('undoes and redoes; Ctrl S saves and Save saves and leaves', async ({
  page,
}) => {
  await openEditor(page)
  const save = page.getByTestId('save')
  await expect(saveLine(page)).toHaveText('Editing · no changes yet')
  await expect(page.getByTestId('open')).toBeVisible()
  await expect(save).toHaveCount(0)
  await page.keyboard.press('4')
  await page.keyboard.press('n')
  await page.keyboard.press('d')
  await expect(rests(page)).toHaveCount(1)
  await expect(saveLine(page)).toHaveText('Editing · unsaved changes')
  // undoing back to the last save is nothing to save
  await page.keyboard.press('Control+z')
  await expect(rests(page)).toHaveCount(0)
  await expect(page.getByTestId('open')).toBeVisible()
  await expect(save).toHaveCount(0)
  await page.getByRole('button', { name: 'Redo' }).click()
  await expect(rests(page)).toHaveCount(1)
  await page.keyboard.press('Control+s')
  await expect(saveLine(page)).toHaveText(/^Editing · saved at \d\d:\d\d$/)
  await expect(page.getByTestId('open')).toBeVisible()
  await expect(save).toHaveCount(0)
  await page.reload()
  await expect(page.getByTestId('caret')).toBeVisible({ timeout: 60_000 })
  await expect(rests(page)).toHaveCount(1)
  await expect(page.getByRole('dialog')).toHaveCount(0)
  // nothing to undo in a new visit
  await expect(page.getByRole('button', { name: 'Undo' })).toBeDisabled()
  // Save leaves, back to the Library it was opened from
  await page.keyboard.press('n')
  await page.keyboard.press('e')
  await save.click()
  await expect(page).toHaveURL(/\/$/)
  await pieceMenu(page, PIECES.short.title, 'Edit')
  await expect(page.getByTestId('caret')).toBeVisible({ timeout: 60_000 })
  await expect(rests(page)).toHaveCount(0)
})

test('Cancel with unsaved changes asks; Don’t save leaves the piece as it was', async ({
  page,
}) => {
  await openEditor(page)
  await page.keyboard.press('4')
  await page.keyboard.press('n')
  await page.keyboard.press('d')
  await expect(rests(page)).toHaveCount(1)
  await page.getByRole('button', { name: 'Cancel' }).click()
  const ask = page.getByRole('dialog', { name: 'Save changes to short?' })
  await expect(ask).toContainText(
    'If you leave without saving, the changes since you last saved are lost.',
  )
  await ask.getByRole('button', { name: 'Keep editing' }).click()
  await expect(ask).toBeHidden()
  await expect(rests(page)).toHaveCount(1)
  // Library back asks too
  await page.getByRole('button', { name: 'Back to Library' }).click()
  await ask.getByRole('button', { name: 'Don’t save' }).click()
  await expect(page).toHaveURL(/\/$/)
  await pieceMenu(page, PIECES.short.title, 'Edit')
  await expect(page.getByTestId('caret')).toBeVisible({ timeout: 60_000 })
  await expect(rests(page)).toHaveCount(0)
  await expect(page.getByRole('dialog')).toHaveCount(0)
  // with nothing unsaved, Esc leaves at once
  await page.keyboard.press('Escape')
  await expect(page).toHaveURL(/\/$/)
})

test('a save that fails keeps the editor open with the edits, and Save tries again', async ({
  page,
}) => {
  // a store that fails: writing the piece's saved changes throws while
  // `failSave` is set (its drafts still save)
  await page.addInitScript(() => {
    const put = IDBObjectStore.prototype.put
    IDBObjectStore.prototype.put = function (...args: Parameters<typeof put>) {
      if ((window as unknown as { failSave?: boolean }).failSave && this.name === 'patches')
        throw new DOMException('The disk is full', 'QuotaExceededError')
      return put.apply(this, args)
    }
  })
  const failSave = (on: boolean) =>
    page.evaluate((v) => ((window as unknown as { failSave?: boolean }).failSave = v), on)
  await openEditor(page)
  await failSave(true)
  const save = page.getByTestId('save')
  await page.keyboard.press('4')
  await page.keyboard.press('n')
  await page.keyboard.press('d')
  await expect(rests(page)).toHaveCount(1)
  await drafted(page)

  await save.click()
  await expect(saveLine(page)).toHaveText('Couldn’t save · try again')
  await expect(saveLine(page)).toHaveCSS('font-weight', '600')
  await expect(page).toHaveURL(/\/edit\//)
  await expect(save).toBeEnabled()
  await expect(rests(page)).toHaveCount(1)

  // a Save from the leave dialog that fails closes it and says the same
  await page.getByRole('button', { name: 'Cancel' }).click()
  const ask = page.getByRole('dialog', { name: 'Save changes to short?' })
  await ask.getByRole('button', { name: 'Save', exact: true }).click()
  await expect(ask).toBeHidden()
  await expect(saveLine(page)).toHaveText('Couldn’t save · try again')
  await expect(page).toHaveURL(/\/edit\//)
  await drafted(page)

  // the next edit is unsaved changes again, and Save works once the store does
  await page.keyboard.press('e')
  await expect(saveLine(page)).toHaveText('Editing · unsaved changes')
  await failSave(false)
  await save.click()
  await expect(page).toHaveURL(/\/$/)
})

test('a score saved in another tab meanwhile is not written over: this one is saved as a copy', async ({
  page,
}) => {
  await openEditor(page)
  const other = await page.context().newPage()
  await other.goto(page.url())
  await expect(other.locator('.score-page').first()).toBeVisible()
  for (const tab of [other, page]) {
    await tab.keyboard.press('4')
    await tab.keyboard.press('n')
    await tab.keyboard.press(tab === page ? 'e' : 'd')
    await expect(rests(tab)).toHaveCount(1)
  }
  await other.getByTestId('save').click()
  await expect(other).toHaveURL(/\/$/)
  await other.close()

  await page.getByTestId('save').click()
  const ask = page.getByRole('dialog', { name: 'short was changed in another tab' })
  await expect(ask).toBeVisible()
  await expect(saveLine(page)).toHaveText('Changed elsewhere · not saved')
  await ask.getByRole('button', { name: 'Save as a copy' }).click()
  await expect(ask).toBeHidden()
  await expect(saveLine(page)).toHaveText(/saved at/)
  await expect(page.getByText('short (copy)').first()).toBeVisible()
  await page.reload()
  await expect(rests(page)).toHaveCount(1)
})

test('phone and portrait tablet top bars', async ({ page }) => {
  await openEditor(page)
  // portrait tablet: no ×, Cancel is the one way out; Listen as an icon, every control 44px
  await page.setViewportSize({ width: 834, height: 1194 })
  await expect(page.getByRole('button', { name: 'Back to Library' })).toHaveCount(0)
  const listen = page.getByRole('button', { name: 'Listen', exact: true })
  await expect(listen).toHaveText('')
  for (const control of [listen, page.getByRole('button', { name: 'Undo' }), page.getByTestId('open')])
    expect((await control.boundingBox())!.height).toBe(44)
  await expect(page.getByRole('group', { name: 'Zoom' })).toBeVisible()
  await expect(page.getByRole('button', { name: 'Cancel' })).toHaveCount(1)
  await expect(page.getByRole('button', { name: 'Cancel' })).toHaveText('Cancel')

  // phone: ×, the title, undo, ⋯ and Open; Redo, Listen and Zoom in the menu
  await page.setViewportSize({ width: 390, height: 844 })
  await expect(page.getByRole('button', { name: 'Redo' })).toHaveCount(0)
  await expect(page.getByRole('group', { name: 'Zoom' })).toHaveCount(0)
  expect((await page.getByTestId('open').boundingBox())!.height).toBe(36)
  await page.keyboard.press('4')
  await page.keyboard.press('n')
  await page.keyboard.press('d')
  await expect(rests(page)).toHaveCount(1)
  await page.getByRole('button', { name: 'More' }).click()
  const menu = page.getByRole('menu')
  await expect(menu.getByRole('menuitem', { name: 'Redo' })).toHaveAttribute('data-disabled', '')
  await expect(menu.getByRole('menuitem', { name: 'Listen' })).toBeVisible()
  await expect(menu.getByRole('group', { name: 'Zoom' })).toContainText('100%')
  await menu.getByRole('button', { name: 'Increase' }).click()
  await expect(menu.getByRole('group', { name: 'Zoom' })).toContainText('110%')
  await page.getByRole('button', { name: 'More' }).click()
  await expect(menu).toBeHidden()
  await page.getByRole('button', { name: 'Undo' }).click()
  await expect(rests(page)).toHaveCount(0)
  await page.getByRole('button', { name: 'More' }).click()
  await menu.getByRole('menuitem', { name: 'Redo' }).click()
  await expect(rests(page)).toHaveCount(1)
})

test('a reload keeps unsaved changes as a draft to restore or discard', async ({
  page,
}) => {
  await openEditor(page)
  await page.keyboard.press('4')
  await page.keyboard.press('n')
  await page.keyboard.press('d')
  await expect(rests(page)).toHaveCount(1)
  await drafted(page)
  await page.reload()
  const prompt = page.getByRole('dialog', { name: 'Restore unsaved changes?' })
  await expect(prompt).toContainText(
    /You have unsaved changes from today at \d\d:\d\d\. The editor closed before they were saved\./,
  )
  // the piece as last saved under it; Esc does nothing
  await expect(page.getByTestId('caret')).toBeVisible({ timeout: 60_000 })
  await expect(rests(page)).toHaveCount(0)
  await page.keyboard.press('Escape')
  await expect(prompt).toBeVisible()
  await prompt.getByRole('button', { name: 'Restore' }).click()
  await expect(rests(page)).toHaveCount(1)
  await expect(saveLine(page)).toHaveText('Editing · unsaved changes')
  await page.reload()
  await prompt.getByRole('button', { name: 'Discard' }).click()
  await expect(prompt).toBeHidden()
  await expect(page.getByTestId('caret')).toBeVisible({ timeout: 60_000 })
  await expect(rests(page)).toHaveCount(0)
  await page.reload()
  await expect(page.getByTestId('caret')).toBeVisible({ timeout: 60_000 })
  await expect(page.getByRole('dialog')).toHaveCount(0)
})

test('Practice plays the piece as last saved', async ({ page }) => {
  await openEditor(page)
  // measure 1's upper staff: an eighth D and an eighth rest over the C
  await page.keyboard.press('4')
  await page.keyboard.press('n')
  await page.keyboard.press('d')
  await page.getByTestId('save').click()
  await expect(page).toHaveURL(/\/$/)
  await openPiece(page, 'short')
  const first = page
    .locator('.score-page g.measure')
    .first()
    .locator('g.staff')
    .first()
  await expect(first.locator('g.rest')).toHaveCount(1)
})

test('takes notes from a MIDI keyboard and the on-screen piano', async ({
  page,
}) => {
  const midi = await fakeMidi(page)
  await openEditor(page)
  await page.keyboard.press('n')
  await midi.press(55)
  await midi.press(59)
  await midi.release(55)
  await midi.release(59)
  // G3 and B3 held together make a chord
  await expect(page.locator('.score-page .just-added')).toHaveCount(2)
  await expect(page.getByTestId('status-line')).toContainText('beat 2')
  await page.getByRole('button', { name: 'A4', exact: true }).click()
  await expect(page.getByTestId('status-line')).toContainText('beat 3')
  await expect(page.locator('.score-page .just-added')).toHaveCount(1)
})

test('the caret moves by note and measure, and a click places it', async ({
  page,
}) => {
  await openEditor(page)
  await page.keyboard.press('ArrowRight')
  await expect(page.getByTestId('status-line')).toContainText(
    'Measure 1 · beat 2',
  )
  await page.keyboard.press('Control+ArrowRight')
  await expect(page.getByTestId('status-line')).toContainText(
    'Measure 2 · beat 1',
  )
  // a click on the lower staff of measure 3, on its third note
  const note = page
    .locator('.score-page g.measure')
    .nth(2)
    .locator('g.staff')
    .nth(1)
    .locator('g.note .notehead')
    .nth(2)
  const box = (await note.boundingBox())!
  await page.mouse.click(box.x + box.width / 2, box.y + box.height / 2)
  await expect(page.getByTestId('status-line')).toContainText(
    'Measure 3 · beat 3',
  )
})

test('the caret survives the redraws after an edit', async ({ page }) => {
  await page.clock.install()
  await openEditor(page)
  await page.keyboard.press('ArrowRight')
  await page.keyboard.press('n')
  await page.keyboard.press('e')
  await expect(page.locator('.score-page .just-added')).toHaveCount(1)
  const caretX = () =>
    page
      .getByTestId('caret')
      .evaluate((el) => Math.round(el.getBoundingClientRect().left))
  const before = await caretX()
  // the line at once and the whole score after it; then, 2 s on, a fresh
  // layout
  await page.clock.runFor(2500)
  await expect(page.getByTestId('caret')).toBeVisible()
  await expect.poll(caretX).toBeGreaterThan(before - 3)
  expect(Math.abs((await caretX()) - before)).toBeLessThan(3)
  await expect(page.locator('.score-page .just-added')).toHaveCount(1)
})

test('New piece makes a piece to write in, in the Library once saved', async ({
  page,
}) => {
  await page.setViewportSize({ width: 1180, height: 820 })
  await page.goto('/')
  await newPieceBy(page, 'write')
  const dialog = page.getByRole('dialog', { name: 'New score' })
  await expect(dialog.getByRole('textbox', { name: 'Title' })).toBeFocused()
  await expect(dialog).toContainText(
    '32 measures to start · more are added as you write',
  )
  // a title is needed
  await dialog.getByRole('button', { name: 'Create' }).click()
  await expect(dialog).toContainText('Type a title to create the score')
  await page.keyboard.type('My étude')
  await dialog.getByRole('textbox', { name: 'Composer' }).fill('Me')
  await dialog.getByRole('combobox', { name: 'Time' }).selectOption('3/4')
  await dialog.getByRole('button', { name: 'Create' }).click()
  await expect(dialog).toBeHidden()
  await expect(page.getByTestId('caret')).toBeVisible({ timeout: 60_000 })
  await expect(page.getByTestId('status-line')).toContainText('0 of 3 beats')
  // never saved: Save is enabled before any edit
  await expect(page.getByTestId('save')).toBeEnabled()
  await page.keyboard.press('n')
  await page.keyboard.press('c')
  await expect(page.locator('.score-page .just-added')).toHaveCount(1)
  // Ctrl S puts it in the Library and gives it its own address
  await page.keyboard.press('Control+s')
  await expect(page).toHaveURL(/\/edit\/[\w-]{36}$/)
  await page.getByRole('button', { name: 'Back to Library' }).click()
  await expect(
    page
      .getByRole('list', { name: 'Scores' })
      .first()
      .getByRole('button', { name: /^My étude/ }),
  ).toBeVisible()
})

test('a new piece left with Don’t save leaves nothing behind', async ({
  page,
}) => {
  await page.setViewportSize({ width: 1180, height: 820 })
  await page.goto('/')
  const cards = page
    .getByRole('list', { name: 'Scores' })
    .first()
    .getByRole('listitem')
  await expect(cards.first()).toBeVisible()
  const count = await cards.count()
  await newPieceBy(page, 'write')
  const dialog = page.getByRole('dialog', { name: 'New score' })
  await dialog.getByRole('textbox', { name: 'Title' }).fill('Sketch')
  await dialog.getByRole('button', { name: 'Create' }).click()
  await expect(page.getByTestId('caret')).toBeVisible({ timeout: 60_000 })
  await page.keyboard.press('n')
  await page.keyboard.press('c')
  await page.getByRole('button', { name: 'Cancel' }).click()
  await page
    .getByRole('dialog', { name: 'Save changes to Sketch?' })
    .getByRole('button', { name: 'Don’t save' })
    .click()
  await expect(page).toHaveURL(/\/$/)
  await expect(cards).toHaveCount(count)
  // and no draft is offered the next time; untouched, it leaves at once
  await newPieceBy(page, 'write')
  await expect(dialog).toBeVisible()
  await dialog.getByRole('textbox', { name: 'Title' }).fill('Untouched')
  await dialog.getByRole('button', { name: 'Create' }).click()
  await expect(page.getByTestId('caret')).toBeVisible({ timeout: 60_000 })
  await expect(page.getByTestId('save')).toBeEnabled()
  await page.getByRole('button', { name: 'Cancel' }).click()
  await expect(page).toHaveURL(/\/$/)
  await expect(cards).toHaveCount(count)
})

test('Cancel leaves New piece without making anything', async ({ page }) => {
  await page.setViewportSize({ width: 1180, height: 820 })
  await page.goto('/')
  const pieces = page.getByRole('list', { name: 'Scores' }).first()
  await expect(pieces.getByRole('button', { name: /^short/ })).toBeVisible()
  const cards = pieces.getByRole('listitem')
  const count = await cards.count()
  await newPieceBy(page, 'write')
  // the dialog's Cancel: the top bar has one too, under the dialog once it
  // opens
  const dialog = page.getByRole('dialog', { name: 'New score' })
  await expect(dialog.getByRole('textbox', { name: 'Title' })).toBeFocused()
  await dialog.getByRole('button', { name: 'Cancel' }).click()
  await expect(page).toHaveURL(/\/$/)
  await expect(cards).toHaveCount(count)
})

test('a piece menu edits, renames and deletes the piece', async ({ page }) => {
  await openEditor(page)
  await page.getByRole('button', { name: 'Cancel' }).click()
  await pieceMenu(page, 'short', 'Details…')
  const details = page.getByRole('dialog', { name: 'Details' })
  await details.getByRole('textbox', { name: 'Title' }).fill('shorter')
  await details.getByRole('button', { name: 'Save' }).click()
  const pieces = page.getByRole('list', { name: 'Scores' }).first()
  await expect(pieces.getByRole('button', { name: /^shorter/ })).toBeVisible()
  await pieceMenu(page, 'shorter', 'Delete')
  await expect(pieces.getByRole('button', { name: /^shorter/ })).toHaveCount(0)
  await expect(pieces.getByRole('button', { name: /^long/ })).toBeVisible()
})

test('Edit on Practice opens the editor at the playhead’s measure', async ({
  page,
}) => {
  await openPiece(page, 'short')
  await page.keyboard.press('ArrowRight')
  await page.keyboard.press('ArrowRight')
  await expect(page.getByTestId('bar-readout')).toContainText('Measure 3')
  await page.getByRole('button', { name: 'More', exact: true }).click()
  await page.getByRole('menuitem', { name: /^Edit/ }).click()
  await expect(page.getByTestId('caret')).toBeVisible({ timeout: 60_000 })
  await expect(page.getByTestId('status-line')).toContainText('Measure 3 · beat 1')
  // and the E key, from the start
  await page.goBack()
  await page.goBack()
  await openPiece(page, 'short')
  await page.keyboard.press('e')
  await expect(page.getByTestId('status-line')).toContainText('Measure 1 · beat 1', {
    timeout: 60_000,
  })
})

test('Listen plays from the caret, and Space stops it', async ({ page }) => {
  await openEditor(page)
  const listen = page.getByTestId('listen')
  await page.keyboard.press(' ')
  await expect(listen).toHaveAttribute('aria-pressed', 'true')
  // a line runs through the music while it sounds
  const line = page.getByTestId('recording-line')
  await expect(line).toBeVisible({ timeout: 30_000 })
  const at = (await line.boundingBox())!.x
  await expect.poll(async () => (await line.boundingBox())!.x).toBeGreaterThan(at + 10)
  await page.keyboard.press(' ')
  await expect(listen).toHaveAttribute('aria-pressed', 'false')
  await expect(line).toHaveCount(0)
  await listen.click()
  await expect(listen).toHaveAttribute('aria-pressed', 'true')
  await listen.click()
  await expect(listen).toHaveAttribute('aria-pressed', 'false')
})

test('the practice loop moves with its measures when one before it is deleted', async ({
  page,
}) => {
  await page.setViewportSize({ width: 1180, height: 820 })
  await page.goto('/')
  // short was looped over measures 4–5 and left in measure 6
  await page.evaluate(async (title) => {
    const db = await new Promise<IDBDatabase>((resolve, reject) => {
      const open = indexedDB.open('musical-sight')
      open.onsuccess = () => resolve(open.result)
      open.onerror = () => reject(open.error)
    })
    const read = db.transaction('pieces').objectStore('pieces').getAll()
    const pieces = await new Promise<{ id: string; title: string }[]>(
      (resolve) => (read.onsuccess = () => resolve(read.result)),
    )
    const piece = pieces.find((p) => p.title === title)!
    const store = db.transaction('practice', 'readwrite')
    const at = new Date().toISOString()
    store.objectStore('practice').put({
      id: 'seed-practice',
      pieceId: piece.id,
      practisedAt: at,
      // a quarter into measure 6: measures are a second long at a quarter = 240
      positionMs: 5250,
      bar: '6',
      lastBar: '8',
      progress: 0.65,
      loop: { from: 4, to: 5, label: '4–5' },
      playedMs: {},
      playedIn: {},
      createdAt: at,
      updatedAt: at,
      deleted: false,
      schemaVersion: 1,
    })
    await new Promise((resolve) => (store.oncomplete = resolve))
    db.close()
  }, PIECES.short.title)
  await openEditor(page)
  // measure 1 deleted
  await page.keyboard.press('Control+Delete')
  await expect(page.getByTestId('status-line')).toContainText('Measure 1')
  await page.getByTestId('save').click()
  // Practice opens where it was left, one measure earlier
  await openFromLibrary(page, 'short')
  await expect(page).toHaveURL(/practice/)
  await expect(page.getByTestId('bar-readout')).toContainText('Measure 5', { timeout: 30_000 })
})
