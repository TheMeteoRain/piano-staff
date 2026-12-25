import { describe, expect, it } from 'vitest'
import type {
  CollectionStore,
  DeviceData,
  DrillResult,
  DrillResults,
  PracticeRecord,
  PracticeRecords,
  ReadingStore,
  ScoreStore,
} from '@piano-staff/core'
import { keptReading } from './reading-store'

export interface DeviceStores {
  scores: ScoreStore
  collections: CollectionStore
  drillResults: DrillResults
  practice: PracticeRecords
  readings: ReadingStore
}

/** Behaviour every DeviceData adapter must share; run it in each adapter's
 * tests. `make` returns a fresh device: its DeviceData, and `open`, which
 * opens its stores as the app does when it starts. */
export function deviceDataContract(
  name: string,
  make: () => {
    data: DeviceData
    open: () => DeviceStores | Promise<DeviceStores>
  },
) {
  describe(`${name} meets the DeviceData contract`, () => {
    it('leaves every store empty, and usable again after a restart', async () => {
      const { data, open } = make()
      const before = await open()
      const file = Uint8Array.from([1, 2]).buffer
      const piece = await before.scores.add(file, { title: 'A', composer: '', bars: '1', source: 'file' })
      const gone = await before.scores.add(Uint8Array.from([3]).buffer, {
        title: 'B',
        composer: '',
        bars: '1',
        source: 'file',
      })
      await before.scores.update(piece.id, { patch: [] })
      await before.scores.saveDraft('new', {
        base: 0,
        patch: [],
        updatedAt: piece.createdAt,
      })
      await before.scores.saveTranscription(piece.id, {
        maestro: 3,
        lines: [],
        issues: [],
      })
      await before.scores.remove(gone.id)
      const set = await before.collections.add('Duets', [piece.id])
      await before.practice.save({
        pieceId: piece.id,
        practisedAt: piece.createdAt,
      } as PracticeRecord)
      await before.drillResults.add({
        id: 'r1',
        finishedAt: piece.createdAt,
      } as DrillResult)
      await before.readings.keep(keptReading())

      await data.clear()
      const after = await open()
      expect(await after.scores.list()).toEqual([])
      expect(await after.scores.file(piece.scoreHash)).toBeUndefined()
      expect(await after.scores.file(gone.scoreHash)).toBeUndefined()
      expect(await after.scores.patches(piece.id)).toEqual([])
      expect(await after.scores.draft('new')).toBeUndefined()
      expect(await after.scores.transcription(piece.id)).toBeUndefined()
      await expect(after.scores.restore(gone.id)).rejects.toThrow()
      expect(await after.collections.list()).toEqual([])
      await expect(after.collections.restore(set.id)).rejects.toThrow()
      expect(await after.practice.list()).toEqual([])
      expect(await after.drillResults.list()).toEqual([])
      expect(await after.readings.load()).toBeUndefined()

      const next = await after.scores.add(file, { title: 'C', composer: '', bars: '1', source: 'file' })
      expect(await after.scores.list()).toEqual([next])
      expect(await after.scores.file(next.scoreHash)).toBeDefined()
    })

    it('lets nothing still running write old data back', async () => {
      const { data, open } = make()
      const before = await open()
      const add = () =>
        before.scores.add(Uint8Array.from([1]).buffer, {
          title: 'Old',
          composer: '',
          bars: '1',
          source: 'file',
        })
      await add()
      const running = add()
      const cleared = data.clear()
      const late = [add(), before.collections.add('Old')]
      await cleared
      late.push(
        before.practice.save({ pieceId: 'p' } as PracticeRecord) as never,
      )
      void running.catch(() => undefined)
      for (const work of late) void work.catch(() => undefined)
      await new Promise((done) => setTimeout(done, 20))
      const after = await open()
      expect(await after.scores.list()).toEqual([])
      expect(await after.collections.list()).toEqual([])
      expect(await after.practice.list()).toEqual([])
    })
  })
}
