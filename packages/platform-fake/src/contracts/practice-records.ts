import { describe, expect, it } from 'vitest'
import {
  practiceRecord,
  type PlaybackScore,
  type PracticeRecords,
} from '@piano-staff/core'

const score: PlaybackScore = {
  notes: [],
  beats: [],
  durationMs: 4000,
  measures: Array.from({ length: 4 }, (_, i) => ({
    index: i + 1,
    startMs: i * 1000,
    id: `m${i + 1}`,
    label: String(i + 1),
  })),
}

const record = (pieceId: string, at: string) =>
  practiceRecord(
    pieceId,
    score,
    { positionMs: 1500, loop: { from: 2, to: 3 } },
    undefined,
    new Date(at),
  )

/** Behaviour every PracticeRecords adapter must share; run it in each
 * adapter's tests. */
export function practiceRecordsContract(
  name: string,
  make: () => PracticeRecords | Promise<PracticeRecords>,
) {
  describe(`${name} meets the PracticeRecords contract`, () => {
    it('keeps a piece’s record and has none for an unpractised piece', async () => {
      const store = await make()
      const r = record('a', '2026-10-01T10:00:00Z')
      await store.save(r)
      expect(await store.get('a')).toEqual(r)
      expect(await store.get('b')).toBeUndefined()
    })

    it('replaces a piece’s record when it is saved again', async () => {
      const store = await make()
      const first = record('a', '2026-10-01T10:00:00Z')
      await store.save(first)
      const later = practiceRecord(
        'a',
        score,
        { positionMs: 3500, loop: null },
        first,
        new Date('2026-10-02T10:00:00Z'),
        90_000,
      )
      await store.save(later)
      expect(await store.get('a')).toEqual(later)
      expect(Object.values((await store.get('a'))!.playedMs!)).toEqual([
        90_000,
      ])
      expect(await store.list()).toEqual([later])
    })

    it('lists records most recently practised first', async () => {
      const store = await make()
      await store.save(record('old', '2026-10-01T10:00:00Z'))
      await store.save(record('new', '2026-10-03T10:00:00Z'))
      await store.save(record('mid', '2026-10-02T10:00:00Z'))
      expect((await store.list()).map((r) => r.pieceId)).toEqual([
        'new',
        'mid',
        'old',
      ])
    })

    it('leaves deleted records out', async () => {
      const store = await make()
      await store.save({
        ...record('a', '2026-10-01T10:00:00Z'),
        deleted: true,
      })
      expect(await store.get('a')).toBeUndefined()
      expect(await store.list()).toEqual([])
    })
  })
}
