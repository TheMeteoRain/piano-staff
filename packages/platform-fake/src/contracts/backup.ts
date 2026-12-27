import { describe, expect, it } from 'vitest'
import {
  asksForSettings,
  backupLine,
  makeBackup,
  newDrillResult,
  openBackup,
  SCHEMA_VERSION,
  restoreBackup,
  restoredLine,
  startRound,
  seededRandom,
  type LearnerData,
  type Patch,
  type PracticeRecord,
  type SavedFile,
} from '@piano-staff/core'

const text = (s: string) => new TextEncoder().encode(s).buffer as ArrayBuffer
const patch = (id: string): Patch => [
  { op: 'replace', part: 'P1', id, from: '<measure/>', to: `<measure id="${id}"/>` },
]
/** the next change gets a later time than the last */
const later = () => new Promise((done) => setTimeout(done, 3))

/** A saved file as it is picked again. */
export async function fileBytes(file: SavedFile): Promise<ArrayBuffer> {
  const parts = Array.isArray(file.data) ? file.data : [file.data]
  return new Blob(parts as Uint8Array<ArrayBuffer>[]).arrayBuffer()
}

const practised = (
  pieceId: string,
  day: number,
  playedMs: Record<string, number>,
): PracticeRecord => {
  const at = `2026-01-0${day}T10:00:00.000Z`
  return {
    id: crypto.randomUUID(),
    pieceId,
    practisedAt: at,
    positionMs: 4200,
    bar: '3',
    lastBar: '12',
    progress: 0.25,
    loop: { from: 1, to: 2, label: 'Measures 1–2' },
    playedMs,
    playedIn: {},
    createdAt: at,
    updatedAt: at,
    deleted: false,
    schemaVersion: SCHEMA_VERSION,
  }
}

/** A device with one of every kind of record. */
export async function filledDevice(data: LearnerData) {
  const { scores, collections, drillResults, practice, preferences } = data
  const a = await scores.add(text('<score-partwise>a</score-partwise>'), {
    title: 'Träumerei “7”',
    composer: 'Schumann',
    bars: '12',
    source: { maestro: 3 },
  })
  await scores.update(a.id, { patch: patch('m1') })
  await scores.update(a.id, {
    patch: patch('m2'),
    stage: 'done',
    arranger: 'Ann Lee',
    facts: { key: 'F major', keys: ['F major'], tempo: { bpm: 80, quarters: 1 } },
  })
  await scores.saveDraft(a.id, {
    base: 2,
    patch: patch('m3'),
    updatedAt: '2026-01-01T00:00:00.000Z',
  })
  await scores.saveTranscription(a.id, {
    maestro: 3,
    lines: [
      {
        photo: 1,
        line: 1,
        name: 'Photo 1',
        measures: ['m1'],
        crop: new Blob(['crop'], { type: 'image/webp' }),
        confidence: 0.5,
      },
    ],
    issues: [{ kind: 'unsure', line: 0, measures: ['m1'], checked: true }],
  })
  const b = await scores.add(text('PK a compressed one'), {
    title: 'B',
    composer: '',
    bars: '1',
    source: 'file',
  })
  await scores.saveDraft('new', {
    base: 0,
    patch: [],
    updatedAt: '2026-01-01T00:00:00.000Z',
    start: { xml: '<score-partwise/>', title: 'Mine', composer: '' },
  })
  const set = await collections.add('Recital', [b.id, a.id])
  await collections.update(set.id, { starred: true })
  const round = startRound('notes-treble', { random: seededRandom(1), length: 5 })
  round.answer(null, 5000)
  await drillResults.add(newDrillResult(round, new Date()))
  await practice.save(practised(a.id, 1, { '2026-01-01': 60_000 }))
  preferences.set('theme', 'dark')
  preferences.set('roundLength', 35)
  preferences.set('profileName', 'Ada Lovelace')
  return { a, b, set }
}

/** Everything a backup holds, as the app reads it. */
export async function everything(data: LearnerData) {
  const { scores, collections, drillResults, practice, preferences } = data
  const pieces = (await scores.list()).sort((x, y) => x.title.localeCompare(y.title))
  return {
    pieces: await Promise.all(
      pieces.map(async (piece) => {
        const read = await scores.transcription(piece.id)
        return {
          piece,
          file: [...new Uint8Array((await scores.file(piece.scoreHash))!)],
          patches: await scores.patches(piece.id),
          draft: await scores.draft(piece.id),
          transcription: read && {
            ...read,
            lines: await Promise.all(
              read.lines.map(async ({ crop, ...line }) => ({
                ...line,
                crop: [crop.type, await crop.text()],
              })),
            ),
          },
        }
      }),
    ),
    newPiece: await scores.draft('new'),
    collections: await collections.list(),
    drillResults: await drillResults.list(),
    practice: await practice.list(),
    settings: (['theme', 'roundLength', 'profileName'] as const).map((k) =>
      preferences.get(k),
    ),
  }
}

/** Backup and restore over a platform's stores: `make` gives an empty
 * device. */
export function backupContract(name: string, make: () => LearnerData) {
  const backupOf = async (data: LearnerData) =>
    openBackup(await fileBytes((await makeBackup(data)).file))

  describe(`backup and restore on ${name}`, () => {
    it('brings every kind of record to an empty device, and once is enough', async () => {
      const [from, to] = [make(), make()]
      await filledDevice(from)
      const made = await makeBackup(from, { now: new Date(2026, 11, 23, 9) })
      expect(made).toMatchObject({ pieces: 2, leftOut: [] })
      expect(made.file.name).toBe('Musical Sight backup 2026-12-23.zip')

      const backup = await openBackup(await fileBytes(made.file))
      expect(backupLine(backup)).toBe(
        'Backup from 23 December 2026 · 2 scores · 1 collection',
      )
      const restored = await restoreBackup(backup, to)
      expect(restoredLine(restored)).toBe('2 scores added')
      expect(await everything(to)).toEqual(await everything(from))

      expect(restoredLine(await restoreBackup(backup, to))).toBe(
        'Everything in this backup is already here.',
      )
      expect(await everything(to)).toEqual(await everything(from))
    })

    it('adds and never deletes: what only the device has stays', async () => {
      const [from, to] = [make(), make()]
      await filledDevice(from)
      const own = await to.scores.add(text('own'), { title: 'Own', composer: '', bars: '1', source: 'file' })
      await to.collections.add('Mine', [own.id])
      await restoreBackup(await backupOf(from), to)
      expect((await to.scores.list()).map((p) => p.title).sort()).toEqual([
        'B',
        'Own',
        'Träumerei “7”',
      ])
      expect((await to.collections.list()).map((c) => c.name).sort()).toEqual([
        'Mine',
        'Recital',
      ])
    })

    it('the newer version of each record stays, in both directions', async () => {
      const [one, two] = [make(), make()]
      const { a, b } = await filledDevice(one)
      await restoreBackup(await backupOf(one), two)
      await later()
      await one.scores.update(a.id, { title: 'A from one' })
      await two.scores.update(b.id, { title: 'B from two', patch: patch('b') })
      const [fromOne, fromTwo] = [await backupOf(one), await backupOf(two)]
      expect(restoredLine(await restoreBackup(fromOne, two))).toBe('1 score updated')
      expect(restoredLine(await restoreBackup(fromTwo, one))).toBe('1 score updated')
      for (const device of [one, two]) {
        expect((await device.scores.get(a.id))!.title).toBe('A from one')
        expect((await device.scores.get(b.id))!.title).toBe('B from two')
        expect(await device.scores.patches(b.id)).toEqual([patch('b')])
        expect(await device.scores.patches(a.id)).toHaveLength(2)
      }
    })

    it('a piece and a collection deleted since come back', async () => {
      const device = make()
      const { a, set } = await filledDevice(device)
      const before = await everything(device)
      const backup = await backupOf(device)
      await later()
      await device.scores.remove(a.id)
      await device.collections.remove(set.id)
      const restored = await restoreBackup(backup, device)
      expect(restored).toMatchObject({ piecesAdded: 1, collectionsAdded: 1 })
      const after = await everything(device)
      const undated = (all: typeof before) =>
        JSON.parse(JSON.stringify(all), (key, value) =>
          key === 'updatedAt' ? undefined : value,
        )
      expect(undated(after)).toEqual(undated(before))
    })

    it('practice time of both stays, with the newer place in the piece', async () => {
      const [from, to] = [make(), make()]
      const { a } = await filledDevice(from)
      await to.practice.save({
        ...practised(a.id, 2, { '2026-01-01': 30_000, '2026-01-02': 5000 }),
        bar: '9',
        playedIn: { duets: { '2026-01-02': 5000 } },
      })
      const backup = await backupOf(from)
      await restoreBackup(backup, to)
      const kept = (await to.practice.get(a.id))!
      expect(kept).toMatchObject({
        bar: '9',
        playedMs: { '2026-01-01': 60_000, '2026-01-02': 5000 },
        playedIn: { duets: { '2026-01-02': 5000 } },
      })
      expect((await restoreBackup(backup, to)).progress).toBe(0)
      expect(await to.practice.get(a.id)).toEqual(kept)
    })

    it('an older backup takes no finished first step away', async () => {
      const [from, to] = [make(), make()]
      from.preferences.set('firstStepsDone', 'import,learning')
      to.preferences.set('firstStepsDone', 'import,play,learning')
      const restored = await restoreBackup(await backupOf(from), to)
      expect(to.preferences.get('firstStepsDone')).toBe('import,play,learning')
      expect(restored.settings).toBe(false)
    })

    it('settings of the learner’s own are replaced only when asked', async () => {
      const [from, to] = [make(), make()]
      await filledDevice(from)
      to.preferences.set('theme', 'light')
      const backup = await backupOf(from)
      expect(asksForSettings(to.preferences, backup)).toBe(true)
      await restoreBackup(backup, to)
      expect(to.preferences.get('theme')).toBe('light')
      expect(to.preferences.get('profileName')).toBe('')
      await restoreBackup(backup, to, { replaceSettings: true })
      expect(to.preferences.get('theme')).toBe('dark')
      expect(to.preferences.get('roundLength')).toBe(35)
      expect(asksForSettings(to.preferences, backup)).toBe(false)
    })

    it('leaves out and names a piece whose file is gone', async () => {
      const data = make()
      const { b } = await filledDevice(data)
      const { file } = data.scores
      const broken = {
        ...data,
        scores: {
          ...data.scores,
          file: async (hash: string) =>
            hash === b.scoreHash ? undefined : file(hash),
        },
      }
      const made = await makeBackup(broken)
      expect(made).toMatchObject({ pieces: 1, leftOut: ['B'] })
      expect((await openBackup(await fileBytes(made.file))).pieces).toHaveLength(1)
    })
  })
}
