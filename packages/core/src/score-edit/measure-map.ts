// Keeping the learner's practice place while a piece is edited: the saved
// loop and position belong to measures, so they move with them when
// measures are deleted (DESIGN.md, Score editor › Marks and progress).
import { barAt, loopLabel, type LoopBars } from '../practice'
import type { PracticeRecord } from '../practice-record'
import type { PlaybackScore } from '../score'

/** For each measure id in `before` (written order), its index in `after`,
 * or null where it is gone. Measures keep their ids while they are edited,
 * so this holds across undo, redo and Revert. */
export const measureMapByIds = (before: string[], after: string[]) => {
  const at = new Map(after.map((id, i) => [id, i]))
  return before.map((id) => at.get(id) ?? null)
}

/** Whether a measure map leaves every measure where it was. */
export const sameMeasures = (map: (number | null)[]) =>
  map.every((to, i) => to === i)

/** A score's measure ids in written order: the order they are first
 * played in. */
export const writtenIds = (score: PlaybackScore) => [
  ...new Set(score.measures.map((m) => m.id)),
]

/** The playing-order measure (0-based) that is the `nth` time the measure
 * `id` is played, or its last time when it is played fewer times. */
function played(score: PlaybackScore, id: string, nth: number) {
  const times = score.measures.flatMap((m, i) => (m.id === id ? [i] : []))
  return times[Math.min(nth, times.length - 1)]
}

/** Which time (0-based) the playing-order measure `i` plays its measure. */
const timesBefore = (score: PlaybackScore, i: number) =>
  score.measures.slice(0, i).filter((m) => m.id === score.measures[i]!.id)
    .length

/** The first written index from `w` going by `step` that `map` keeps, and
 * where it goes. */
function kept(map: (number | null)[], w: number, step: 1 | -1) {
  for (let i = w; i >= 0 && i < map.length; i += step)
    if (map[i] !== null && map[i] !== undefined) return map[i]!
  return undefined
}

/**
 * A practice record moved onto the edited piece: `map` takes each measure
 * of `before` (written order, writtenIds) to its index in `after`, or null
 * when it was deleted. The position keeps its measure and the same
 * fraction of it (a deleted measure's position moves to the start of the
 * next measure kept, or of the last one); the loop's ends move inward to
 * the nearest measures kept, and a loop whose measures were all deleted is
 * removed. A repeated measure keeps which time through it was.
 */
export function remapPractice(
  record: PracticeRecord,
  before: PlaybackScore,
  after: PlaybackScore,
  map: (number | null)[],
  now = new Date(),
): PracticeRecord {
  const oldIds = writtenIds(before)
  const newIds = writtenIds(after)
  const span = (s: PlaybackScore, i: number) =>
    (s.measures[i + 1]?.startMs ?? s.durationMs) - s.measures[i]!.startMs

  // the position
  const at = barAt(before.measures, record.positionMs)
  const i = at.index - 1
  const w = oldIds.indexOf(at.id)
  const to = map[w]
  let positionMs = 0
  if (after.measures.length) {
    const fraction =
      to === null || to === undefined
        ? 0
        : (record.positionMs - at.startMs) / (span(before, i) || 1)
    const target =
      to ?? kept(map, w + 1, 1) ?? kept(map, w - 1, -1) ?? 0
    const j = played(after, newIds[target]!, timesBefore(before, i))
    if (j !== undefined)
      positionMs = after.measures[j]!.startMs + fraction * span(after, j)
  }

  // the loop, by playing-order index (1-based)
  let loop: PracticeRecord['loop'] = null
  if (record.loop) {
    const end = (index: number, step: 1 | -1) => {
      const m = before.measures[index - 1]
      if (!m) return undefined
      const target = kept(map, oldIds.indexOf(m.id), step)
      if (target === undefined) return undefined
      const j = played(after, newIds[target]!, timesBefore(before, index - 1))
      return j === undefined ? undefined : j + 1
    }
    const from = end(record.loop.from, 1)
    const last = end(record.loop.to, -1)
    if (from !== undefined && last !== undefined && from <= last) {
      const bars: LoopBars = { from, to: last }
      loop = { ...bars, label: loopLabel(after, bars) }
    }
  }

  const bar = after.measures.length
    ? barAt(after.measures, positionMs).label
    : record.bar
  return {
    ...record,
    positionMs,
    bar,
    lastBar: after.measures.at(-1)?.label ?? record.lastBar,
    progress:
      after.durationMs > 0 ? Math.min(1, positionMs / after.durationMs) : 0,
    loop,
    updatedAt: now.toISOString(),
  }
}
