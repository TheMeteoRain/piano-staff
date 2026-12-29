import { missWeights, newDrillResult, type DrillResult } from './drill-result'
import { startRound, type Answer, type Round } from './drill-round'
import type { NoteMark } from './drill-staff'
import type { Drill, Random } from './drills'
import type { DrillResults } from './ports/drill-results'

// how long an answer shows before the next question: a right one briefly, a
// miss long enough to read the right answer
export const HOLD_RIGHT_MS = 650
export const HOLD_WRONG_MS = 1600
const TICK_MS = 100
/** the row of moving notes stands still this long before it first moves,
 * so the learner can take in the staff */
export const START_DELAY_MS = 900
/** presses closer together than this count once (a double tap, a burst) */
export const SPAM_GRACE_MS = 150
/** presses this soon after a note reaches the question line are dropped: a
 * late press meant for the note before must not answer this one */
export const ANSWER_GRACE_MS = 350
/** answering at your own pace reaches at most this many notes ahead of the
 * question line, so the note answered is always on the staff */
export const OWN_PACE_AHEAD = 3

/** Notes moving in from the right (note drills): the Settings values. */
export interface NoteMotion {
  /** how long a note takes to move one place, onto the question line */
  travelMs: number
  /** the pause after an answer before the notes move on */
  waitMs: number
  /** time to answer a note on the question line */
  answerMs: number
  /** answer the leading note at once: no time limit, no wait */
  ownPace: boolean
}

export interface GameOptions {
  drill: Drill
  random: Random
  /** ask missed items more often (missWeights over the stored results) */
  weightMisses: boolean
  /** resolves once the app can show a question (the notation engine has
   * started), so the first question's time never runs while it loads */
  ready?: Promise<unknown>
  /** notes move in from the right; without it the question stands still */
  motion?: NoteMotion
  /** time to answer a question that stands still (Settings › Time to
   * answer); without it, the drill's own time */
  answerMs?: number

  results: DrillResults
  /** questions in the round */
  length?: number
  /** called on every change: a new question, an answer, the timer */
  onChange: () => void
  /** called once the round is over and its result is stored */
  onFinished: (result: DrillResult) => void
}

/** loading: before the first question; moving: notes travel towards the
 * question line; asking: the question waits for its answer; answered: the
 * answer shows (the wait between notes). */
export type GamePhase = 'loading' | 'moving' | 'asking' | 'answered'

/** A note of the moving row as it is now. `slot` is its place on the staff:
 * 1 is the question line, 0 the place before it, 2 and up the notes to
 * come; fractions while it moves. */
export interface MovingNote {
  /** the question's number in the round, from 0 */
  index: number
  item: string
  slot: number
  mark: Extract<NoteMark, 'current' | 'right' | 'wrong' | 'next'>
  opacity: number
}

const lerp = (a: number, b: number, t: number) => a + (b - a) * t

// upcoming notes fade with their distance (DESIGN.md: 0.32, then 0.14) and
// fade in over the last place as they enter
function fade(slot: number, ahead: number): number {
  if (slot <= 1) return 1
  if (slot < 2) return lerp(1, 0.32, slot - 1)
  if (slot <= 3) return 0.32
  if (slot < 4) return lerp(0.32, 0.14, slot - 3)
  if (slot <= ahead + 1) return 0.14
  return Math.max(0, lerp(0.14, 0, slot - ahead - 1))
}

/**
 * A drill being played: the round, the question timer and the pause after
 * each answer. Answers come from buttons, the on-screen piano, the computer
 * keyboard or MIDI; while an answer shows, further ones are ignored. A
 * question whose time runs out counts as a miss. With `motion`, the notes
 * travel to the question line first and the timer starts when one arrives;
 * the apps draw the row from `row()` on every frame. Plain timers, so both
 * apps run the same game and wrap it in their own reactivity.
 */
export function playDrill(options: GameOptions) {
  const { drill } = options
  let { motion } = options
  let limitMs = motion?.answerMs ?? options.answerMs ?? drill.seconds * 1000
  let round: Round | undefined
  let phase: GamePhase = 'loading'
  let secondsLeft = limitMs / 1000
  let startedAt = new Date()
  let askedAt = 0
  let lastAcceptedAt = -Infinity
  let ticker: ReturnType<typeof setInterval> | undefined
  let hold: ReturnType<typeof setTimeout> | undefined
  let stopped = false
  // the game's clock stands still while the round is paused
  let pausedAt: number | undefined
  let pausedMs = 0
  const now = () => (pausedAt ?? Date.now()) - pausedMs
  // what comes next and when, on the game's clock
  let next: { run: () => void; at: number } | undefined
  function later(run: () => void, ms: number) {
    next = { run, at: now() + ms }
    schedule()
  }
  function schedule() {
    clearTimeout(hold)
    if (!next || pausedAt !== undefined) return
    const { run, at } = next
    hold = setTimeout(() => {
      next = undefined
      run()
    }, at - now())
  }

  // the row's place: the number of the question on the question line,
  // moving from `from` at `since` towards `target`, one place per travelMs
  let from = -1
  let since = 0
  let target = -1

  function position(): number {
    if (!motion || phase === 'loading') return from
    const moved = Math.max(0, now() - since) / motion.travelMs
    return Math.min(target, from + moved)
  }

  /** Moves the row on towards the current question, after `delay`. */
  function move(delay = 0) {
    from = position()
    since = now() + delay
    target = round!.answers.length
    phase = 'moving'
    later(arrive, delay + (target - from) * motion!.travelMs)
    options.onChange()
  }

  function arrive() {
    from = target
    since = now()
    if (!motion!.ownPace) return ask()
    phase = 'asking'
    options.onChange()
  }

  function ask() {
    phase = 'asking'
    askedAt = now()
    secondsLeft = limitMs / 1000
    countDown()
    options.onChange()
  }

  function countDown() {
    clearInterval(ticker)
    if (pausedAt !== undefined) return
    ticker = setInterval(() => {
      secondsLeft = Math.max(0, (limitMs - (now() - askedAt)) / 1000)
      if (secondsLeft === 0) answer(null)
      else options.onChange()
    }, TICK_MS)
  }

  function answer(given: string | null, exact = false): Answer | undefined {
    if (!round?.current() || pausedAt !== undefined) return
    const at = now()
    if (motion?.ownPace) {
      if (phase !== 'moving' && phase !== 'asking') return
      if (round.answers.length - position() >= OWN_PACE_AHEAD) return
    } else if (phase !== 'asking') return
    if (motion && given !== null) {
      if (at - lastAcceptedAt < SPAM_GRACE_MS) return
      if (!motion.ownPace && at - askedAt < ANSWER_GRACE_MS) return
    }
    lastAcceptedAt = at
    clearInterval(ticker)
    const correct = round.answer(given, at - askedAt, exact)
    const holdMs = correct ? HOLD_RIGHT_MS : HOLD_WRONG_MS
    if (round.over()) {
      phase = 'answered'
      options.onChange()
      later(finish, holdMs)
    } else if (motion?.ownPace) {
      askedAt = at
      move()
    } else {
      phase = 'answered'
      options.onChange()
      later(
        motion ? () => move() : ask,
        motion ? motion.waitMs : holdMs,
      )
    }
    return round.answers[round.answers.length - 1]
  }

  let stored = false
  async function store() {
    stored = true
    // the time paused is not time practised
    const paused = Date.now() - now()
    const result = newDrillResult(
      round!,
      new Date(startedAt.getTime() + paused),
    )
    await options.results.add(result)
    return result
  }

  async function finish() {
    const result = await store()
    if (!stopped) options.onFinished(result)
  }

  void (async () => {
    await options.ready?.catch(() => {})
    const weights = options.weightMisses
      ? missWeights(await options.results.list().catch(() => []), drill.id)
      : {}
    if (stopped) return
    round = startRound(drill.id, {
      random: options.random,
      weights,
      length: options.length,
    })
    startedAt = new Date(now())
    askedAt = now()
    if (motion) move(START_DELAY_MS)
    else ask()
  })()

  return {
    get round() {
      return round
    },
    get phase() {
      return phase
    },
    /** seconds left for the current question */
    get secondsLeft() {
      return secondsLeft
    },
    /** the time to answer a question, in seconds; undefined when there is
     * none (own pace) */
    get seconds(): number | undefined {
      return motion?.ownPace ? undefined : limitMs / 1000
    },
    /** the latest answer */
    get last(): Answer | undefined {
      return round?.answers[round.answers.length - 1]
    },
    /** right answers in a row up to the latest one */
    get streak() {
      const answers = round?.answers ?? []
      let n = 0
      for (let i = answers.length - 1; i >= 0 && answers[i]!.correct; i--) n++
      return n
    },
    /** The moving notes on the staff right now, from the one leaving on the
     * left to the last of `ahead` notes after the question line (and the
     * one entering on the right). Read it on every frame. */
    row(ahead: number): MovingNote[] {
      if (!round) return []
      const at = position()
      const answers = round.answers
      const first = Math.max(0, Math.ceil(at - 1.5))
      const last = Math.min(round.length - 1, Math.floor(at + ahead + 1))
      const upcoming = round.ahead(Math.max(0, last - answers.length + 1))
      const notes: MovingNote[] = []
      for (let index = first; index <= last; index++) {
        const slot = 1 + index - at
        const done = answers[index]
        notes.push({
          index,
          item: done ? done.item : upcoming[index - answers.length]!.item,
          slot,
          mark: done
            ? done.correct
              ? 'right'
              : 'wrong'
            : index === answers.length
              ? 'current'
              : 'next',
          opacity: done
            ? Math.max(0, Math.min(1, 1 + 2 * slot))
            : fade(slot, ahead),
        })
      }
      return notes
    },
    /** Answers the current question; null when the time ran out, `exact`
     * for a key played on a MIDI keyboard (see isRight). Returns the answer
     * when it counted. */
    answer,
    /** Stands still, taking no answers, until `resume`. */
    pause() {
      if (pausedAt !== undefined) return
      pausedAt = Date.now()
      clearInterval(ticker)
      clearTimeout(hold)
    },
    /** Goes on where it was paused, with the speeds in Settings now. A
     * question already asked gets its whole time again when they changed. */
    resume(speeds: Pick<GameOptions, 'motion' | 'answerMs'>) {
      if (pausedAt === undefined) return
      const at = position()
      const changed =
        JSON.stringify([motion, limitMs]) !==
        JSON.stringify([
          speeds.motion,
          speeds.motion?.answerMs ?? speeds.answerMs ?? limitMs,
        ])
      // the pause so far goes off the game's clock
      const frozen = now()
      pausedAt = undefined
      pausedMs = Date.now() - frozen
      if (changed) {
        motion = speeds.motion
        limitMs = motion?.answerMs ?? speeds.answerMs ?? limitMs
        if (phase === 'moving') {
          from = at
          since = now()
          later(arrive, (target - from) * motion!.travelMs)
        } else if (phase === 'asking') return motion ? arrive() : ask()
      }
      if (phase === 'asking' && !motion?.ownPace) countDown()
      schedule()
      options.onChange()
    },
    /** Ends the game. A round left early keeps the answers given so far. */
    stop() {
      stopped = true
      clearInterval(ticker)
      clearTimeout(hold)
      if (!stored && round?.answers.some((a) => a.given !== null))
        store().catch((error: unknown) =>
          console.warn('Could not keep the answers', error),
        )
    },
  }
}

export type Game = ReturnType<typeof playDrill>
