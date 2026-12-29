import { describe, expect, it } from 'vitest'
import {
  dayRangeLabel,
  drillSummaries,
  minuteScale,
  newDrillResult,
  practiceChartSummary,
  practiceDays,
  practiceTimeLabel,
  playedDaysLabel,
  seededRandom,
  shortDayLabel,
  startRound,
  streakLabel,
  weekdayLabel,
  practiceRecord,
  recentPlayedMs,
  type DrillId,
  type PlaybackScore,
  type PracticeRecord,
} from '../src'

/** A finished round of `drill` that took `seconds`, answered by `right`. */
function played(
  drill: DrillId,
  finishedAt: string,
  seconds: number,
  right: boolean[],
) {
  const round = startRound(drill, {
    length: right.length,
    random: seededRandom(3),
  })
  for (const ok of right) {
    const item = round.current()!.item
    round.answer(ok ? item : null, 1000)
  }
  const end = new Date(finishedAt)
  return newDrillResult(round, new Date(end.getTime() - seconds * 1000), end)
}

const now = new Date('2026-10-23T18:00:00')

it('adds up drill time per day over the last two weeks', () => {
  const days = practiceDays(
    [
      played('notes-bass', '2026-10-23T09:00:00', 90, [true]),
      played('notes-treble', '2026-10-23T10:00:00', 30, [true]),
      played('notes-bass', '2026-10-20T09:00:00', 60, [true]),
      played('notes-bass', '2026-10-01T09:00:00', 60, [true]),
    ],
    [],
    14,
    now,
  )
  expect(days).toHaveLength(14)
  expect(days[0]!.start).toEqual(new Date('2026-10-10T00:00:00'))
  expect(days[13]!.ms).toBe(120_000)
  expect(days[10]!.ms).toBe(60_000)
  expect(days.filter((d) => d.rounds > 0)).toHaveLength(2)
  expect(days[13]!.rounds).toBe(2)
  expect(dayRangeLabel(days)).toBe('10–23 October')
  expect(minuteScale(days)).toBe(1)
})

it('adds the time pieces were played to each day', () => {
  const score: PlaybackScore = {
    notes: [],
    beats: [],
    durationMs: 1000,
    measures: [{ index: 1, startMs: 0, id: 'm1', label: '1' }],
  }
  const state = { positionMs: 0, loop: null }
  // 5 min on the 20th, then 10 + 3 min today
  const first = practiceRecord(
    'a',
    score,
    state,
    undefined,
    new Date('2026-10-20T20:00:00'),
    5 * 60_000,
  )
  let piece = practiceRecord('a', score, state, first, now, 10 * 60_000)
  piece = practiceRecord('a', score, state, piece, now, 3 * 60_000)
  expect(piece.playedMs).toEqual({
    '2026-10-20': 5 * 60_000,
    '2026-10-23': 13 * 60_000,
  })
  // time from a collection counts for the piece and for the collection
  const from = practiceRecord('a', score, state, piece, now, 60_000, 'duets')
  expect(from.playedMs['2026-10-23']).toBe(14 * 60_000)
  expect(from.playedIn).toEqual({ duets: { '2026-10-23': 60_000 } })
  expect(practiceRecord('a', score, state, from, now, 60_000).playedIn).toEqual(from.playedIn)
  const other = practiceRecord('b', score, state, undefined, now, 60_000)
  const days = practiceDays(
    [played('notes-bass', '2026-10-23T09:00:00', 60, [true])],
    [piece, other],
    14,
    now,
  )
  expect(days[13]).toMatchObject({ ms: 15 * 60_000, rounds: 1 })
  expect(days[10]).toMatchObject({ ms: 5 * 60_000, rounds: 0 })
  // a day with only a piece played keeps the streak
  expect(streakLabel(days)).toBe('1 day')
})

it('splits a piece’s time over the last 14 days by day, over every device', () => {
  const record = {
    playedMs: {
      '2026-10-20': 5 * 60_000,
      '2026-10-22 a1': 61 * 60_000,
      '2026-10-23 a1': 3 * 60_000,
      '2026-10-23 b2': 5 * 60_000,
      '2026-10-10 b2': 60_000,
      '2026-10-09 b2': 60_000,
    },
  } as unknown as PracticeRecord
  expect(playedDaysLabel(record, now)).toBe(
    'Today 8 min · Yesterday 1 h 1 min · 3 days ago 5 min · 1 more day',
  )
  const days = practiceDays([], [record], 14, now)
  expect(days.slice(-2).map((d) => d.ms / 60_000)).toEqual([61, 8])
  // the 14th day back counts, the one before it does not
  expect(recentPlayedMs(record, now)).toBe(75 * 60_000)
  expect(playedDaysLabel({ playedMs: {} } as PracticeRecord, now)).toBe('')
})

it('closing a score says nothing of when it was practised', () => {
  const score: PlaybackScore = {
    notes: [],
    beats: [],
    durationMs: 1000,
    measures: [{ index: 1, startMs: 0, id: 'm1', label: '1' }],
  }
  const state = { positionMs: 0, loop: null }
  const at = new Date('2026-10-22T20:00:00')
  const played = practiceRecord('a', score, state, undefined, at, 60_000, undefined, 'a1')
  expect(played.playedMs).toEqual({ '2026-10-22 a1': 60_000 })
  const closed = practiceRecord('a', score, state, played, now)
  expect(closed.practisedAt).toBe(at.toISOString())
  expect(closed.playedMs).toEqual(played.playedMs)
})

it('labels the chart days and sums the chart up in a sentence', () => {
  const day = new Date('2026-10-19T00:00:00')
  expect(weekdayLabel(day)).toBe('Mon')
  expect(shortDayLabel(day)).toBe('Mon 19 Oct')
  const days = practiceDays(
    [
      played('notes-bass', '2026-10-19T09:00:00', 35 * 60, [true]),
      played('notes-bass', '2026-10-23T09:00:00', 60, [true]),
    ],
    [],
    14,
    now,
  )
  expect(practiceChartSummary(days)).toBe(
    '36 min on 2 of the last 14 days. Most on Mon 19 Oct: 35 min.',
  )
  expect(practiceChartSummary(practiceDays([], [], 14, now))).toBe(
    'No practice in the last 14 days.',
  )
})

it('names practice time the way the screens show it', () => {
  expect(practiceTimeLabel(48_000)).toBe('48 s')
  expect(practiceTimeLabel(12 * 60_000)).toBe('12 min')
  expect(practiceTimeLabel((4 * 60 + 23) * 60_000)).toBe('4 h 23 min')
})

it('sums up each played drill: last, change, best, rounds and misses', () => {
  const [treble, bass, ...older] = drillSummaries([
    // before the last 14 days
    played('notes-bass', '2026-10-09T09:00:00', 60, [false, false]),
    played('keys-sharps', '2026-10-09T09:00:00', 60, [true]),
    played('notes-bass', '2026-10-20T09:00:00', 60, [true, true]),
    played('notes-bass', '2026-10-22T09:00:00', 60, [true, false]),
    played('notes-treble', '2026-10-21T09:00:00', 60, [false, false]),
  ], now)
  expect(older).toEqual([])
  // drills keep their own order, not the order they were played in
  expect(treble!.drill).toBe('notes-treble')
  expect(bass!.drill).toBe('notes-bass')
  expect(bass!.rounds).toBe(2)
  expect(bass!.change).toBe(-50)
  expect(bass!.best).toBe(100)
  expect(bass!.missed).toHaveLength(1)
  expect(treble!.change).toBeUndefined()
})

describe('streakLabel', () => {
  const day = (rounds: number) => ({
    start: new Date(),
    ms: rounds * 60_000,
    rounds,
  })
  it('counts the days in a row up to today, or yesterday', () => {
    expect(streakLabel([day(1), day(0), day(1), day(1)])).toBe('2 days')
    expect(streakLabel([day(1), day(1), day(0)])).toBe('2 days')
    expect(streakLabel([day(1), day(0), day(0)])).toBe('0 days')
    expect(streakLabel([day(0), day(1)])).toBe('1 day')
    expect(streakLabel([])).toBe('0 days')
  })
})
