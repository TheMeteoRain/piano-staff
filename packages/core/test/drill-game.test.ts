import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import {
  ANSWER_GRACE_MS,
  HOLD_RIGHT_MS,
  HOLD_WRONG_MS,
  OWN_PACE_AHEAD,
  SPAM_GRACE_MS,
  START_DELAY_MS,
  type NoteMotion,
  drill,
  durationMs,
  itemsToRevisit,
  lastResult,
  playDrill,
  playedThisWeek,
  seededRandom,
  type DrillResult,
} from '../src'

beforeEach(() => vi.useFakeTimers())
afterEach(() => vi.useRealTimers())

function play(length = 2, extra: { answerMs?: number } = {}) {
  const stored: DrillResult[] = []
  const finished: DrillResult[] = []
  const game = playDrill({
    drill: drill('notes-treble')!,
    length,
    ...extra,
    random: seededRandom(1),
    weightMisses: true,
    results: {
      add: async (r) => void stored.push(r),
      list: async () => stored,
    },
    onChange: () => {},
    onFinished: (r) => finished.push(r),
  })
  return { game, stored, finished }
}

it('asks, holds the answer, then asks the next question', async () => {
  const { game } = play()
  await vi.advanceTimersByTimeAsync(0)
  expect(game.phase).toBe('asking')
  game.answer(game.round!.current()!.item[0]!)
  expect(game.phase).toBe('answered')
  expect(game.streak).toBe(1)
  // a second answer while the first one shows is ignored
  game.answer('C')
  expect(game.round!.answers).toHaveLength(1)
  await vi.advanceTimersByTimeAsync(HOLD_RIGHT_MS)
  expect(game.phase).toBe('asking')
})

it('counts a question whose time runs out as a miss', async () => {
  const { game } = play()
  await vi.advanceTimersByTimeAsync(5000)
  expect(game.last).toMatchObject({ given: null, correct: false })
  expect(game.streak).toBe(0)
})

it('takes the time to answer from Settings', async () => {
  const { game } = play(2, { answerMs: 2000 })
  await vi.advanceTimersByTimeAsync(0)
  expect(game.seconds).toBe(2)
  await vi.advanceTimersByTimeAsync(2000)
  expect(game.last).toMatchObject({ given: null, correct: false })
})

it('stores the result once the round is over', async () => {
  const { game, stored, finished } = play(2)
  await vi.advanceTimersByTimeAsync(0)
  game.answer('X')
  await vi.advanceTimersByTimeAsync(HOLD_WRONG_MS)
  game.answer(game.round!.current()!.item[0]!)
  await vi.advanceTimersByTimeAsync(HOLD_RIGHT_MS)
  expect(stored).toHaveLength(1)
  expect(finished).toEqual(stored)
  expect(stored[0]).toMatchObject({
    drill: 'notes-treble',
    asked: 2,
    correct: 1,
  })
})

const MOTION: NoteMotion = {
  travelMs: 2000,
  waitMs: 1000,
  answerMs: 4000,
  ownPace: false,
}

function moving(motion: Partial<NoteMotion> = {}, length = 3) {
  const stored: DrillResult[] = []
  const game = playDrill({
    drill: drill('notes-bass')!,
    length,
    random: seededRandom(4),
    weightMisses: false,
    motion: { ...MOTION, ...motion },
    results: {
      add: async (r) => void stored.push(r),
      list: async () => stored,
    },
    onChange: () => {},
    onFinished: () => {},
  })
  const right = () => game.round!.current()!.item[0]!
  const asked = () =>
    game.row(3).find((n) => n.index === game.round!.answers.length)
  return { game, stored, right, asked }
}

describe('moving notes', () => {
  it('waits, then moves the first note to the question line before asking', async () => {
    const { game, asked } = moving()
    await vi.advanceTimersByTimeAsync(0)
    expect(game.phase).toBe('moving')
    expect(asked()!.slot).toBe(2)
    await vi.advanceTimersByTimeAsync(START_DELAY_MS)
    expect(asked()!.slot).toBe(2)
    await vi.advanceTimersByTimeAsync(MOTION.travelMs / 2)
    expect(asked()!.slot).toBeCloseTo(1.5)
    expect(game.phase).toBe('moving')
    // answers while the note travels are ignored
    game.answer('C')
    expect(game.round!.answers).toHaveLength(0)
    await vi.advanceTimersByTimeAsync(MOTION.travelMs / 2)
    expect(game.phase).toBe('asking')
    expect(asked()).toMatchObject({ slot: 1, mark: 'current', opacity: 1 })
  })

  it('starts the timer when the note arrives and counts a timeout as a miss', async () => {
    const { game } = moving()
    await vi.advanceTimersByTimeAsync(START_DELAY_MS + MOTION.travelMs)
    expect(game.secondsLeft).toBe(4)
    await vi.advanceTimersByTimeAsync(MOTION.answerMs)
    expect(game.last).toMatchObject({ given: null, correct: false })
    expect(game.phase).toBe('answered')
  })

  it('drops a press right after a note arrives, then takes the answer', async () => {
    const { game, right } = moving()
    await vi.advanceTimersByTimeAsync(START_DELAY_MS + MOTION.travelMs)
    game.answer(right())
    expect(game.round!.answers).toHaveLength(0)
    await vi.advanceTimersByTimeAsync(ANSWER_GRACE_MS)
    game.answer(right())
    expect(game.last).toMatchObject({ correct: true })
  })

  it('holds the answered note for the wait, then moves it on as the next arrives', async () => {
    const { game, right } = moving()
    await vi.advanceTimersByTimeAsync(START_DELAY_MS + MOTION.travelMs + 500)
    game.answer(right())
    expect(game.phase).toBe('answered')
    await vi.advanceTimersByTimeAsync(MOTION.waitMs)
    expect(game.phase).toBe('moving')
    await vi.advanceTimersByTimeAsync(MOTION.travelMs / 2)
    const [answered, next] = game.row(3)
    // the answered note keeps its look as it travels on to the left
    expect(answered).toMatchObject({ index: 0, mark: 'right', opacity: 1 })
    expect(answered!.slot).toBeCloseTo(0.5)
    expect(next!.slot).toBeCloseTo(1.5)
    await vi.advanceTimersByTimeAsync(MOTION.travelMs / 2)
    expect(game.phase).toBe('asking')
    expect(game.row(3)[0]).toMatchObject({ index: 0, slot: 0, mark: 'right' })
  })

  it('takes answers at your own pace, with no timer and no wait', async () => {
    const { game, right } = moving({ ownPace: true }, 5)
    await vi.advanceTimersByTimeAsync(0)
    expect(game.seconds).toBeUndefined()
    // the leading note answers at once, even while it is still moving
    game.answer(right())
    expect(game.round!.answers).toHaveLength(1)
    expect(game.phase).toBe('moving')
    // a second press straight after counts once
    game.answer(right())
    expect(game.round!.answers).toHaveLength(1)
    await vi.advanceTimersByTimeAsync(SPAM_GRACE_MS)
    game.answer(right())
    await vi.advanceTimersByTimeAsync(SPAM_GRACE_MS)
    game.answer(right())
    await vi.advanceTimersByTimeAsync(SPAM_GRACE_MS)
    // never more than OWN_PACE_AHEAD notes ahead of the question line
    game.answer(right())
    expect(game.round!.answers).toHaveLength(OWN_PACE_AHEAD)
    await vi.advanceTimersByTimeAsync(MOTION.travelMs * 3)
    game.answer(right())
    expect(game.round!.answers).toHaveLength(OWN_PACE_AHEAD + 1)
    // nothing runs out while you think
    await vi.advanceTimersByTimeAsync(60_000)
    expect(game.round!.answers).toHaveLength(OWN_PACE_AHEAD + 1)
    expect(game.phase).toBe('asking')
  })

  it('fades the notes to come and stores the round at the end', async () => {
    const { game, stored, right } = moving({ waitMs: 0 }, 2)
    await vi.advanceTimersByTimeAsync(START_DELAY_MS + MOTION.travelMs)
    expect(game.row(3).map((n) => [n.mark, n.opacity])).toEqual([
      ['current', 1],
      ['next', 0.32],
    ])
    await vi.advanceTimersByTimeAsync(ANSWER_GRACE_MS)
    game.answer(right())
    await vi.advanceTimersByTimeAsync(MOTION.travelMs + ANSWER_GRACE_MS)
    game.answer('X')
    await vi.advanceTimersByTimeAsync(HOLD_WRONG_MS)
    expect(stored[0]).toMatchObject({ asked: 2, correct: 1 })
  })
})

describe('paused', () => {
  const speeds: NoteMotion = {
    travelMs: 1000,
    waitMs: 500,
    answerMs: 4000,
    ownPace: false,
  }
  function start(motion?: NoteMotion) {
    const stored: DrillResult[] = []
    const game = playDrill({
      drill: drill('notes-treble')!,
      length: 2,
      motion,
      answerMs: 4000,
      random: seededRandom(1),
      weightMisses: false,
      results: { add: async (r) => void stored.push(r), list: async () => [] },
      onChange: () => {},
      onFinished: () => {},
    })
    return { game, stored }
  }

  it('a question keeps the time it had left and takes no answers', async () => {
    const { game, stored } = start()
    await vi.advanceTimersByTimeAsync(1000)
    game.pause()
    await vi.advanceTimersByTimeAsync(60_000)
    expect(game.phase).toBe('asking')
    expect(game.answer('C')).toBeUndefined()
    game.resume({ answerMs: 4000 })
    await vi.advanceTimersByTimeAsync(2900)
    expect(game.round!.answers).toHaveLength(0)
    await vi.advanceTimersByTimeAsync(200)
    expect(game.round!.answers).toHaveLength(1)
    // the minute paused is not time practised
    await vi.advanceTimersByTimeAsync(20_000)
    const [result] = stored
    expect(
      Date.parse(result!.finishedAt) - Date.parse(result!.startedAt),
    ).toBeLessThan(15_000)
  })

  it('a moving note stands still, then goes on at the speed set meanwhile', async () => {
    const { game } = start(speeds)
    await vi.advanceTimersByTimeAsync(START_DELAY_MS + 500)
    game.pause()
    const at = game.row(3)[0]!.slot
    await vi.advanceTimersByTimeAsync(5000)
    expect(game.row(3)[0]!.slot).toBe(at)
    game.resume({ motion: { ...speeds, travelMs: 4000 } })
    expect(game.row(3)[0]!.slot).toBeCloseTo(at)
    await vi.advanceTimersByTimeAsync(1900)
    expect(game.phase).toBe('moving')
    await vi.advanceTimersByTimeAsync(200)
    expect(game.phase).toBe('asking')
  })

  it('while a round loads or an answer shows, it waits too', async () => {
    const { game } = start()
    game.pause()
    await vi.advanceTimersByTimeAsync(10_000)
    expect(game.secondsLeft).toBe(4)
    game.resume({ answerMs: 4000 })
    game.answer('C')
    game.pause()
    await vi.advanceTimersByTimeAsync(10_000)
    expect(game.phase).toBe('answered')
    game.resume({ answerMs: 4000 })
    await vi.advanceTimersByTimeAsync(HOLD_WRONG_MS)
    expect(game.phase).toBe('asking')
  })

  it('own pace switched on takes the time limit away, and off gives it back', async () => {
    const { game } = start(speeds)
    await vi.advanceTimersByTimeAsync(START_DELAY_MS + 1500)
    game.pause()
    game.resume({ motion: { ...speeds, ownPace: true } })
    expect(game.seconds).toBeUndefined()
    await vi.advanceTimersByTimeAsync(30_000)
    expect(game.round!.answers).toHaveLength(0)
    game.pause()
    game.resume({ motion: speeds })
    await vi.advanceTimersByTimeAsync(4100)
    expect(game.round!.answers).toHaveLength(1)
  })
})

describe('leaving a round early', () => {
  it('keeps the answers given, as a round without a score', async () => {
    const { game, stored, finished } = play(5)
    await vi.advanceTimersByTimeAsync(0)
    game.answer(game.round!.current()!.item[0]!)
    await vi.advanceTimersByTimeAsync(HOLD_RIGHT_MS + 5000)
    game.pause()
    await vi.advanceTimersByTimeAsync(60_000)
    game.stop()
    await vi.advanceTimersByTimeAsync(0)
    expect(stored).toMatchObject([{ asked: 2, correct: 1, unfinished: true }])
    // the minute paused is not time practised
    expect(durationMs(stored[0]!)).toBe(HOLD_RIGHT_MS + 5000)
    expect(finished).toEqual([])
    expect(lastResult(stored, 'notes-treble')).toBeUndefined()
    expect(playedThisWeek(stored)).toBe(0)
    // what was missed still comes up more often
    expect(itemsToRevisit(stored, 'notes-treble')).toEqual([stored[0]!.answers[1]!.item])
  })

  it('left while the last answer shows, the round counts, once', async () => {
    const { game, stored } = play(1)
    await vi.advanceTimersByTimeAsync(0)
    game.answer('C')
    game.stop()
    await vi.advanceTimersByTimeAsync(5000)
    expect(stored).toHaveLength(1)
    expect(stored[0]!.unfinished).toBeUndefined()
  })

  it('keeps nothing when nothing was answered', async () => {
    const { game, stored } = play()
    await vi.advanceTimersByTimeAsync(5000)
    game.stop()
    await vi.advanceTimersByTimeAsync(0)
    expect(stored).toEqual([])
  })
})
