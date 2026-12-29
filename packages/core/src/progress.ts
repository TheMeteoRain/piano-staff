import {
  durationMs,
  missedItems,
  percent,
  scored,
  type DrillResult,
  type ItemTally,
} from './drill-result'
import { DRILLS, type DrillId } from './drills'
import {
  dayKey,
  dayOf,
  playedDays,
  practisedLabel,
  type PracticeRecord,
} from './practice-record'

const startOfDay = (d: Date) =>
  new Date(d.getFullYear(), d.getMonth(), d.getDate())

/** Progress covers the last two weeks, today included; nothing older is
 * shown as progress. */
export const PROGRESS_DAYS = 14

/** The first day Progress covers, as "2026-10-10". */
const progressSince = (now: Date) =>
  dayKey(
    new Date(
      now.getFullYear(),
      now.getMonth(),
      now.getDate() - (PROGRESS_DAYS - 1),
    ),
  )

/** The days a score was played within the days Progress covers, newest first. */
const recentDays = (record: PracticeRecord, now: Date) =>
  playedDays(record).filter(({ day }) => day >= progressSince(now))

/** The time a score was played within the days Progress covers. */
export const recentPlayedMs = (record: PracticeRecord, now = new Date()) =>
  recentDays(record, now).reduce((sum, { ms }) => sum + ms, 0)

export interface PracticeDay {
  /** midnight of the day, in the device's time zone */
  start: Date
  /** time spent that day in drill rounds finished and in pieces played */
  ms: number
  /** drill rounds finished that day */
  rounds: number
}

/** Time practised per day over the last `days` days, oldest first, today
 * last: drill rounds and the time pieces were played. */
export function practiceDays(
  results: DrillResult[],
  records: PracticeRecord[] = [],
  days = PROGRESS_DAYS,
  now = new Date(),
): PracticeDay[] {
  const today = startOfDay(now)
  const out = Array.from({ length: days }, (_, i) => ({
    start: new Date(
      today.getFullYear(),
      today.getMonth(),
      today.getDate() - (days - 1 - i),
    ),
    ms: 0,
    rounds: 0,
  }))
  for (const r of results) {
    const day = startOfDay(new Date(r.finishedAt)).getTime()
    const slot = out.find((d) => d.start.getTime() === day)
    if (!slot) continue
    slot.ms += Math.max(0, durationMs(r))
    if (!r.unfinished) slot.rounds++
  }
  const byKey = new Map(out.map((d) => [dayKey(d.start), d]))
  for (const r of records)
    for (const [day, ms] of Object.entries(r.playedMs)) {
      const slot = byKey.get(dayOf(day))
      if (slot) slot.ms += ms
    }
  return out
}

/** Days in a row with practice, up to today; a day not practised yet
 * today does not break it. "2 days", "1 day", "0 days". */
export function streakLabel(days: PracticeDay[]): string {
  const practised = days.map((d) => d.ms > 0)
  if (!practised.at(-1)) practised.pop()
  let n = 0
  while (practised.at(-1 - n)) n++
  return `${n} ${n === 1 ? 'day' : 'days'}`
}

/** "4 h 23 min", "12 min", "48 s" */
export function practiceTimeLabel(ms: number): string {
  const s = Math.round(ms / 1000)
  if (s < 60) return `${s} s`
  const min = Math.round(s / 60)
  return min < 60 ? `${min} min` : `${Math.floor(min / 60)} h ${min % 60} min`
}

/** A piece's time by day over the last two weeks, newest first: "Today 8 min · Yesterday 1 h 1 min ·
 * 3 more days". Empty without any. */
export function playedDaysLabel(record: PracticeRecord, now = new Date(), show = 3): string {
  const days = recentDays(record, now)
  const more = days.length - show
  return [
    ...days
      .slice(0, show)
      .map(
        ({ day, ms }) =>
          `${practisedLabel(`${day}T12:00:00`, now).split(',')[0]} ${practiceTimeLabel(ms)}`,
      ),
    ...(more > 0 ? [`${more} more ${more === 1 ? 'day' : 'days'}`] : []),
  ].join(' · ')
}

const MONTHS =
  'January February March April May June July August September October November December'.split(
    ' ',
  )

/** "10–23 October", or "28 September – 11 October" across two months. */
export function dayRangeLabel(days: PracticeDay[]): string {
  const first = days[0]!.start
  const last = days[days.length - 1]!.start
  return first.getMonth() === last.getMonth()
    ? `${first.getDate()}–${last.getDate()} ${MONTHS[last.getMonth()]}`
    : `${first.getDate()} ${MONTHS[first.getMonth()]} – ${last.getDate()} ${MONTHS[last.getMonth()]}`
}

const WEEKDAYS = 'Sun Mon Tue Wed Thu Fri Sat'.split(' ')

/** "Mon", the chart's weekday label under a day */
export const weekdayLabel = (day: Date) => WEEKDAYS[day.getDay()]!

/** "Mon 19 Oct", the day in the chart's detail and its bars' names */
export const shortDayLabel = (day: Date) =>
  `${weekdayLabel(day)} ${day.getDate()} ${MONTHS[day.getMonth()]!.slice(0, 3)}`

/** What the chart shows, in a sentence: "4 h 23 min on 11 of the last 14
 * days. Most on Mon 19 Oct: 35 min." */
export function practiceChartSummary(days: PracticeDay[]): string {
  const practised = days.filter((d) => d.ms > 0)
  if (practised.length === 0)
    return `No practice in the last ${days.length} days.`
  const total = practised.reduce((sum, d) => sum + d.ms, 0)
  const most = practised.reduce((a, b) => (b.ms > a.ms ? b : a))
  return `${practiceTimeLabel(total)} on ${practised.length} of the last ${days.length} days. Most on ${shortDayLabel(most.start)}: ${practiceTimeLabel(most.ms)}.`
}

/** The chart's scale: gridlines at 0, `step` and `2 × step` minutes, the
 * top line at or above the longest day. */
export function minuteScale(days: PracticeDay[]): number {
  const most = Math.max(...days.map((d) => d.ms)) / 60_000
  return (
    [1, 2, 5, 10, 15, 20, 30, 60, 90, 120].find((s) => 2 * s >= most) ?? 180
  )
}

export interface DrillSummary {
  drill: DrillId
  last: DrillResult
  /** percentage points from the round before the last; undefined after
   * one round */
  change?: number
  /** the best score, as a whole percentage */
  best: number
  rounds: number
  /** the items missed most over those rounds, up to three */
  missed: ItemTally[]
}

/** Every drill played in the last two weeks, from the rounds of those days,
 * in the drills' own order; flash card decks leave the scores alone. */
export function drillSummaries(
  results: DrillResult[],
  now = new Date(),
): DrillSummary[] {
  const since = progressSince(now)
  const recent = scored(results).filter(
    (r) => dayKey(new Date(r.finishedAt)) >= since,
  )
  return DRILLS.flatMap((d) => {
    const rounds = recent
      .filter((r) => r.drill === d.id)
      .sort((a, b) => a.finishedAt.localeCompare(b.finishedAt))
    const last = rounds[rounds.length - 1]
    if (!last) return []
    const previous = rounds[rounds.length - 2]
    return [
      {
        drill: d.id,
        last,
        change: previous && percent(last) - percent(previous),
        best: Math.max(...rounds.map(percent)),
        rounds: rounds.length,
        missed: missedItems(rounds.flatMap((r) => r.answers)).slice(0, 3),
      },
    ]
  })
}
