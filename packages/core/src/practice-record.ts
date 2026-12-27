import { SCHEMA_VERSION } from './piece'
import { barAt, loopLabel, type PracticeState } from './practice'
import type { PlaybackScore } from './score'

/** Where the learner left a piece: one record per piece, saved while
 * practising. Records follow the same rules as pieces: client id,
 * timestamps, never hard-deleted, versioned. */
export interface PracticeRecord {
  id: string
  pieceId: string
  practisedAt: string
  positionMs: number
  /** the written number of the bar at that position, and of the last bar */
  bar: string
  lastBar: string
  /** how far into the piece, 0–1 */
  progress: number
  /** the last loop, by playing-order index, with its bars as written */
  loop: { from: number; to: number; label: string } | null
  /** time spent playing the piece each day, by the day in the device's
   * time zone ("2026-10-25") */
  playedMs: Record<string, number>
  /** the part of that time it was opened from a collection, by the
   * collection's id */
  playedIn: Record<string, Record<string, number>>
  createdAt: string
  updatedAt: string
  deleted: boolean
  schemaVersion: number
}

/** "2026-10-25": a day in the device's time zone, as practice time is kept. */
export const dayKey = (d: Date) =>
  `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`

/** The record of a practice session, updating `previous` when there is one
 * so the record keeps its id. A loop that was on stays the last loop after
 * it is switched off. `playedMs`, the time played since `previous`, is
 * added to today's practice time, and to that of the collection it was
 * opened from. */
export function practiceRecord(
  pieceId: string,
  score: PlaybackScore,
  state: Pick<PracticeState, 'positionMs' | 'loop'>,
  previous?: PracticeRecord,
  now = new Date(),
  playedMs = 0,
  collectionId?: string,
): PracticeRecord {
  const at = now.toISOString()
  const today = dayKey(now)
  const plus = (days: Record<string, number> = {}) =>
    playedMs > 0 ? { ...days, [today]: (days[today] ?? 0) + playedMs } : days
  const playedIn = previous?.playedIn ?? {}
  return {
    id: previous?.id ?? crypto.randomUUID(),
    pieceId,
    practisedAt: at,
    positionMs: state.positionMs,
    bar: barAt(score.measures, state.positionMs).label,
    lastBar: score.measures.at(-1)!.label,
    progress:
      score.durationMs > 0
        ? Math.min(1, state.positionMs / score.durationMs)
        : 0,
    loop: state.loop
      ? { ...state.loop, label: loopLabel(score, state.loop) }
      : (previous?.loop ?? null),
    playedMs: plus(previous?.playedMs),
    playedIn:
      collectionId && playedMs > 0
        ? { ...playedIn, [collectionId]: plus(playedIn[collectionId]) }
        : playedIn,
    createdAt: previous?.createdAt ?? at,
    updatedAt: at,
    deleted: false,
    schemaVersion: SCHEMA_VERSION,
  }
}

/** A piece's time played over every day of its record. */
export const playedMsTotal = (record: PracticeRecord) =>
  Object.values(record.playedMs).reduce((sum, ms) => sum + ms, 0)

const MONTHS = 'Jan Feb Mar Apr May Jun Jul Aug Sep Oct Nov Dec'.split(' ')
const day = (d: Date) =>
  new Date(d.getFullYear(), d.getMonth(), d.getDate()).getTime()

/** When a piece was last practised, in the device's time zone: "Today,
 * 18:40", "Yesterday", "3 days ago" within a week, then "12 Oct". */
export function practisedLabel(practisedAt: string, now = new Date()): string {
  const at = new Date(practisedAt)
  const days = Math.round((day(now) - day(at)) / 86_400_000)
  const pad = (n: number) => String(n).padStart(2, '0')
  if (days <= 0) return `Today, ${pad(at.getHours())}:${pad(at.getMinutes())}`
  if (days === 1) return 'Yesterday'
  if (days < 7) return `${days} days ago`
  const date = `${at.getDate()} ${MONTHS[at.getMonth()]}`
  return at.getFullYear() === now.getFullYear()
    ? date
    : `${date} ${at.getFullYear()}`
}
