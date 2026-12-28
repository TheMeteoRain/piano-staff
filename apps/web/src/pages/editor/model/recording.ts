import { computed, onBeforeUnmount, reactive, ref, shallowRef, type Ref } from 'vue'
import { leadIn, markedBeat, type PlaybackScore } from '@piano-staff/core'
import {
  MIDDLE_C,
  addedNotes,
  measureTicks,
  writeMusicXml,
  writePlayed,
  type Caret,
  type EditResult,
  type EditScore,
  type PlayedNote,
  type SnapTo,
} from '@piano-staff/core/score-edit'
import { useAdapters } from '@/shared/adapters'
import { whenHidden } from '@/shared/lib/app-hidden'

export type RecordingPhase = 'idle' | 'counting' | 'recording' | 'review'

const bytes = (xml: string) => new TextEncoder().encode(xml).buffer as ArrayBuffer

/**
 * Score milliseconds as ticks from the caret: each measure the player is in
 * (playing order, by its id) is timed by its share of its length. Before
 * the caret's measure starts (the count-in) the caret's measure's pace runs
 * backwards, so a key played early is a little before 0.
 * shortcut: a repeat played again counts on from the end of the repeat
 * (measures are looked up by id, first occurrence); read the playing-order
 * index if learners record over repeats.
 */
export function ticksFrom(
  score: EditScore,
  caret: Caret,
  playback: PlaybackScore,
  fromMs: number,
  ms: number,
): number {
  const measures = score.parts[caret.part]!.measures
  const { measures: played } = playback
  const end = (i: number) => played[i + 1]?.startMs ?? playback.durationMs
  const index = (i: number) => measures.findIndex((m) => m.id === played[i]!.id)
  const start = played.findIndex((m) => m.id === measures[caret.measure]?.id)
  if (start < 0) return 0
  if (ms < fromMs) {
    const pace = measureTicks(score, caret.part, caret.measure) / (end(start) - played[start]!.startMs || 1)
    return (ms - fromMs) * pace
  }
  let ticks = -caret.tick
  for (let i = start; i < played.length; i++) {
    const w = index(i)
    const cap = w < 0 ? 0 : measureTicks(score, caret.part, w)
    if (ms < end(i) || i === played.length - 1) {
      const share = (ms - played[i]!.startMs) / (end(i) - played[i]!.startMs || 1)
      return ticks + Math.min(1, share) * cap
    }
    ticks += cap
  }
  return ticks
}

/**
 * Play it in (DESIGN.md, Score editor › Play it in): a one-measure count-in
 * on the metronome at the piece's tempo (or a slower one), then what is
 * played on the MIDI keyboard or the on-screen piano is recorded from the
 * caret, timed on the player's clock: the player plays the piece from the
 * caret with its notes silent and the metronome on, and each key's press
 * and release is read from `player.position()`. What is played shows as a
 * draft (the score as Keep would make it, never in the history); after
 * Stop it is snapped to the grid chosen (Eighth, 16th, Triplets) and
 * nothing reaches the piece until Keep, which applies it as one edit.
 * The count-in itself is timed on the page's clock, as Practice's lead-in
 * is, since the player isn't playing yet.
 */
export function useRecording(session: {
  score: Ref<EditScore | undefined>
  caret: Ref<Caret>
  showDraft: (draft: EditScore | undefined) => void
  apply: (result: EditResult) => void
  stopListening: () => void
}) {
  const { player, notation } = useAdapters()
  const phase = ref<RecordingPhase>('idle')
  /** the share of the piece's tempo to record at */
  const tempo = ref(1)
  /** keys below it go to the lower staff */
  const split = ref(MIDDLE_C)
  const snap = ref<SnapTo>('eighth')
  /** the piece's written tempo at the caret, once loaded */
  const bpm = ref<number>()
  /** keys held now */
  const held = reactive(new Set<number>())
  /** where the moving line is: a measure's id and how far through it */
  const at = shallowRef<{ bar: string; share: number; measure: number }>()
  const notes = shallowRef<PlayedNote[]>([])

  // what recording started from: the score, the caret and the timing
  const base = shallowRef<{ score: EditScore; caret: Caret }>()
  let playback: PlaybackScore | undefined
  let fromMs = 0
  let countFrom = 0
  let countMs = 0
  let frame = 0
  /** keys down, with when they went down */
  const down = new Map<number, number>()

  const now = () => {
    if (!base.value || !playback) return 0
    const ms =
      phase.value === 'counting'
        ? fromMs - (countMs - (performance.now() - countFrom)) * tempo.value
        : player.position()
    return ticksFrom(base.value.score, base.value.caret, playback, fromMs, ms)
  }

  /** what Keep would write: the keys still held end now */
  const result = computed(() => {
    if (!base.value || !notes.value.length) return undefined
    return writePlayed(base.value.score, base.value.caret, notes.value, { snap: snap.value, split: split.value })
  })
  const draftIds = computed(() =>
    base.value && result.value ? addedNotes(base.value.score, result.value.score) : [],
  )

  function redraft() {
    session.showDraft(result.value?.score ?? base.value?.score)
  }

  /** The written tempo at the caret, for the popover. */
  async function prepare() {
    const s = session.score.value
    if (!s) return
    try {
      playback = (await notation.load(bytes(writeMusicXml(s)))).playback
      bpm.value = markedBeat(playback, startMs(s, session.caret.value, playback))?.bpm
    } catch (error) {
      console.warn('Could not time the score', error)
    }
  }

  function startMs(s: EditScore, c: Caret, p: PlaybackScore) {
    const id = s.parts[c.part]!.measures[c.measure]?.id
    const i = p.measures.findIndex((m) => m.id === id)
    const bar = p.measures[i]
    if (!bar) return 0
    const end = p.measures[i + 1]?.startMs ?? p.durationMs
    return bar.startMs + ((end - bar.startMs) * c.tick) / (measureTicks(s, c.part, c.measure) || 1)
  }

  async function start() {
    const s = base.value?.score ?? session.score.value
    if (!s || phase.value === 'counting' || phase.value === 'recording') return
    session.stopListening()
    const caret = base.value?.caret ?? session.caret.value
    base.value = { score: s, caret }
    notes.value = []
    down.clear()
    held.clear()
    redraft()
    phase.value = 'counting'
    try {
      playback = (await notation.load(bytes(writeMusicXml(s)))).playback
      await player.load(playback)
    } catch (error) {
      console.warn('Could not start recording', error)
      phase.value = 'idle'
      base.value = undefined
      return
    }
    if (phase.value !== 'counting') return
    player.setLoop(null)
    player.setTempo(tempo.value)
    player.setMetronome('beat')
    player.setAppSound(false)
    fromMs = startMs(s, caret, playback)
    player.seek(fromMs)
    const lead = leadIn(playback, fromMs)
    countMs = lead.ms / tempo.value
    countFrom = performance.now()
    player.countIn(lead.beats, lead.beatMs / tempo.value)
    frame = requestAnimationFrame(follow)
  }

  function follow() {
    if (phase.value === 'counting' && performance.now() - countFrom >= countMs) {
      player.play(fromMs)
      phase.value = 'recording'
    }
    if (phase.value !== 'counting' && phase.value !== 'recording') return
    // the piece ran out: recording stops there
    if (phase.value === 'recording' && !player.playing()) return stop()
    move()
    frame = requestAnimationFrame(follow)
  }

  /** The moving line, at the player's position. */
  function move() {
    if (!base.value) return
    const { score: s, caret } = base.value
    const measures = s.parts[caret.part]!.measures
    let left = Math.max(0, now()) + caret.tick
    for (let m = caret.measure; m < measures.length; m++) {
      const cap = measureTicks(s, caret.part, m)
      if (left < cap || m === measures.length - 1) {
        at.value = { bar: measures[m]!.id, share: Math.min(1, left / (cap || 1)), measure: m }
        return
      }
      left -= cap
    }
  }

  function keyDown(midi: number) {
    if (phase.value !== 'counting' && phase.value !== 'recording') return false
    // the on-screen piano has no release: its key ends when the next one
    // goes down (shortcut: legato only; give PianoKeyboard press and release
    // if learners need detached notes from it)
    if (down.has(midi)) keyUp(midi)
    down.set(midi, now())
    held.add(midi)
    return true
  }
  function keyUp(midi: number) {
    const on = down.get(midi)
    if (on === undefined) return
    down.delete(midi)
    held.delete(midi)
    notes.value = [...notes.value, { midi, on, off: now() }]
    redraft()
  }
  /** an on-screen key: down, ending the one before it */
  function tap(midi: number) {
    if (phase.value !== 'counting' && phase.value !== 'recording') return false
    for (const k of down.keys()) keyUp(k)
    return keyDown(midi)
  }

  function halt() {
    cancelAnimationFrame(frame)
    player.stop()
    player.setAppSound(true)
    player.setMetronome('off')
    player.setTempo(1)
  }

  /** Stop: the keys still held end now, and the draft waits for review. */
  function stop() {
    if (phase.value === 'counting') return cancel()
    if (phase.value !== 'recording') return
    for (const k of down.keys()) keyUp(k)
    halt()
    at.value = undefined
    if (!notes.value.length) return cancel()
    phase.value = 'review'
    redraft()
  }

  /** Esc while recording, or the draft dropped in review: the score as it
   * was. */
  function cancel() {
    if (phase.value === 'counting' || phase.value === 'recording') halt()
    const was = base.value
    phase.value = 'idle'
    at.value = undefined
    notes.value = []
    down.clear()
    held.clear()
    base.value = undefined
    if (was) session.showDraft(was.score)
  }

  /** Try again: the draft cleared, recording starts again from the same
   * place. */
  function again() {
    if (!base.value) return
    phase.value = 'idle'
    notes.value = []
    void start()
  }

  /** Keep: the draft lands in the piece as one edit. */
  function keep() {
    const r = result.value
    const was = base.value
    if (phase.value !== 'review' || !r || !was) return
    phase.value = 'idle'
    base.value = undefined
    notes.value = []
    session.showDraft(was.score)
    session.apply({ score: r.score, caret: was.caret })
  }

  function setSnap(next: SnapTo) {
    snap.value = next
    if (phase.value === 'review') redraft()
  }

  whenHidden(stop)
  onBeforeUnmount(() => {
    if (phase.value === 'counting' || phase.value === 'recording') halt()
  })

  return {
    phase,
    tempo,
    split,
    snap,
    bpm,
    held,
    at,
    /** the notes played in, drawn as the draft */
    draftIds,
    /** the measures the draft covers (first and last index) */
    span: computed(() =>
      base.value && result.value
        ? { from: base.value.caret.measure, to: Math.max(base.value.caret.measure, result.value.caret.tick === 0 ? result.value.caret.measure - 1 : result.value.caret.measure) }
        : undefined,
    ),
    count: computed(() => notes.value.length),
    prepare,
    start,
    stop,
    cancel,
    again,
    keep,
    setSnap,
    keyDown,
    keyUp,
    tap,
  }
}
