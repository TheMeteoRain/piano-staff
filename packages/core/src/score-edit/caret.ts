// Where the editor writes next: a measure, a staff and one of its two
// voices, and a tick in the measure where an event starts (or the
// measure's end). The note or rest just written stays selected, so a length
// key, an accidental or an arrow acts on it.

import { capacity, timesOf, voiceTicks } from './fill'
import {
  partStaves,
  type EditMeasure,
  type EditScore,
  type Event,
  type Voice,
} from './model'

/** The event the input acts on: the one just written, by where it starts,
 * and the chord member just added. */
export interface Selected {
  measure: number
  tick: number
  note?: number
}

export interface Caret {
  /** index into score.parts */
  part: number
  /** 0-based index into the part's measures */
  measure: number
  /** the part's staff, 1-based */
  staff: number
  /** the first or second voice on that staff */
  voice: 1 | 2
  tick: number
  selected?: Selected
}

export const startCaret = (): Caret => ({
  part: 0,
  measure: 0,
  staff: 1,
  voice: 1,
  tick: 0,
})

/** The index in measure.voices of the staff's first or second voice, or -1. */
export function voiceIndex(
  measure: EditMeasure,
  staff: number,
  voice: 1 | 2,
): number {
  const on = measure.voices.flatMap((v, i) => (v.staff === staff ? [i] : []))
  return on[voice - 1] ?? -1
}

/** The caret's voice in a measure, if it has one. */
export function voiceAt(
  score: EditScore,
  caret: Pick<Caret, 'part' | 'staff' | 'voice'>,
  measure: number,
): Voice | undefined {
  const m = score.parts[caret.part]?.measures[measure]
  if (!m) return undefined
  return m.voices[voiceIndex(m, caret.staff, caret.voice)]
}

/** Each event with the tick it starts on. */
export function withStarts(events: Event[]) {
  let tick = 0
  return events.map((event, index) => {
    const start = tick
    tick += event.ticks
    return { event, start, index }
  })
}

/** The event starting at a tick in the caret's voice of a measure. */
export function eventAt(
  score: EditScore,
  caret: Pick<Caret, 'part' | 'staff' | 'voice'>,
  measure: number,
  tick: number,
) {
  const voice = voiceAt(score, caret, measure)
  return voice
    ? withStarts(voice.events).find((e) => e.start === tick && e.event.ticks)
    : undefined
}

/** How long a measure of a part is meant to be. */
export function measureTicks(score: EditScore, part: number, measure: number) {
  const p = score.parts[part]!
  return capacity(p.measures[measure]!, timesOf(p)[measure]!)
}

// the ticks the caret can stop at in a measure: where an event starts, and
// the start of a measure with no voice of its own
function stops(score: EditScore, caret: Caret, measure: number): number[] {
  const voice = voiceAt(score, caret, measure)
  if (!voice) return [0]
  const starts = withStarts(voice.events)
    .filter((e) => e.event.ticks > 0)
    .map((e) => e.start)
  return starts.length ? [...new Set(starts)] : [0]
}

/** The caret moved to the next or previous event (crossing into the next or
 * previous measure), or to the start of the next or previous measure. It
 * stays put at either end of the piece. Moving drops the selection. */
export function moveCaret(
  score: EditScore,
  caret: Caret,
  step: 1 | -1,
  by: 'event' | 'measure',
): Caret {
  const count = score.parts[caret.part]!.measures.length
  const { selected: _, ...at } = caret
  if (by === 'measure') {
    const measure = Math.max(0, Math.min(count - 1, caret.measure + step))
    return { ...at, measure, tick: 0 }
  }
  const here = stops(score, caret, caret.measure)
  if (step > 0) {
    const next = here.find((t) => t > caret.tick)
    if (next !== undefined) return { ...at, tick: next }
    return caret.measure + 1 < count
      ? { ...at, measure: caret.measure + 1, tick: 0 }
      : at
  }
  const previous = here.filter((t) => t < caret.tick).at(-1)
  if (previous !== undefined) return { ...at, tick: previous }
  if (caret.measure === 0) return at
  const before = stops(score, caret, caret.measure - 1)
  return { ...at, measure: caret.measure - 1, tick: before.at(-1)! }
}

/** The caret kept inside the score after an edit: an existing measure, and
 * the start of the event that holds its tick (or the measure's start). */
export function clampCaret(score: EditScore, caret: Caret): Caret {
  const part = score.parts[caret.part] ?? score.parts[0]!
  const measure = Math.max(
    0,
    Math.min(part.measures.length - 1, caret.measure),
  )
  const next = { ...caret, part: score.parts.indexOf(part), measure }
  const tick = stops(score, next, measure)
    .filter((t) => t <= caret.tick)
    .at(-1)
  return { ...next, tick: tick ?? 0 }
}

/** The caret at the start of a measure, on a staff. */
export const caretAt = (
  caret: Caret,
  measure: number,
  staff: number,
  tick = 0,
): Caret => {
  const { selected: _, ...at } = caret
  return { ...at, measure, staff, tick }
}

/** How much of a measure the caret's voice has written: up to the end of
 * its last note (rests that fill it don't count), in the meter's beats,
 * and how many beats the measure holds; a measure with more than it holds
 * shows all of it ("4 of 3 beats"). */
export function written(
  score: EditScore,
  caret: Pick<Caret, 'part' | 'staff' | 'voice' | 'measure'>,
  beat: number,
): { beats: number; of: number } {
  const of = measureTicks(score, caret.part, caret.measure)
  const events = voiceAt(score, caret, caret.measure)?.events ?? []
  const total = voiceTicks(events)
  const end =
    total > of
      ? total
      : withStarts(events)
          .filter((e) => e.event.notes.some((n) => n.pitch))
          .reduce((t, e) => Math.max(t, e.start + e.event.ticks), 0)
  return { beats: end / beat, of: of / beat }
}

/** A part's staff as the engraving numbers it: through every part. */
export const scoreStaff = (score: EditScore, part: number, staff: number) =>
  score.parts.slice(0, part).reduce((n, p) => n + partStaves(p), 0) + staff

/** The part and its staff of a staff the engraving numbers. */
export function partStaff(score: EditScore, n: number) {
  let left = n
  for (const [part, p] of score.parts.entries()) {
    const staves = partStaves(p)
    if (left <= staves) return { part, staff: left }
    left -= staves
  }
  return { part: 0, staff: 1 }
}
