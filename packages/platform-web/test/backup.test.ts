import 'fake-indexeddb/auto'
import { strFromU8, strToU8, unzipSync, zipSync, type Zippable } from 'fflate'
import { describe, expect, it } from 'vitest'
import {
  BadBackup,
  makeBackup,
  openBackup,
  restoreBackup,
  sync,
} from '@piano-staff/core'
import {
  backupContract,
  everything,
  fileBytes,
  filledDevice,
  memoryPreferences,
  memorySyncServer,
} from '@piano-staff/platform-fake'
import { indexedDbCollectionStore } from '../src/collection-store'
import { indexedDbDrillResults } from '../src/drill-results'
import { indexedDbPracticeRecords } from '../src/practice-records'
import { indexedDbScoreStore } from '../src/score-store'
import { indexedDbSyncStore } from '../src/sync-store'

// records taken apart to make wrong ones
// eslint-disable-next-line @typescript-eslint/no-explicit-any
type Loose = any

let n = 0
const device = (name = `backup-${n++}`) => ({
  scores: indexedDbScoreStore(name),
  collections: indexedDbCollectionStore(name),
  drillResults: indexedDbDrillResults(name),
  practice: indexedDbPracticeRecords(name),
  preferences: memoryPreferences(),
})
backupContract('IndexedDB', () => device())

const bytes = (data: Uint8Array) => data.slice().buffer as ArrayBuffer
async function sample() {
  const data = device()
  const pieces = await filledDevice(data)
  const zip = new Uint8Array(await fileBytes((await makeBackup(data)).file))
  return { ...pieces, zip, files: unzipSync(zip) }
}
const problem = (data: Uint8Array) =>
  openBackup(bytes(data)).then(
    () => 'opened',
    (error) => (error instanceof BadBackup ? error.problem : String(error)),
  )

/** The sample with its records changed by `change`. */
async function changed(change: (all: Loose) => void) {
  const { files } = await sample()
  const all = JSON.parse(strFromU8(files['backup.json']!))
  // the one with a draft and a transcription first
  all.pieces.sort((x: Loose, y: Loose) => Number(!x.draft) - Number(!y.draft))
  change(all)
  return zipSync({ ...files, 'backup.json': strToU8(JSON.stringify(all)) })
}

describe('a file that can’t be restored', () => {
  it('is told apart: no zip, another zip, a newer version, damage', async () => {
    expect(await problem(strToU8(''))).toBe('not-backup')
    expect(await problem(strToU8('<score-partwise/>'))).toBe('not-backup')
    expect(await problem(zipSync({}))).toBe('not-backup')
    expect(await problem(zipSync({ 'score.xml': strToU8('x') }))).toBe('not-backup')
    expect(await problem(zipSync({ 'backup.json': strToU8('{}') }))).toBe('not-backup')
    expect(await problem(zipSync({ 'backup.json': strToU8('null') }))).toBe('not-backup')
    expect(await problem(zipSync({ 'backup.json': strToU8('{"format"') }))).toBe('damaged')
    expect(await problem(await changed((all) => (all.version = 2)))).toBe('newer')
    expect(await problem(await changed((all) => (all.version = '1')))).toBe('damaged')
    expect(await problem(await changed((all) => delete all.pieces))).toBe('damaged')
  })

  it('cut short or with changed bytes anywhere is refused or restores the same', async () => {
    const { zip } = await sample()
    for (const part of [4, 30, zip.length >> 1, zip.length - 1])
      expect(await problem(zip.subarray(0, part))).toBe('damaged')
    const whole = JSON.stringify((await openBackup(bytes(zip))).pieces)
    for (let at = 0; at < zip.length; at += 7) {
      const copy = zip.slice()
      copy[at]! ^= 0x55
      const outcome = await openBackup(bytes(copy)).then(
        (opened) => JSON.stringify(opened.pieces),
        (error: unknown) => (error instanceof BadBackup ? 'refused' : error),
      )
      expect(['refused', whole], `byte ${at} changed`).toContain(outcome)
    }
  })

  it('names the piece whose score is missing or isn’t the one it was', async () => {
    const { a, files } = await sample()
    const { [`files/${a.scoreHash}`]: _score, ...rest } = files
    await expect(openBackup(bytes(zipSync(rest)))).rejects.toMatchObject({
      problem: 'missing-file',
      message: expect.stringContaining(a.title),
    })
    const other = zipSync({ ...files, [`files/${a.scoreHash}`]: strToU8('other') })
    await expect(openBackup(bytes(other))).rejects.toMatchObject({
      problem: 'changed-file',
      message: expect.stringContaining(a.title),
    })
  })

  it('takes no record of the wrong shape', async () => {
    const wrong: ((all: Loose) => void)[] = [
      (all) => (all.pieces[0].piece.id = '../../x'),
      (all) => (all.pieces[0].piece.id = 'new'),
      (all) => (all.pieces[0].piece.title = { toString: 1 }),
      (all) => (all.pieces[0].piece.updatedAt = 'zzz'),
      (all) => (all.pieces[0].piece.updatedAt = '9999-99-99T99:99:99.999Z'),
      (all) => (all.pieces[0].piece.scoreHash = '../score'),
      (all) => (all.pieces[0].piece.stage = 'gone'),
      (all) => (all.pieces[0].piece.deleted = true),
      (all) => (all.pieces[0].patches = [[{ op: 'run' }]]),
      (all) => (all.pieces[0].draft.patch = 'x'),
      (all) => (all.pieces[0].transcription.lines[0].type = 'text/html'),
      (all) => (all.pieces[0].transcription.issues[0].line = 9),
      (all) => all.pieces.push(all.pieces[0]),
      (all) => (all.collections[0].pieceIds = [1]),
      (all) => (all.collections[0].addedAt = {}),
      (all) => (all.collections[0].name = ' '),
      (all) => (all.drillResults[0].answers = [null]),
      (all) => (all.practice[0].playedMs = { today: 1 }),
      (all) => (all.practice[0].playedMs['2026-01-01'] = -5),
      (all) => (all.practice[0].playedIn = { duets: { today: 1 } }),
      (all) => (all.newPiece = {}),
    ]
    for (const change of wrong)
      expect([String(change), await problem(await changed(change))]).toEqual([
        String(change),
        'damaged',
      ])
  })

  it('takes no zip that unpacks into more than it may, or lies about it', async () => {
    const { zip, files } = await sample()
    const huge = zip.slice()
    const view = new DataView(huge.buffer)
    // the directory says each file is 4 GB
    for (let at = 0; at < huge.length - 4; at++)
      if (view.getUint32(at, true) === 0x02014b50)
        view.setUint32(at + 24, 0xfffffff0, true)
    expect(await problem(huge)).toBe('too-large')

    const bomb: Zippable = { ...files, 'backup.json': new Uint8Array(257_000_000) }
    expect(await problem(zipSync(bomb))).toBe('too-large')
    // the same, said to be small
    const lying = zipSync({ 'backup.json': new Uint8Array(1_000_000) })
    const small = new DataView(lying.buffer)
    for (let at = 0; at < lying.length - 4; at++)
      if (small.getUint32(at, true) === 0x02014b50)
        small.setUint32(at + 24, 10, true)
    expect(await problem(lying)).toBe('damaged')
  }, 30_000)
})

it('ignores other files in the zip, unknown settings and values', async () => {
  const { files } = await sample()
  const all = JSON.parse(strFromU8(files['backup.json']!))
  Object.assign(all.settings, { theme: 'neon', roundLength: 9000, dev: 'x' })
  const backup = await openBackup(
    bytes(
      zipSync({
        ...files,
        'backup.json': strToU8(JSON.stringify(all)),
        '../../evil': strToU8('x'),
        '__MACOSX/._backup.json': strToU8('x'),
      }),
    ),
  )
  expect(backup.settings.has('theme')).toBe(false)
  expect(backup.settings.has('roundLength')).toBe(false)
  expect([...backup.settings.keys()]).not.toContain('dev')
  expect(backup.settings.get('profileName')).toBe('Ada Lovelace')
})

it('refuses records of another version of the app', async () => {
  expect(await problem(await changed((all) => (all.pieces[0].piece.schemaVersion = 0)))).toBe('damaged')
  for (const change of [
    (all: Loose) => (all.pieces[1].piece.schemaVersion = 2),
    (all: Loose) => (all.collections[0].schemaVersion = 2),
    (all: Loose) => (all.drillResults[0].drill = 'intervals'),
  ])
    expect(await problem(await changed(change))).toBe('newer')
})

it('a deleted piece that came back stays on every synced device, unless changed later elsewhere', async () => {
  const server = memorySyncServer()
  const [one, two] = ['sync-one', 'sync-two'].map((name) => ({
    ...device(name),
    sync: () => sync(indexedDbSyncStore(memoryPreferences(), name), server, 'ada'),
  })) as [Loose, Loose]
  const { a, b } = await filledDevice(one)
  const backup = await openBackup(await fileBytes((await makeBackup(one)).file))
  await one.sync()
  await two.sync()
  await one.scores.remove(a.id)
  await one.sync()
  await two.sync()
  expect(await two.scores.get(a.id)).toBeUndefined()

  // b is deleted here, and changed later there
  await one.scores.remove(b.id)
  await new Promise((done) => setTimeout(done, 5))
  await two.scores.update(b.id, { title: 'Changed later' })

  await restoreBackup(backup, one)
  for (const d of [one, two, one]) await d.sync()
  for (const d of [one, two]) {
    expect((await d.scores.get(a.id))?.title).toBe(a.title)
    expect((await d.scores.patches(a.id)).length).toBe(2)
    expect((await d.scores.get(b.id))?.title).toBe('Changed later')
  }
})

it('200 pieces go out and come back', async () => {
  const [from, to] = [device(), device()]
  for (let i = 0; i < 200; i++) {
    const file = new Uint8Array(50_000).map((_, k) => (k * i) % 251)
    const piece = await from.scores.add(bytes(file), { title: `Piece ${i}`, composer: '', bars: '1', source: 'file' })
    if (i % 4 === 0)
      await from.scores.update(piece.id, {
        patch: [{ op: 'delete', part: 'P1', at: 0, measures: ['<measure/>'.repeat(200)] }],
      })
  }
  const data = await fileBytes((await makeBackup(from)).file)
  const restored = await restoreBackup(await openBackup(data), to)
  expect(restored.piecesAdded).toBe(200)
  expect(await everything(to)).toEqual(await everything(from))
}, 60_000)
