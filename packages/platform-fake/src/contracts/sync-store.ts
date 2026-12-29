import { describe, expect, it, vi } from 'vitest'
import {
  cleanUpDeleted,
  OtherAccount,
  renameProfile,
  sync,
  type CollectionStore,
  type Patch,
  type PracticeRecord,
  type PracticeRecords,
  type Preferences,
  type ScoreStore,
  type SyncServer,
  type SyncStore,
} from '@piano-staff/core'
import { memorySyncServer } from '../sync-server'

/** One device: its SyncStore beside the stores its features use. */
export interface SyncedDevice {
  store: SyncStore
  preferences: Preferences
  scores: ScoreStore
  collections: CollectionStore
  practice: PracticeRecords
}

const xml = (text: string) => new TextEncoder().encode(text).buffer
const patch = (id: string) => ({ ops: [], id }) as unknown as Patch
/** the next change gets a later time than the last */
const later = () => new Promise((done) => setTimeout(done, 3))

/** What every SyncStore does. `fresh` makes a new, empty device. */
export function syncStoreContract(name: string, fresh: () => SyncedDevice) {
  function device(server: SyncServer) {
    const made = fresh()
    return {
      ...made,
      sync: (user = 'ada', join = false) =>
        sync(made.store, server, user, { join }),
    }
  }

  describe(name, () => {
    it('brings a piece, its edits, its file and its collection to another device', async () => {
      const server = memorySyncServer()
      const [a, b] = [device(server), device(server)]
      const piece = await a.scores.add(xml('<a/>'), { title: 'A', composer: 'X', bars: '1', source: 'file' })
      await a.scores.update(piece.id, { patch: patch('1') })
      await a.collections.add('Set', [piece.id])
      expect(await a.sync()).toMatchObject({ sent: 2, received: 0 })
      expect(await b.sync()).toMatchObject({ sent: 0, received: 2 })

      expect(await b.scores.list()).toEqual(await a.scores.list())
      expect(await b.scores.patches(piece.id)).toEqual([patch('1')])
      expect(await b.scores.file(piece.scoreHash)).toEqual(xml('<a/>'))
      expect(await b.collections.list()).toEqual(await a.collections.list())

      // nothing new: nothing travels
      expect(await a.sync()).toMatchObject({ sent: 0, received: 0 })
      expect(await b.sync()).toMatchObject({ sent: 0, received: 0 })
    })

    it('the newest change wins on every device, whichever syncs first', async () => {
      const server = memorySyncServer()
      const [a, b] = [device(server), device(server)]
      const { id } = await a.scores.add(xml('<a/>'), { title: 'A', composer: '', bars: '1', source: 'file' })
      await a.sync()
      await b.sync()
      await later()
      await a.scores.update(id, { title: 'older', patch: patch('a') })
      await a.scores.saveDraft(id, { base: 1, patch: patch('d'), updatedAt: '' })
      await later()
      await b.scores.update(id, { title: 'newer', patch: patch('b') })

      await b.sync()
      await a.sync()
      await b.sync()
      for (const d of [a, b]) {
        expect((await d.scores.get(id))?.title).toBe('newer')
        expect(await d.scores.patches(id)).toEqual([patch('b')])
      }
      // it was made on the edits that lost
      expect(await a.scores.draft(id)).toBeUndefined()
    })

    it('an edit survives another device only reading the piece’s facts', async () => {
      const server = memorySyncServer()
      const [a, b] = [device(server), device(server)]
      const { id } = await a.scores.add(xml('<a/>'), { title: 'A', composer: '', bars: '1', source: 'file' })
      await a.sync()
      await b.sync()
      await later()
      await a.scores.update(id, { title: 'edited' })
      await a.sync()
      await later()
      await b.scores.update(id, { facts: { key: 'C major', keys: ['C major'] } })
      await b.sync()
      await a.sync()
      for (const d of [a, b])
        expect((await d.scores.get(id))?.title).toBe('edited')
    })

    it('the learner’s arranger reaches a device that had the piece without one, also emptied', async () => {
      const server = memorySyncServer()
      const [a, b] = [device(server), device(server)]
      const { id } = await a.scores.add(xml('<a/>'), { title: 'A', composer: '', bars: '1', source: 'file' })
      await a.sync()
      await b.sync()
      // the other device reads the score's own meanwhile
      await b.scores.update(id, { facts: { keys: [], arranger: 'Bo' } })
      for (const arranger of ['Ann Lee', '']) {
        await later()
        await a.scores.update(id, { arranger })
        await a.sync()
        await b.sync()
        expect((await b.scores.get(id))?.arranger).toBe(arranger)
      }
    })

    it('a deleted piece goes from the other device', async () => {
      const server = memorySyncServer()
      const [a, b] = [device(server), device(server)]
      const { id } = await a.scores.add(xml('<a/>'), { title: 'A', composer: '', bars: '1', source: 'file' })
      await a.sync()
      await b.sync()
      await later()
      await b.scores.remove(id)
      await b.sync()
      await a.sync()
      expect(await a.scores.list()).toEqual([])
    })

    it('two devices practising one piece end with the newest record', async () => {
      const server = memorySyncServer()
      const [a, b] = [device(server), device(server)]
      const record = (id: string, at: string) =>
        ({ id, pieceId: 'p', practisedAt: at, updatedAt: at }) as PracticeRecord
      await a.practice.save(record('from-a', '2026-01-01T10:00:00.000Z'))
      await b.practice.save(record('from-b', '2026-01-01T11:00:00.000Z'))
      await b.sync()
      await a.sync()
      expect((await a.practice.get('p'))?.id).toBe('from-b')
      expect((await b.practice.get('p'))?.id).toBe('from-b')
    })

    it('practice time from two devices adds up, whichever synced last', async () => {
      const server = memorySyncServer()
      const [a, b] = [device(server), device(server)]
      const record = (at: string, playedMs: Record<string, number>) =>
        ({ id: 'r', pieceId: 'p', practisedAt: at, updatedAt: at, playedMs, playedIn: {} }) as unknown as PracticeRecord
      const [yesterday, onA, onB] = ['2026-01-01', '2026-01-02 a', '2026-01-02 b'] as const
      // an hour here and 8 minutes there, neither knowing of the other
      await a.practice.save(record('2026-01-02T10:00:00.000Z', { [yesterday]: 5000, [onA]: 3_600_000 }))
      await b.practice.save(record('2026-01-02T11:00:00.000Z', { [onB]: 480_000 }))
      await b.sync()
      await a.sync()
      await b.sync()
      const both = { [yesterday]: 5000, [onA]: 3_600_000, [onB]: 480_000 }
      expect((await a.practice.get('p'))?.playedMs).toEqual(both)
      expect((await b.practice.get('p'))?.playedMs).toEqual(both)
      // the same everywhere, nothing is left to send
      expect(await a.sync()).toMatchObject({ sent: 0, received: 0 })
      expect(await b.sync()).toMatchObject({ sent: 0, received: 0 })
    })

    it('keeps a change made here while an older one arrives', async () => {
      const server = memorySyncServer()
      const [a, b] = [device(server), device(server)]
      const { id } = await a.scores.add(xml('<a/>'), { title: 'A', composer: '', bars: '1', source: 'file' })
      await a.sync()
      await b.sync()
      await later()
      await b.scores.update(id, { title: 'from b' })
      await b.sync()
      const { records } = await server.changes(0)
      await later()
      await a.scores.update(id, { title: 'from a' })
      for (const r of records) expect(await a.store.apply(r)).toBe(false)
      expect((await a.scores.get(id))?.title).toBe('from a')
    })

    it('asks before adding a library synced with one account to another', async () => {
      const server = memorySyncServer()
      const other = memorySyncServer()
      const a = device(server)
      await a.scores.add(xml('<a/>'), { title: 'A', composer: '', bars: '1', source: 'file' })
      await a.sync('ada')
      await expect(sync(a.store, other, 'bob')).rejects.toBeInstanceOf(OtherAccount)
      expect((await other.changes(0)).records).toEqual([])
      expect(await sync(a.store, other, 'bob', { join: true })).toMatchObject({
        sent: 1,
      })
    })

    it('leaves a piece too large to sync on the device and says so', async () => {
      const server = memorySyncServer()
      const a = device(server)
      await a.scores.add(new ArrayBuffer(9_000_000), { title: 'Big', composer: '', bars: '1', source: 'file' })
      await a.scores.add(xml('<a/>'), { title: 'A', composer: '', bars: '1', source: 'file' })
      expect(await a.sync()).toEqual({ sent: 1, received: 0, tooLarge: ['Big'] })
    })

    it('an undone deletion wins over it on the other device', async () => {
      const server = memorySyncServer()
      const [a, b] = [device(server), device(server)]
      const { id } = await a.scores.add(xml('<a/>'), { title: 'A', composer: '', bars: '1', source: 'file' })
      await a.scores.update(id, { patch: patch('1') })
      const set = await a.collections.add('Set', [id])
      await a.sync()
      await b.sync()
      await a.scores.remove(id)
      await a.collections.remove(set.id)
      await a.sync()
      await b.sync()
      expect(await b.scores.list()).toEqual([])
      expect(await b.collections.list()).toEqual([])

      await a.scores.restore(id)
      await a.collections.restore(set.id)
      await a.sync()
      await b.sync()
      expect(await b.scores.list()).toEqual(await a.scores.list())
      expect(await b.scores.patches(id)).toEqual([patch('1')])
      expect((await b.collections.list())[0]!.pieceIds).toEqual([id])
    })

    it('deletes elsewhere after the file is cleaned up here', async () => {
      const server = memorySyncServer()
      const [a, b] = [device(server), device(server)]
      const { id, scoreHash } = await a.scores.add(xml('<a/>'), {
        title: 'A',
        composer: '',
        bars: '1',
        source: 'file',
      })
      await a.sync()
      await b.sync()
      await cleanUpDeleted(a, [(await a.scores.remove(id))!])
      expect(await a.scores.file(scoreHash)).toBeUndefined()
      expect(await a.sync()).toMatchObject({ sent: 1 })
      await b.sync()
      expect(await b.scores.list()).toEqual([])
      // cleaning up is no change to send
      expect(await a.sync()).toMatchObject({ sent: 0, received: 0 })
      expect(await b.sync()).toMatchObject({ sent: 0, received: 0 })
    })

    it('a piece coming back from another device brings its file and edits', async () => {
      const server = memorySyncServer()
      const [a, b] = [device(server), device(server)]
      const { id, scoreHash } = await a.scores.add(xml('<a/>'), {
        title: 'A',
        composer: '',
        bars: '1',
        source: 'file',
      })
      await a.scores.update(id, { patch: patch('1') })
      await a.sync()
      await b.sync()
      await cleanUpDeleted(a, [(await a.scores.remove(id))!])
      await later()
      // changed later on the other device: that version wins over the deletion
      await b.scores.update(id, { title: 'B' })
      await b.sync()
      await a.sync()
      expect((await a.scores.get(id))?.title).toBe('B')
      expect(await a.scores.file(scoreHash)).toEqual(xml('<a/>'))
      expect(await a.scores.patches(id)).toEqual([patch('1')])
    })

    it('a piece arriving while its old file is cleaned up keeps its file', async () => {
      const server = memorySyncServer()
      const [a, b] = [device(server), device(server)]
      const { id, scoreHash } = await a.scores.add(xml('<a/>'), {
        title: 'A',
        composer: '',
        bars: '1',
        source: 'file',
      })
      await a.sync()
      await b.sync()
      const removed = (await a.scores.remove(id))!
      await later()
      await b.scores.update(id, { title: 'B' })
      await b.sync()
      // the clean-up lands between looking for the file and storing the piece
      const store = {
        ...a.store,
        async file(hash: string) {
          const file = await a.store.file(hash)
          await cleanUpDeleted(a, [removed])
          return file
        },
      }
      await sync(store, server, 'ada')
      expect((await a.scores.get(id))?.title).toBe('B')
      expect(await a.scores.file(scoreHash)).toEqual(xml('<a/>'))
    })

    it('the newest profile name reaches the other devices, also emptied', async () => {
      const server = memorySyncServer()
      const [a, b] = [device(server), device(server)]
      const names = () => [a, b].map((d) => d.preferences.get('profileName'))
      // the account's name, put there by signing in, isn't the learner's change
      b.preferences.set('profileName', 'From the account')
      expect(await b.sync()).toMatchObject({ sent: 0 })

      renameProfile(a.preferences, 'older')
      await a.sync()
      await b.sync()
      expect(names()).toEqual(['older', 'older'])

      await later()
      renameProfile(a.preferences, 'lost')
      await later()
      renameProfile(b.preferences, 'newer')
      await b.sync()
      await a.sync()
      expect(names()).toEqual(['newer', 'newer'])
      expect(await a.sync()).toMatchObject({ sent: 0, received: 0 })

      await later()
      renameProfile(a.preferences, '')
      await a.sync()
      await b.sync()
      expect(names()).toEqual(['', ''])
    })

    it('a newer score from Shared reaches the other device without the old edits, and so does its Undo', async () => {
      const server = memorySyncServer()
      const [a, b] = [device(server), device(server)]
      const { id, scoreHash } = await a.scores.add(xml('<a/>'), { title: 'A', composer: '', bars: '1', source: 'file' })
      await a.sync()
      await b.sync()
      // unsaved edits on the other device were made on the old score
      await b.scores.saveDraft(id, { base: 0, patch: patch('d'), updatedAt: '' })
      const { was } = await a.scores.replaceScore(id, { file: xml('<b/>'), patches: [], bars: '1', source: 'file' })
      await a.sync()
      await b.sync()
      const there = (await b.scores.get(id))!
      expect(there).toEqual(await a.scores.get(id))
      expect(await b.scores.file(there.scoreHash)).toEqual(xml('<b/>'))
      expect(await b.scores.draft(id)).toBeUndefined()
      await cleanUpDeleted(b)
      expect(await b.scores.file(scoreHash)).toBeUndefined()

      await a.scores.replaceScore(id, { ...was, patches: [patch('1')] })
      await a.sync()
      await b.sync()
      expect(await b.scores.get(id)).toMatchObject({ scoreHash, edits: 1 })
      expect(await b.scores.file(scoreHash)).toEqual(xml('<a/>'))
      expect(await b.scores.patches(id)).toEqual([patch('1')])
    })

    it('tells of the learner’s own changes, not of those sync brings', async () => {
      const server = memorySyncServer()
      const [a, b] = [device(server), device(server)]
      let told = 0
      const stop = b.store.watch(() => told++)
      await a.scores.add(xml('<a/>'), { title: 'A', composer: '', bars: '1', source: 'file' })
      await a.sync()
      expect(await b.sync()).toMatchObject({ received: 1 })
      expect(told).toBe(0)
      await b.collections.add('Set')
      await vi.waitFor(() => expect(told).toBe(1))
      stop()
      await b.collections.add('Another')
      await later()
      expect(told).toBe(1)
    })
  })
}
