import { SCHEMA_VERSION } from './piece'
import { barAt, loopLabel, type PracticeState } from './practice'
import type { PlaybackScore } from './score'
import type { Hands } from './wait-mode'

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
  /** the practice tempo (1 = written) and the Hands tool's choice; without
   * them the written tempo and both hands */
  tempo?: number
  hands?: Hands
  /** time spent playing the piece, by the day in the device's time zone and
   * the device it was played on ("2026-10-25 1f0c9a2b"): each device counts
   * its own, so two devices' records add up (mergePractice) */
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

/** The day of a key of `playedMs`. */
export const dayOf = (key: string) => key.slice(0, 10)

/** The name this device counts its practice time under, made the first time. */
export function practiceDevice(preferences: {
  get(key: 'practiceDevice'): string
  set(key: 'practiceDevice', value: string): void
}): string {
  if (!preferences.get('practiceDevice'))
    preferences.set('practiceDevice', crypto.randomUUID().slice(0, 8))
  return preferences.get('practiceDevice')
}

/** What a record keeps of the practice state. */
export type PracticePlace = Pick<PracticeState, 'positionMs' | 'loop'> &
  Partial<Pick<PracticeState, 'tempo' | 'hands'>>

/** Whether a record already has this place, loop, tempo and hands. */
export const isKept = (record: PracticeRecord, at: PracticePlace) =>
  record.positionMs === at.positionMs &&
  (record.tempo ?? 1) === (at.tempo ?? 1) &&
  (record.hands ?? 'both') === (at.hands ?? 'both') &&
  (!at.loop ||
    (record.loop?.from === at.loop.from && record.loop.to === at.loop.to))

/** The record of a practice session, updating `previous` when there is one
 * so the record keeps its id. A loop that was on stays the last loop after
 * it is switched off. `playedMs`, the time played since `previous`, is
 * added to today's practice time on this `device`, and to that of the
 * collection it was opened from. Without any, the piece was last practised
 * when it was before. */
export function practiceRecord(
  pieceId: string,
  score: PlaybackScore,
  state: PracticePlace,
  previous?: PracticeRecord,
  now = new Date(),
  playedMs = 0,
  collectionId?: string,
  device?: string,
): PracticeRecord {
  const at = now.toISOString()
  const today = device ? `${dayKey(now)} ${device}` : dayKey(now)
  const plus = (days: Record<string, number> = {}) =>
    playedMs > 0 ? { ...days, [today]: (days[today] ?? 0) + playedMs } : days
  const playedIn = previous?.playedIn ?? {}
  return {
    id: previous?.id ?? crypto.randomUUID(),
    pieceId,
    practisedAt: playedMs > 0 ? at : (previous?.practisedAt ?? at),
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
    tempo: state.tempo ?? previous?.tempo,
    hands: state.hands ?? previous?.hands,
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

/** The time played each day, newest day first. */
export function playedDays(record: PracticeRecord): { day: string; ms: number }[] {
  const days = new Map<string, number>()
  for (const [key, ms] of Object.entries(record.playedMs))
    if (ms > 0) days.set(dayOf(key), (days.get(dayOf(key)) ?? 0) + ms)
  return [...days]
    .map(([day, ms]) => ({ day, ms }))
    .sort((a, b) => b.day.localeCompare(a.day))
}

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
