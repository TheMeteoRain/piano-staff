import { describe, expect, it } from 'vitest'
import {
  newDrillResult,
  seededRandom,
  startRound,
  type DrillResult,
  type DrillResults,
} from '@piano-staff/core'

function result(finishedAt: string, deleted = false): DrillResult {
  const round = startRound('notes-bass', {
    length: 2,
    random: seededRandom(1),
  })
  round.answer('C', 1200)
  round.answer(null, 5000)
  return {
    ...newDrillResult(
      round,
      new Date('2026-10-01T10:00:00Z'),
      new Date(finishedAt),
    ),
    deleted,
  }
}

/** Behaviour every DrillResults adapter must share; run it in each
 * adapter's tests. */
export function drillResultsContract(
  name: string,
  make: () => DrillResults | Promise<DrillResults>,
) {
  describe(`${name} meets the DrillResults contract`, () => {
    it('keeps a result with every answer', async () => {
      const store = await make()
      const r = result('2026-10-01T10:01:00Z')
      await store.add(r)
      expect(await store.list()).toEqual([r])
    })

    it('lists results oldest first', async () => {
      const store = await make()
      const later = result('2026-10-03T10:00:00Z')
      const earlier = result('2026-10-02T10:00:00Z')
      await store.add(later)
      await store.add(earlier)
      expect((await store.list()).map((r) => r.id)).toEqual([
        earlier.id,
        later.id,
      ])
    })

    it('leaves deleted results out', async () => {
      const store = await make()
      await store.add(result('2026-10-02T10:00:00Z', true))
      expect(await store.list()).toEqual([])
    })
  })
}
