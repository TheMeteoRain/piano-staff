import { afterEach, describe, expect, it, vi } from 'vitest'
import {
  newPiece,
  SCHEMA_VERSION,
  UNDO_LIMIT_MS,
  type Patch,
  type Piece,
  type PieceDraft,
  type ScoreStore,
} from '@piano-staff/core'

/** A piece with everything a store keeps for one. */
async function fullPiece(store: ScoreStore, title: string, file: ArrayBuffer) {
  const { id } = await store.add(file, {
    title,
    composer: 'Bach',
    source: { maestro: 3 },
    bars: '1',
  })
  const patch: Patch = [{ op: 'header', from: [], to: ['<work/>'] }]
  await store.update(id, { patch })
  const piece = await store.update(id, { stage: 'done' })
  const draft = { base: 1, patch, updatedAt: '2026-10-28T12:32:00.000Z' }
  await store.saveDraft(id, draft)
  await store.saveTranscription(id, {
    maestro: 3,
    lines: [
      {
        photo: 1,
        line: 1,
        name: 'Photo 1',
        measures: ['m1'],
        crop: new Blob([title], { type: 'text/plain' }),
      },
    ],
    issues: [],
  })
  const whole = async () => {
    expect(await store.patches(id)).toEqual([patch])
    expect(await store.draft(id)).toEqual(draft)
    const kept = (await store.transcription(id))!
    expect(await kept.lines[0]!.crop.text()).toBe(title)
    expect(await store.file(piece.scoreHash)).toEqual(file)
  }
  const nothing = async () => {
    expect(await store.patches(id)).toEqual([])
    expect(await store.draft(id)).toBeUndefined()
    expect(await store.transcription(id)).toBeUndefined()
  }
  return { piece, whole, nothing }
}
const only = (...pieces: Piece[]) => {
  const ids = pieces.map((p) => p.id)
  return (p: Piece) => ids.includes(p.id)
}

const bytes = (...values: number[]) => Uint8Array.from(values).buffer

/** Behaviour every ScoreStore adapter must share; run it in each adapter's tests. */
export function scoreStoreContract(name: string, make: () => ScoreStore) {
  describe(`${name} meets the ScoreStore contract`, () => {
    afterEach(() => void vi.useRealTimers())

    it('adds a piece with a new id, timestamps and the current schema', async () => {
      const store = make()
      const piece = await store.add(bytes(1, 2, 3), {
        title: 'Prelude',
        composer: 'Bach',
        bars: '1',
        source: 'file',
      })
      expect(piece.id).toMatch(/^[0-9a-f-]{36}$/)
      expect(piece).toMatchObject({
        title: 'Prelude',
        composer: 'Bach',
        deleted: false,
        edits: 0,
        schemaVersion: SCHEMA_VERSION,
      })
      expect(piece.createdAt).toBe(piece.updatedAt)
      expect(await store.get(piece.id)).toEqual(piece)
      expect(await store.list()).toEqual([piece])
    })

    it('stores the file under its hash and returns the same bytes', async () => {
      const store = make()
      const piece = await store.add(bytes(9, 8, 7), {
        title: 'A',
        composer: '',
        bars: '1',
        source: 'file',
      })
      expect(new Uint8Array((await store.file(piece.scoreHash))!)).toEqual(
        new Uint8Array([9, 8, 7]),
      )
    })

    it('gives the same file the same hash and different files different ones', async () => {
      const store = make()
      const a = await store.add(bytes(1, 1), { title: 'A', composer: '', bars: '1', source: 'file' })
      const b = await store.add(bytes(1, 1), { title: 'B', composer: '', bars: '1', source: 'file' })
      const c = await store.add(bytes(2, 2), { title: 'C', composer: '', bars: '1', source: 'file' })
      expect(a.scoreHash).toBe(b.scoreHash)
      expect(c.scoreHash).not.toBe(a.scoreHash)
    })

    it('keeps where a piece came from', async () => {
      const store = make()
      const piece = await store.add(bytes(5), {
        title: 'Read',
        composer: '',
        source: { maestro: 5 },
        bars: '1',
      })
      expect((await store.get(piece.id))!.source).toEqual({ maestro: 5 })
    })

    it('starts an imported piece in Backlog, a new one in Learning', async () => {
      const store = make()
      const imported = await store.add(bytes(1), { title: 'A', composer: '', source: 'file', bars: '1' })
      const read = await store.add(bytes(2), { title: 'B', composer: '', source: { maestro: 5 }, bars: '1' })
      const written = await store.add(bytes(3), { title: 'C', composer: '', source: 'new', bars: '1' })
      expect([imported.stage, read.stage, written.stage]).toEqual(['backlog', 'backlog', 'learning'])
    })

    it('moves a piece between stages, keeping the rest', async () => {
      const store = make()
      const piece = await store.add(bytes(1), { title: 'A', composer: 'B', bars: '1', source: 'file' })
      const done = await store.update(piece.id, { stage: 'done' })
      expect(done).toMatchObject({ title: 'A', edits: 0, stage: 'done' })
      expect((await store.get(piece.id))!.stage).toBe('done')
      await store.update(piece.id, { stage: 'backlog' })
      expect((await store.get(piece.id))!.stage).toBe('backlog')
      // other changes leave the stage as it is
      await store.update(piece.id, { title: 'Renamed' })
      expect((await store.get(piece.id))!.stage).toBe('backlog')
    })

    it('updates details and keeps the rest of the record', async () => {
      const store = make()
      const piece = await store.add(bytes(1), { title: 'A', composer: 'B', bars: '1', source: 'file' })
      const updated = await store.update(piece.id, {
        title: 'Renamed',
        bars: '12',
      })
      expect(updated).toMatchObject({
        id: piece.id,
        title: 'Renamed',
        composer: 'B',
        bars: '12',
        scoreHash: piece.scoreHash,
        createdAt: piece.createdAt,
      })
      expect(updated.updatedAt >= piece.updatedAt).toBe(true)
      expect(await store.get(piece.id)).toEqual(updated)
    })

    it('keeps the learner’s own arranger over the score’s, also emptied', async () => {
      const store = make()
      const piece = await store.add(bytes(1), { title: 'A', composer: 'B', bars: '1', source: 'file' })
      expect(piece.arranger).toBeUndefined()
      await new Promise((r) => setTimeout(r, 2))
      const own = await store.update(piece.id, { arranger: 'Ann Lee' })
      expect(own.updatedAt > piece.updatedAt).toBe(true)
      await store.update(piece.id, { facts: { keys: [], arranger: 'Bo' }, patch: [] })
      expect(await store.get(piece.id)).toMatchObject({ arranger: 'Ann Lee', facts: { keys: [], arranger: 'Bo' } })
      await store.update(piece.id, { arranger: '' })
      expect((await store.get(piece.id))!.arranger).toBe('')
    })

    it('reading a piece’s facts does not count as a change to it', async () => {
      const store = make()
      const piece = await store.add(bytes(1), { title: 'A', composer: 'B', bars: '1', source: 'file' })
      await new Promise((done) => setTimeout(done, 3))
      const read = await store.update(piece.id, { facts: { key: 'C major', keys: ['C major'] } })
      expect(read).toEqual({ ...piece, facts: { key: 'C major', keys: ['C major'] } })
      const both = await store.update(piece.id, { title: 'B', facts: { keys: [] } })
      expect(both.updatedAt > piece.updatedAt).toBe(true)
    })

    it('adds saved patches in order and counts them, keeping the file', async () => {
      const store = make()
      const piece = await store.add(bytes(1, 2), { title: 'A', composer: '', bars: '1', source: 'file' })
      expect(piece.edits).toBe(0)
      expect(await store.patches(piece.id)).toEqual([])
      const first: Patch = [
        { op: 'replace', part: 'P1', id: 'm1', from: '<measure id="m1"/>', to: '<measure id="m1"><print/></measure>' },
      ]
      const second: Patch = [
        { op: 'delete', part: 'P1', at: 1, measures: ['<measure id="m2"/>'] },
      ]
      await store.update(piece.id, { patch: first })
      const updated = await store.update(piece.id, { patch: second, bars: '7' })
      expect(updated).toMatchObject({ edits: 2, bars: '7', scoreHash: piece.scoreHash })
      expect(await store.get(piece.id)).toEqual(updated)
      expect(await store.patches(piece.id)).toEqual([first, second])
      expect(new Uint8Array((await store.file(piece.scoreHash))!)).toEqual(
        new Uint8Array([1, 2]),
      )
    })

    it('gives a piece another score, and its old one back with its edits', async () => {
      const store = make()
      const { piece, whole } = await fullPiece(store, 'A', bytes(1))
      const other = await store.add(bytes(3), { title: 'B', composer: '', bars: '1', source: 'file' })
      const source = { shared: 'k:1', level: 2, style: 'Romantic', updated: '2027-01-03T12:00:00.000Z' }
      const { piece: now, was } = await store.replaceScore(piece.id, {
        file: bytes(2),
        patches: [],
        bars: '9',
        source,
      })
      expect(now).toEqual({
        ...piece,
        scoreHash: now.scoreHash,
        updatedAt: now.updatedAt,
        edits: 0,
        bars: '9',
        source,
        facts: undefined,
      })
      expect(now.updatedAt > piece.updatedAt).toBe(true)
      expect(await store.get(piece.id)).toEqual(now)
      expect(new Uint8Array((await store.file(now.scoreHash))!)).toEqual(new Uint8Array([2]))
      expect(await store.patches(piece.id)).toEqual([])
      expect(await store.draft(piece.id)).toBeUndefined()

      // the file it had goes with the next clean-up, and Undo still works
      await store.cleanUp(() => false)
      expect(await store.file(piece.scoreHash)).toBeUndefined()
      expect(await store.file(other.scoreHash)).toBeDefined()
      const { piece: back } = await store.replaceScore(piece.id, was)
      expect(back).toEqual({ ...piece, updatedAt: back.updatedAt })
      expect(back.updatedAt > now.updatedAt).toBe(true)
      expect(await store.get(piece.id)).toEqual(back)
      expect(await store.list()).toHaveLength(2)
      await whole()
    })

    it('a score replaced stays while another piece has it', async () => {
      const store = make()
      const a = await store.add(bytes(1), { title: 'A', composer: '', bars: '1', source: 'file' })
      await store.add(bytes(1), { title: 'B', composer: '', bars: '1', source: 'file' })
      await store.replaceScore(a.id, { file: bytes(2), patches: [], bars: '1', source: 'file' })
      await store.cleanUp(() => false)
      expect(await store.file(a.scoreHash)).toBeDefined()
      await store.remove(a.id)
      await expect(store.replaceScore(a.id, { file: bytes(3), patches: [], bars: '1', source: 'file' })).rejects.toThrow()
    })

    it('keeps a draft per piece until it is dropped', async () => {
      const store = make()
      const a = await store.add(bytes(1), { title: 'A', composer: '', bars: '1', source: 'file' })
      const b = await store.add(bytes(2), { title: 'B', composer: '', bars: '1', source: 'file' })
      const draft = {
        base: 0,
        patch: [{ op: 'header' as const, from: [], to: ['<work/>'] }],
        updatedAt: '2026-10-28T12:32:00.000Z',
        start: { xml: '<score-partwise/>', title: 'New', composer: '' },
      }
      expect(await store.draft(a.id)).toBeUndefined()
      await store.saveDraft(a.id, draft)
      expect(await store.draft(a.id)).toEqual(draft)
      expect(await store.draft(b.id)).toBeUndefined()
      await store.saveDraft(a.id, { ...draft, base: 1 })
      expect((await store.draft(a.id))!.base).toBe(1)
      await store.saveDraft(a.id, undefined)
      expect(await store.draft(a.id)).toBeUndefined()
    })

    it('keeps what Maestro read with a piece, crops and all', async () => {
      const store = make()
      const a = await store.add(bytes(1), { title: 'A', composer: '', source: { maestro: 3 }, bars: '1' })
      const b = await store.add(bytes(2), { title: 'B', composer: '', bars: '1', source: 'file' })
      const transcription = {
        maestro: 3,
        lines: [
          {
            photo: 2,
            line: 1,
            name: 'Photo 2',
            measures: ['m1', 'm2'],
            crop: new Blob(['<svg/>'], { type: 'image/svg+xml' }),
            confidence: 0.8,
          },
        ],
        issues: [
          { kind: 'off' as const, measure: 'm2', beats: 4, of: 3 },
          { kind: 'unsure' as const, line: 0, measures: ['m1', 'm2'] },
        ],
      }
      expect(await store.transcription(a.id)).toBeUndefined()
      await store.saveTranscription(a.id, transcription)
      const kept = (await store.transcription(a.id))!
      expect(kept).toEqual({
        ...transcription,
        lines: [{ ...transcription.lines[0], crop: expect.any(Blob) }],
      })
      expect(await kept.lines[0]!.crop.text()).toBe('<svg/>')
      expect(kept.lines[0]!.crop.type).toBe('image/svg+xml')
      expect(await store.transcription(b.id)).toBeUndefined()
      // a line marked checked is kept
      await store.saveTranscription(a.id, {
        ...transcription,
        issues: [{ kind: 'unsure', line: 0, measures: ['m1', 'm2'], checked: true }],
      })
      expect((await store.transcription(a.id))!.issues).toEqual([
        { kind: 'unsure', line: 0, measures: ['m1', 'm2'], checked: true },
      ])
    })

    it('fails to update a piece that was removed', async () => {
      const store = make()
      const piece = await store.add(bytes(1), { title: 'A', composer: '', bars: '1', source: 'file' })
      await store.remove(piece.id)
      await expect(store.update(piece.id, { title: 'B' })).rejects.toThrow()
      await expect(store.update('missing', { title: 'B' })).rejects.toThrow()
    })

    it('hides removed pieces but keeps the record for sync', async () => {
      const store = make()
      const kept = await store.add(bytes(1), { title: 'Kept', composer: '', bars: '1', source: 'file' })
      const gone = await store.add(bytes(2), { title: 'Gone', composer: '', bars: '1', source: 'file' })
      await store.remove(gone.id)
      expect(await store.get(gone.id)).toBeUndefined()
      expect((await store.list()).map((p) => p.id)).toEqual([kept.id])
      expect(await store.file(gone.scoreHash)).toBeDefined()
    })

    it('brings a deleted piece back whole, changed later than the deletion', async () => {
      const store = make()
      const { piece, whole } = await fullPiece(store, 'A', bytes(1))
      const removed = (await store.remove(piece.id))!
      expect(removed).toEqual({
        ...piece,
        deleted: true,
        updatedAt: removed.updatedAt,
      })
      // already deleted: this call deleted nothing, so it has no Undo
      expect(await store.remove(piece.id)).toBeUndefined()
      expect(await store.remove('missing')).toBeUndefined()

      const back = await store.restore(piece.id)
      expect(back).toEqual({ ...piece, updatedAt: back.updatedAt })
      expect(removed.updatedAt > piece.updatedAt).toBe(true)
      expect(back.updatedAt > removed.updatedAt).toBe(true)
      expect(await store.list()).toEqual([back])
      await whole()
      // pressed twice: nothing more happens
      expect(await store.restore(piece.id)).toEqual(back)
      await expect(store.restore('missing')).rejects.toThrow()
    })

    it('cleaning up takes all a deleted piece used and keeps its record', async () => {
      const store = make()
      const gone = await fullPiece(store, 'Gone', bytes(1))
      const live = await fullPiece(store, 'Live', bytes(2))
      const undo = await fullPiece(store, 'Undo', bytes(3))
      await store.remove(gone.piece.id)
      await store.remove(undo.piece.id)
      expect(await store.cleanUp(only(gone.piece, live.piece))).toEqual([
        gone.piece.scoreHash,
      ])
      expect(await store.file(gone.piece.scoreHash)).toBeUndefined()
      await gone.nothing()
      await live.whole()
      await undo.whole()
      await store.restore(undo.piece.id)
      await undo.whole()
      // no piece without its music comes back
      await expect(store.restore(gone.piece.id)).rejects.toThrow()
      // the record is still there, so it is already deleted
      expect(await store.remove(gone.piece.id)).toBeUndefined()
      // cleaning up again changes nothing
      await store.cleanUp(only(gone.piece))
      await live.whole()
    })

    it('a file stays while any piece not cleaned up has it', async () => {
      const store = make()
      const a = await fullPiece(store, 'A', bytes(1))
      const b = await fullPiece(store, 'B', bytes(1))
      const c = await fullPiece(store, 'C', bytes(1))
      await store.remove(a.piece.id)
      await store.remove(b.piece.id)
      expect(await store.cleanUp(only(a.piece))).toEqual([])
      await b.whole()
      await c.whole()
      await store.remove(c.piece.id)
      // b can still be undone
      expect(await store.cleanUp(only(a.piece, c.piece))).toEqual([])
      await b.whole()
      expect(await store.cleanUp(() => true)).toEqual([a.piece.scoreHash])
      expect(await store.file(a.piece.scoreHash)).toBeUndefined()
    })

    it('a piece added or brought back while cleaning up keeps its file', async () => {
      const store = make()
      const old = await fullPiece(store, 'Old', bytes(1))
      const undo = await fullPiece(store, 'Undo', bytes(2))
      await store.remove(old.piece.id)
      await store.remove(undo.piece.id)
      const [, added] = await Promise.all([
        store.cleanUp(only(old.piece)),
        store.add(bytes(1), { title: 'New', composer: '', bars: '1', source: 'file' }),
        store.restore(undo.piece.id),
        store.cleanUp(() => true),
      ])
      expect(await store.file(added.scoreHash)).toEqual(bytes(1))
      await undo.whole()
    })

    it('a slow change does not bring a deleted piece back', async () => {
      const store = make()
      const { id } = await store.add(bytes(1), { title: 'A', composer: '', bars: '1', source: 'file' })
      await Promise.allSettled([
        store.update(id, { facts: { keys: [] } }),
        store.remove(id),
        store.update(id, { facts: { keys: [] } }),
      ])
      expect(await store.list()).toEqual([])
    })

    it('a deletion past undoing is not undone', async () => {
      const store = make()
      const { id } = await store.add(bytes(1), { title: 'A', composer: '', bars: '1', source: 'file' })
      await store.remove(id)
      vi.useFakeTimers({
        toFake: ['Date'],
        now: Date.now() + UNDO_LIMIT_MS + 1000,
      })
      await expect(store.restore(id)).rejects.toThrow()
    })

    describe('brings a piece in from a backup', () => {
      const at = (day: number) => `2026-01-0${day}T00:00:00.000Z`
      const edit = (id: string): Patch => [
        { op: 'delete', part: 'P1', at: 0, measures: [`<measure id="${id}"/>`] },
      ]
      const draft = (day: number, base = 1): PieceDraft => ({
        base,
        patch: edit('draft'),
        updatedAt: at(day),
      })
      const crop = new Blob(['x'], { type: 'image/webp' })
      const transcription = {
        maestro: 3,
        lines: [{ photo: 1, line: 1, name: 'Photo 1', measures: [], crop }],
        issues: [],
      }
      const backup = (day: number, title = 'From the backup') => ({
        piece: {
          ...newPiece({ title, composer: 'Bach', scoreHash: 'f00d', bars: '1', source: 'file' }, new Date(at(1))),
          id: '00000000-0000-4000-8000-000000000001',
          updatedAt: at(day),
          edits: 1,
        },
        patches: [edit('m1')],
        draft: draft(day),
        transcription,
      })
      const file = bytes(7, 7)
      const id = backup(1).piece.id

      it('one it does not have, whole and under its own id', async () => {
        const store = make()
        const whole = backup(2)
        expect(await store.bringIn(whole, file)).toBe('added')
        expect(await store.list()).toEqual([whole.piece])
        expect(await store.patches(id)).toEqual(whole.patches)
        expect(await store.draft(id)).toEqual(whole.draft)
        expect(new Uint8Array((await store.file('f00d'))!)).toEqual(new Uint8Array(file))
        const kept = (await store.transcription(id))!
        expect(await kept.lines[0]!.crop.text()).toBe('x')
        // and again: nothing to do
        expect(await store.bringIn(whole, file)).toBe('kept')
        expect(await store.list()).toEqual([whole.piece])
        // it is a piece like any other
        await store.update(id, { patch: edit('m2') })
        expect(await store.patches(id)).toEqual([edit('m1'), edit('m2')])
      })

      it('over an older one, and never over a newer one', async () => {
        const store = make()
        await store.bringIn(backup(2), file)
        const newer = { ...backup(3, 'Newer'), patches: [edit('a'), edit('b')] }
        newer.piece.edits = 2
        expect(await store.bringIn(newer, file)).toBe('updated')
        expect(await store.get(id)).toEqual(newer.piece)
        expect(await store.patches(id)).toEqual(newer.patches)
        expect(await store.bringIn(backup(2), file)).toBe('kept')
        expect(await store.get(id)).toEqual(newer.piece)
        expect(await store.patches(id)).toEqual(newer.patches)
        // fewer edits than here: none of the old ones stay
        expect(await store.bringIn(backup(4), file)).toBe('updated')
        expect(await store.patches(id)).toEqual([edit('m1')])
      })

      it('keeping unsaved edits made on the same score', async () => {
        const store = make()
        await store.bringIn({ ...backup(2), draft: undefined }, file)
        await store.saveDraft(id, draft(5))
        await store.bringIn(backup(3), file)
        expect(await store.draft(id)).toEqual(draft(5))
        await store.bringIn({ ...backup(4), draft: draft(6) }, file)
        expect(await store.draft(id)).toEqual(draft(6))
        // the same edits on another file are another score
        const other = { ...backup(5), draft: undefined }
        other.piece.scoreHash = 'beef'
        await store.bringIn(other, file)
        expect(await store.draft(id)).toBeUndefined()
      })

      it('a deleted one comes back, dated after its deletion', async () => {
        const store = make()
        await store.bringIn(backup(2), file)
        await store.remove(id)
        const before = new Date().toISOString()
        expect(await store.bringIn(backup(2), file)).toBe('added')
        const back = (await store.get(id))!
        expect(back).toEqual({ ...backup(2).piece, updatedAt: back.updatedAt })
        // later than the deletion by a hair, so newer changes still win
        expect(back.updatedAt > at(2)).toBe(true)
        expect(Date.parse(back.updatedAt)).toBeLessThanOrEqual(Date.parse(before) + 1)
        expect(await store.patches(id)).toEqual([edit('m1')])
      })

      it('also once its file and edits were cleaned up', async () => {
        const store = make()
        await store.bringIn(backup(2), file)
        const gone = (await store.remove(id))!
        await store.cleanUp((p) => p.id === id)
        expect(await store.file('f00d')).toBeUndefined()
        expect(await store.bringIn(backup(2), file)).toBe('added')
        expect((await store.get(id))!.updatedAt > gone.updatedAt).toBe(true)
        expect(new Uint8Array((await store.file('f00d'))!)).toEqual(new Uint8Array(file))
        expect(await store.patches(id)).toEqual([edit('m1')])
        expect(await store.draft(id)).toEqual(backup(2).draft)
        expect(await store.transcription(id)).toBeDefined()
        // and nothing is left to clean up
        await store.cleanUp(() => true)
        expect(await store.file('f00d')).toBeDefined()
      })
    })
  })
}
