import type { LoopRange, Metronome, Player } from './ports/player'
import type { Measure, Part, PlaybackScore } from './score'
import {
  CHORD_MS,
  askedTogether,
  handsMuted,
  nextStop,
  type Hands,
  type WaitStop,
} from './wait-mode'

/** A loop over whole bars, by playing-order index (Measure.index), both
 * ends included. */
export interface LoopBars {
  from: number
  to: number
}

/** A loop over the bars from `a` to `b`, in either order (drawn on the
 * music from the bar pressed to the bar under the pointer). */
export const loopBetween = (a: number, b: number): LoopBars => ({
  from: Math.min(a, b),
  to: Math.max(a, b),
})

/** A loop with one end moved to a bar; it keeps at least one bar. */
export function resizeLoop(
  loop: LoopBars,
  end: 'from' | 'to',
  bar: number,
): LoopBars {
  return end === 'from'
    ? { from: Math.min(bar, loop.to), to: loop.to }
    : { from: loop.from, to: Math.max(bar, loop.from) }
}

/** The part of a loop that a score of `bars` bars has, if any: a piece can
 * get a shorter score than the loop was set on. */
export const loopWithin = (
  loop: LoopBars | null | undefined,
  bars: number,
): LoopBars | undefined =>
  loop && loop.from <= bars
    ? { from: loop.from, to: Math.min(loop.to, bars) }
    : undefined

/** Slowest and fastest practice tempo, as a factor of the written tempo. */
export const TEMPO_MIN = 0.5
export const TEMPO_MAX = 1
export const TEMPO_STEP = 0.05

/** The bar playing at a time: the last one that starts at or before it. */
export function barAt(measures: Measure[], timeMs: number): Measure {
  let lo = 0
  let hi = measures.length - 1
  while (lo < hi) {
    const mid = (lo + hi + 1) >> 1
    if (measures[mid]!.startMs <= timeMs) lo = mid
    else hi = mid - 1
  }
  return measures[lo]!
}

/** Where a bar starts and ends (the next bar's start, or the end of the
 * piece). */
export function barSpan(score: PlaybackScore, index: number): LoopRange {
  const bar = score.measures[index - 1]!
  const next = score.measures[index]
  return { startMs: bar.startMs, endMs: next?.startMs ?? score.durationMs }
}

/** The time range a loop of bars covers. */
export function loopRange(score: PlaybackScore, loop: LoopBars): LoopRange {
  return {
    startMs: barSpan(score, loop.from).startMs,
    endMs: barSpan(score, loop.to).endMs,
  }
}

/** A loop's bars as the score numbers them: "15–18", or "7" for one bar. */
export function loopLabel(score: PlaybackScore, loop: LoopBars): string {
  const from = score.measures[loop.from - 1]!.label
  const to = score.measures[loop.to - 1]!.label
  return from === to ? from : `${from}–${to}`
}

/** The beat a time is in and the beats a minute there (undefined for a score
 * without beats). */
function beatAt(score: PlaybackScore, timeMs: number) {
  const { beats } = score
  if (beats.length < 2) return undefined
  let i = beats.findIndex((b) => b.timeMs > timeMs)
  if (i < 1) i = i === 0 ? 1 : beats.length - 1
  const { timeMs: startMs, quarters = 1, parts = 2 } = beats[i - 1]!
  return { bpm: 60_000 / (beats[i]!.timeMs - startMs), quarters, parts }
}

/** The written tempo at a time in quarter notes per minute, from the beats
 * around it (undefined for a score without beats). */
export function markedBpm(
  score: PlaybackScore,
  timeMs: number,
): number | undefined {
  const beat = beatAt(score, timeMs)
  return beat && beat.bpm * beat.quarters
}

/** The name of each beat unit the app draws, by its length in quarters. */
const UNIT_NAMES: Record<number, string> = {
  0.5: 'eighth',
  0.75: 'dotted eighth',
  1: 'quarter',
  1.5: 'dotted quarter',
  2: 'half',
  3: 'dotted half',
}

/** The written tempo at a time, counted in the score's beat unit
 * ({ bpm: 51, quarters: 1.5 } in a 6/8 marked "♩. = 51"); a unit the app
 * doesn't draw counts quarters. Undefined for a score without beats. */
export function markedBeat(
  score: PlaybackScore,
  timeMs: number,
): MarkedBeat | undefined {
  const beat = beatAt(score, timeMs)
  if (!beat) return undefined
  const region = (score.beatUnits ?? [])
    .filter((u) => u.timeMs <= timeMs)
    .at(-1)
  const quarters = region && UNIT_NAMES[region.quarters] ? region.quarters : 1
  return {
    bpm: (beat.bpm * beat.quarters) / quarters,
    quarters,
    clicks: { bpm: beat.bpm, parts: beat.parts },
  }
}

export interface MarkedBeat {
  /** beats a minute */
  bpm: number
  /** the beat unit's length in quarter notes: 0.5, 0.75, 1, 1.5, 2 or 3 */
  quarters: number
  /** what the metronome counts, whatever note the tempo is written in: the
   * time signature's beats a minute, and the parts its smallest clicks divide
   * one in */
  clicks: { bpm: number; parts: number }
}

/** A beat unit in words: "dotted quarter". */
export const beatUnitName = (quarters: number) =>
  UNIT_NAMES[quarters] ?? 'quarter'

/** A marked tempo in words, at a share of it (the practice tempo):
 * "51 dotted quarter notes per minute". */
export const beatWords = (beat: Omit<MarkedBeat, 'clicks'>, factor = 1) =>
  `${Math.round(beat.bpm * factor)} ${beatUnitName(beat.quarters)} notes per minute`

export const clampTempo = (factor: number) =>
  Math.min(
    TEMPO_MAX,
    Math.max(TEMPO_MIN, Math.round(factor / TEMPO_STEP) * TEMPO_STEP),
  )

/** The lead-in measure played before playing from `atMs`
 * (DESIGN.md, Lead-in measure): one bar of the meter of the measure at
 * `atMs`, in beats as the metronome clicks them, at the written
 * tempo of that measure. A pickup bar (shorter than the bar after it) counts
 * the bar after it. A score without beats counts four beats at 120 a minute.
 * Times in score milliseconds. */
export function leadIn(
  score: PlaybackScore,
  atMs = 0,
): {
  beats: number
  beatMs: number
  ms: number
} {
  const { beats, measures } = score
  const ends = [...measures.slice(1).map((m) => m.startMs), score.durationMs]
  // beats are interpolated, so a bar's edges get a millisecond's slack
  const count = (i: number) =>
    measures[i]
      ? beats.filter(
          (b) => b.timeMs > measures[i]!.startMs - 1 && b.timeMs < ends[i]! - 1,
        ).length
      : 0
  const i = measures.length ? barAt(measures, atMs).index - 1 : 0
  const inBar = i === 0 ? Math.max(count(0), count(1)) : count(i)
  if (beats.length < 2 || inBar === 0) return { beats: 4, beatMs: 500, ms: 2000 }
  // the bar's first beat and the one after it
  const k = Math.min(
    beats.findIndex((b) => b.timeMs > measures[i]!.startMs - 1),
    beats.length - 2,
  )
  const beatMs = beats[k + 1]!.timeMs - beats[k]!.timeMs
  return { beats: inBar, beatMs, ms: inBar * beatMs }
}

/** What the metronome can click on, slowest first. */
const METRONOME_CHOICES: { value: Metronome; label: string }[] = [
  { value: 'off', label: 'Off' },
  { value: 'measure', label: 'Measure' },
  { value: 'two', label: '2 beats' },
  { value: 'beat', label: 'Beat' },
  { value: 'half', label: '½ beat' },
]

/** The choices as a score names them: a compound metre's beat (6/8) has three
 * parts, so its smallest clicks are thirds. */
export const metronomeChoices = (marked?: MarkedBeat) =>
  METRONOME_CHOICES.map((c) =>
    c.value === 'half' && marked?.clicks.parts === 3
      ? { ...c, label: '⅓ beat' }
      : c,
  )

/** The line under the metronome's choices: its clicks a minute at the
 * practice tempo. */
export function metronomeLine(
  metronome: Metronome,
  tempo: number,
  marked?: MarkedBeat,
): string {
  if (metronome === 'off') return 'Pick how often it clicks'
  if (metronome === 'measure') return 'Clicks on the first beat of each measure'
  if (!marked) return 'Clicks in time with the music'
  const { bpm, parts } = marked.clicks
  const rate = { two: 0.5, beat: 1, half: parts }[metronome]
  return `${Math.round(bpm * tempo * rate)} clicks a minute`
}

/** What the practice screen shows and the learner has set. */
export interface PracticeState {
  positionMs: number
  playing: boolean
  /** playback ran to the last bar and stopped there */
  ended: boolean
  loop: LoopBars | null
  /** 1 = written tempo */
  tempo: number
  /** the Hands tool's choice */
  hands: Hands
  /** the hands the app leaves silent, from `hands` and `wait` */
  muted: Record<Exclude<Part, 'other'>, boolean>
  metronome: Metronome
  /** off: the app plays nothing of the piece (the metronome still clicks) */
  appSound: boolean
  /** the view keeps the playhead in sight; scrolling by hand turns it off,
   * playing or moving the playhead turns it back on */
  follow: boolean
  /** wait mode's switch: playback stops at each note the learner plays
   * until the learner plays its keys */
  wait: boolean
  /** wait mode is on but paused: no MIDI keyboard is connected */
  waitPaused: boolean
  /** where playback waits for the learner now */
  waiting: WaitStop | null
  /** the lead-in still to play before the music starts, in score ms; 0
   * outside it. Kept while paused in a loop round's lead-in */
  leadInMs: number
}

export const initialPracticeState = (): PracticeState => ({
  positionMs: 0,
  playing: false,
  ended: false,
  loop: null,
  tempo: 1,
  hands: 'both',
  muted: { rh: false, lh: false },
  metronome: 'off',
  appSound: true,
  follow: true,
  wait: false,
  waitPaused: false,
  waiting: null,
  leadInMs: 0,
})

// within this much of a bar's start, "previous" goes to the bar before
const PREVIOUS_GRACE_MS = 600
// wait mode stops this long (real time) before a note, so the player has
// not started sounding it yet (shortcut: a fixed guess at the audio
// latency; read it from the player if notes still sound before the stop)
const WAIT_LEAD_MS = 50
// a key the learner plays this long (score time) before its stop counts
const EARLY_MS = 250
// how far past a stop playback goes on when the player would sound the
// learner's own notes again (more than one sequencer tick)
const SKIP_MS = 3

/**
 * Practice on one score: drives the Player and keeps `state` up to date.
 * The state object is changed in place, so a view can pass a reactive one;
 * call tick() every frame to follow the player's clock. With the lead-in on
 * (the falling view), playback that starts at the piece's very start (and,
 * with the lead-in after a pause on, every Play, which then goes on from the
 * start of the measure the playhead is in) plays the lead-in measure first, timed on `now` (real milliseconds) while the player counts it in;
 * the position holds meanwhile. With the loop's lead-in on, in either view,
 * every round of a loop starts with it too, and a pause during it or a restart
 * holds there: `leadInMs` stays while paused, and Play goes on from it. `waitLeadMs` is how long (real time) before
 * a note wait mode stops: longer for a player reached through a bridge, and by
 * as much as the sound comes late (`soundDelayMs`, and what the system says),
 * as the note has left for the output that long before it is heard.
 */
export function practice(
  player: Player,
  score: PlaybackScore,
  state: PracticeState = initialPracticeState(),
  now: () => number = () => performance.now(),
  {
    waitLeadMs = WAIT_LEAD_MS,
    soundDelayMs = () => 0,
  }: { waitLeadMs?: number; soundDelayMs?: () => number } = {},
) {
  const hasHands = score.notes.some((n) => n.part !== 'other')
  const asked = askedTogether(score.notes)
  const bar = () => barAt(score.measures, state.positionMs)
  const lastBar = () => score.measures.length
  // wait mode looks for the next stop from here on
  let waitFrom = state.positionMs
  // keys played just before the next stop
  let early: WaitStop | undefined
  // the learner is dragging the playhead: it moves silently; `resume` says
  // whether playback goes on when it is let go
  let scrub: { resume: boolean } | undefined
  let leadInOn = false
  let leadInAfterPause = false
  let loopLeadIn = false
  // the clock's reading when the lead-in was last counted down
  let leadInAt = 0
  // how late the lead-in is heard, in score time: it counts what is heard,
  // so the music starts this long before it ends
  let leadInLate = 0
  let leadInOver = false

  /** at the start of a loop whose rounds start with the lead-in */
  const atRound = () =>
    loopLeadIn &&
    !!state.loop &&
    state.positionMs === loopRange(score, state.loop).startMs

  const applyLoop = () => {
    const range = state.loop && loopRange(score, state.loop)
    player.setLoop(range && loopLeadIn ? { ...range, once: true } : range)
  }

  /** Nothing is held of a loop round's lead-in away from its start. */
  const dropHeld = () => {
    if (!state.playing && !atRound()) state.leadInMs = 0
  }

  /** Plays the lead-in, or what a pause left of it. */
  function startLeadIn() {
    const lead = leadIn(score, state.positionMs)
    // wait mode stops the music by what is heard: it starts at the end
    leadInLate = waitOn() ? 0 : heardLateMs() * state.tempo
    leadInOver = false
    const goesOn = state.leadInMs > 0 && state.leadInMs < lead.ms
    const left = goesOn ? state.leadInMs : lead.ms + leadInLate
    player.pause()
    player.seek(state.positionMs)
    state.leadInMs = left
    leadInAt = now()
    // shortcut: the clicks keep the tempo they started at; reschedule them
    // in setTempo if learners change the tempo during the lead-in
    player.countIn(
      lead.beats,
      lead.beatMs / state.tempo,
      goesOn ? (lead.ms - left + leadInLate) / state.tempo : 0,
    )
  }

  /** Plays from the position; after the lead-in when `play` allows it and
   * the position is a loop round's start or, with the lead-in on, the very
   * start or, after a pause, the start of the measure it is in. */
  function start(play: boolean) {
    // counted in, the learner comes in on a measure's first beat
    if (play && leadInOn && leadInAfterPause) state.positionMs = bar().startMs
    waitFrom = state.positionMs
    state.playing = true
    state.follow = true
    if (
      play &&
      (atRound() || (leadInOn && (state.positionMs === 0 || leadInAfterPause)))
    )
      startLeadIn()
    else player.play(state.positionMs)
  }

  /** Moves the playhead; playback going on goes on from there, after the
   * lead-in for a restart to the very start or a loop round's; paused, a
   * restart rests at the start of the round's lead-in. */
  function moveTo(timeMs: number, restart = false) {
    state.positionMs = Math.max(0, Math.min(timeMs, score.durationMs))
    state.ended = false
    if (scrub) return
    state.follow = true
    waitFrom = state.positionMs
    early = undefined
    const held = state.playing && (!!state.waiting || state.leadInMs > 0)
    state.waiting = null
    state.leadInMs = 0
    if (
      restart &&
      state.playing &&
      (atRound() || (leadInOn && state.positionMs === 0))
    )
      return startLeadIn()
    player.seek(state.positionMs)
    if (held) player.play(state.positionMs)
    else if (restart && !state.playing && atRound())
      state.leadInMs = leadIn(score, state.positionMs).ms
  }

  const upcoming = () => {
    const stop = nextStop(asked, waitFrom, state.muted, hasHands)
    const range = state.loop && loopRange(score, state.loop)
    return range && stop && stop.timeMs >= range.endMs ? undefined : stop
  }

  /** Goes on from the stop the learner has played. */
  function goOn(stop: WaitStop) {
    state.waiting = null
    early = undefined
    waitFrom = stop.timeMs + CHORD_MS
    // with no hand muted the player would strike the learner's keys again
    const skip = state.muted.rh || state.muted.lh || !hasHands ? 0 : SKIP_MS
    state.positionMs = stop.timeMs + skip
    player.play(state.positionMs)
  }

  const waitOn = () => state.wait && !state.waitPaused

  /** How long after the player starts a sound it is heard, in real time. */
  const heardLateMs = () => soundDelayMs() + (player.reportedDelay?.() ?? 0)

  function applyHands() {
    state.muted = handsMuted(state.hands, state.wait)
    player.setMuted('rh', state.muted.rh)
    player.setMuted('lh', state.muted.lh)
    // without hands the learner plays every note, so the app leaves them all
    player.setMuted('other', !hasHands && state.wait)
  }

  /** After wait mode's switch or pause changed: a stop no longer waited
   * at lets playback go on. */
  function waitChanged() {
    waitFrom = state.positionMs
    if (!waitOn() && state.waiting) goOn(state.waiting)
  }

  const session = {
    state,
    score,
    bar,

    /** Applies the state's settings to the player (after it loads). */
    apply() {
      player.setTempo(state.tempo)
      player.setMetronome(state.metronome)
      player.setAppSound(state.appSound)
      applyHands()
      applyLoop()
      player.seek(state.positionMs)
    },

    play() {
      if (state.ended) {
        state.ended = false
        state.positionMs = state.loop ? loopRange(score, state.loop).startMs : 0
      }
      start(true)
    },
    pause() {
      player.pause()
      state.playing = false
      state.waiting = null
      // in a loop round's lead-in it holds there
      if (state.leadInMs > 0 && atRound()) return
      state.leadInMs = 0
      state.positionMs = player.position()
    },
    toggle() {
      if (state.playing) session.pause()
      else session.play()
    },

    /** Back to the loop's start, or to the start of the piece. */
    restart() {
      moveTo(state.loop ? loopRange(score, state.loop).startMs : 0, true)
    },
    seek: moveTo,
    seekBar(index: number) {
      moveTo(barSpan(score, Math.min(Math.max(index, 1), lastBar())).startMs)
    },
    next() {
      if (bar().index < lastBar()) session.seekBar(bar().index + 1)
    },
    /** To the start of this bar, or of the one before when already there. */
    previous() {
      const current = bar()
      session.seekBar(
        state.positionMs - current.startMs < PREVIOUS_GRACE_MS
          ? current.index - 1
          : current.index,
      )
    },

    /** The learner grabbed the playhead (on the music or the timeline):
     * playback pauses, so moving it over many notes sounds none of them;
     * seek() and seekBar() only move it until scrubEnd(). */
    scrubStart() {
      if (scrub) return
      const resume = state.playing
      if (resume) session.pause()
      state.leadInMs = 0
      scrub = { resume }
    },
    /** The learner let the playhead go: playback goes on from there if it
     * was playing when it was grabbed. */
    scrubEnd() {
      if (!scrub) return
      const { resume } = scrub
      scrub = undefined
      moveTo(state.positionMs)
      if (resume) start(false)
    },

    /** Loops bars `from`–`to` (in either order); null stops looping. A
     * playhead outside the new loop moves to its start. */
    setLoop(loop: LoopBars | null) {
      const bars = loop && {
        from: Math.max(1, Math.min(loop.from, loop.to)),
        to: Math.min(lastBar(), Math.max(loop.from, loop.to)),
      }
      state.loop = bars
      const range = bars && loopRange(score, bars)
      applyLoop()
      if (
        range &&
        (state.positionMs < range.startMs || state.positionMs >= range.endMs)
      )
        moveTo(range.startMs, loopLeadIn && state.playing)
      dropHeld()
    },
    setTempo(factor: number) {
      state.tempo = clampTempo(factor)
      player.setTempo(state.tempo)
    },
    /** The hands the learner hears (wait mode off) or plays (on). */
    setHands(hands: Hands) {
      state.hands = hands
      applyHands()
    },
    /** The lead-in measure before playback from the very start (on in the
     * falling view), and with `afterPause` before every Play; switched off
     * during it, the piece plays on at once. */
    setLeadIn(on: boolean, afterPause = false) {
      leadInOn = on
      leadInAfterPause = afterPause
      if (!on && state.leadInMs > 0 && !atRound()) {
        state.leadInMs = 0
        player.play(state.positionMs)
      }
    },
    /** The lead-in measure before every round of a loop, in either view. */
    setLoopLeadIn(on: boolean) {
      loopLeadIn = on
      applyLoop()
      dropHeld()
    },
    setMetronome(clicks: Metronome) {
      state.metronome = clicks
      player.setMetronome(clicks)
    },
    /** Off: the app plays nothing of the piece; the metronome stays. */
    setAppSound(on: boolean) {
      state.appSound = on
      player.setAppSound(on)
    },
    /** Wait mode's switch, which also decides which hands the app plays;
     * switched off while waiting, playback goes on. */
    setWait(on: boolean) {
      state.wait = on
      applyHands()
      waitChanged()
    },
    /** Wait mode pauses while no MIDI keyboard is connected (its switch
     * stays on); while paused, playback goes on without stopping. */
    setWaitPaused(paused: boolean) {
      state.waitPaused = paused
      waitChanged()
    },
    /** A key the learner played (a MIDI note on). In wait mode: "right" for
     * a key of the stop playback waits at (or is about to), "wrong" for any
     * other key while it waits; otherwise nothing is judged. */
    keyDown(pitch: number): 'right' | 'wrong' | undefined {
      if (!waitOn() || !state.playing || state.leadInMs > EARLY_MS)
        return undefined
      let stop = state.waiting
      if (!stop) {
        const next = upcoming()
        if (!next || next.timeMs - state.positionMs > EARLY_MS) return undefined
        if (early?.timeMs !== next.timeMs) early = next
        stop = early
      }
      if (!stop.pitches.includes(pitch))
        return state.waiting ? 'wrong' : undefined
      if (!stop.played.includes(pitch)) stop.played.push(pitch)
      if (state.waiting && stop.played.length === stop.pitches.length)
        goOn(stop)
      return 'right'
    },
    /** A key the learner let go (a MIDI note off). A chord counts only when
     * all its keys are down together: a key let go before the rest are down
     * no longer counts. A rolled chord's keys may go up again, as it can be
     * too wide to hold. */
    keyUp(pitch: number) {
      for (const stop of [state.waiting, early])
        if (stop && !stop.rolled && stop.played.length < stop.pitches.length)
          stop.played = stop.played.filter((p) => p !== pitch)
    },
    /** The learner scrolled the music by hand. */
    stopFollowing() {
      state.follow = false
    },
    /** Back to keeping the playhead in sight (the Follow playhead chip). */
    startFollowing() {
      state.follow = true
    },

    /** Reads the player's clock; notices when playback reached the end. */
    tick() {
      if (!state.playing || state.waiting) return
      if (state.leadInMs > 0) {
        const at = now()
        state.leadInMs = Math.max(
          0,
          state.leadInMs - (at - leadInAt) * state.tempo,
        )
        leadInAt = at
        if (!leadInOver && state.leadInMs <= leadInLate) {
          leadInOver = true
          player.play(state.positionMs)
        }
        return
      }
      if (player.playing()) {
        const at = player.position()
        // a loop went back to its start
        if (at < waitFrom - CHORD_MS && state.loop)
          waitFrom = loopRange(score, state.loop).startMs
        state.positionMs = at
        const stop = waitOn() ? upcoming() : undefined
        const lead = waitLeadMs + heardLateMs()
        if (stop && at + lead * state.tempo >= stop.timeMs) {
          const played = early?.timeMs === stop.timeMs ? early.played : []
          stop.played = played
          if (played.length === stop.pitches.length) {
            // played in time: no need to stop
            early = undefined
            waitFrom = stop.timeMs + CHORD_MS
          } else {
            player.pause()
            player.seek(stop.timeMs)
            state.positionMs = stop.timeMs
            state.waiting = stop
          }
        }
        return
      }
      // the player stopped by itself: at the end of a loop's round, which it
      // had started in or before (its clock may read a little past the end),
      // or the piece ran out
      const range = state.loop && loopRange(score, state.loop)
      if (range && Math.min(state.positionMs, waitFrom) < range.endMs) {
        state.positionMs = waitFrom = range.startMs
        early = undefined
        if (loopLeadIn) startLeadIn()
        else player.play(range.startMs)
        return
      }
      state.playing = false
      state.ended = true
      state.positionMs = score.durationMs
    },
  }
  return session
}

export type Practice = ReturnType<typeof practice>
