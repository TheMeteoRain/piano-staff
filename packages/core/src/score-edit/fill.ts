// Measures and their beats: the time in force, how full a measure is, rests
// that fill a gap by the meter's beats, notes split at a barline and tied
// on, and the empty measures at the end of a piece.

import {
  TICKS,
  TYPE_QUARTERS,
  lengthTicks,
  type EditMeasure,
  type EditPart,
  type EditScore,
  type Event,
  type Length,
  type NoteType,
  type Time,
} from './model'

/** A length with its ticks. */
export interface Span {
  ticks: number
  length: Length
}

const COMMON: Time = { beats: '4', beatType: '4', attrs: {} }

/** The time signature in force in each measure of a part. */
export function timesOf(part: EditPart): Time[] {
  let time = COMMON
  return part.measures.map((m) => {
    for (const item of m.items)
      if (item.kind === 'attributes' && item.tick === 0 && item.times[0])
        time = item.times[0]
    return time
  })
}

/** How long a bar of a time signature is, in ticks ("3+2" adds up). */
export const barTicks = (time: Time) =>
  time.beats.split('+').reduce((s, b) => s + Number(b), 0) *
  ((4 / Number(time.beatType)) * TICKS)

/** The beat a time signature counts: its lower note, or a dotted one in a
 * compound metre (6/8, 9/8, 12/8). */
export function beatTicks(time: Time): number {
  const beats = Number(time.beats)
  const unit = (4 / Number(time.beatType)) * TICKS
  return beats > 3 && beats % 3 === 0 ? unit * 3 : unit
}

/** How long a voice runs. */
export const voiceTicks = (events: Event[]) =>
  events.reduce((s, e) => s + e.ticks, 0)

const isPickup = (m: EditMeasure) => m.attrs.implicit === 'yes'

/** How long a measure should be: a bar of its time, or what a pickup
 * holds. */
export function capacity(measure: EditMeasure, time: Time): number {
  if (!isPickup(measure)) return barTicks(time)
  return Math.max(0, ...measure.voices.map((v) => voiceTicks(v.events)))
}

// lengths a note or rest can be written as, longest first: plain and dotted
const WRITTEN: Span[] = (Object.keys(TYPE_QUARTERS) as NoteType[])
  .filter((t) => TYPE_QUARTERS[t] <= 4 && TYPE_QUARTERS[t] >= 1 / 16)
  .flatMap((type) => [1, 0].map((dots) => ({ type, dots })))
  // a dotted 64th is not a whole number of ticks
  .filter(({ type, dots }) =>
    Number.isInteger(TYPE_QUARTERS[type] * TICKS * (2 - 0.5 ** dots)),
  )
  .map((length) => ({ ticks: lengthTicks(length)!, length }))
  .sort((a, b) => b.ticks - a.ticks)
const TRIPLETS: Span[] = WRITTEN.filter((s) => s.length.dots === 0).map(
  ({ length }) => {
    const triplet = { ...length, tuplet: { actual: 3, normal: 2 } }
    return { ticks: lengthTicks(triplet)!, length: triplet }
  },
)

/** Lengths that add up to some ticks, longest first; a remainder no written
 * length makes (a stray tick) comes last with no type. */
export function spansOf(ticks: number): Span[] {
  const out: Span[] = []
  let left = ticks
  while (left > 0) {
    // ticks no plain length adds up to are triplets
    const next =
      left % WRITTEN.at(-1)!.ticks === 0
        ? WRITTEN.find((s) => s.ticks <= left)
        : TRIPLETS.find((s) => s.ticks <= left && left % s.ticks === 0)
    if (!next) {
      out.push({ ticks: left, length: { dots: 0 } })
      break
    }
    out.push(next)
    left -= next.ticks
  }
  return out
}

/** Rests for the stretch [from, to) of a bar, grouped by the meter's beats:
 * a whole empty bar is one bar rest; otherwise the rest of a started beat,
 * then the longest run of whole beats a single rest can show that starts
 * on a multiple of itself (a half on beats 1 and 3 of 4/4), then what is
 * left of the last beat. */
export function restSpans(time: Time, from: number, to: number): Span[] {
  const bar = barTicks(time)
  if (from === 0 && to === bar) return [{ ticks: bar, length: { dots: 0 } }]
  const beat = beatTicks(time)
  const compound = beat !== (4 / Number(time.beatType)) * TICKS
  const out: Span[] = []
  let at = from
  while (at < to) {
    const off = at % beat
    if (off) {
      const end = Math.min(to, at - off + beat)
      out.push(...spansOf(end - at))
      at = end
      continue
    }
    const whole = Math.floor((to - at) / beat)
    if (whole === 0) {
      out.push(...spansOf(to - at))
      break
    }
    // simple metres show a run of beats only as a plain rest; compound
    // metres count dotted beats, so dotted rests are their runs
    const fits = (k: number) =>
      at % (k * beat) === 0 &&
      WRITTEN.some(
        (s) => s.ticks === k * beat && (compound || s.length.dots === 0),
      )
    let k = whole
    while (k > 1 && !fits(k)) k--
    out.push(...spansOf(k * beat))
    at += k * beat
  }
  return out
}

/** Rest events for [from, to) of a bar; a whole bar's rest is a bar rest. */
export function restEvents(
  time: Time,
  from: number,
  to: number,
  id: () => string,
): Event[] {
  const whole = from === 0 && to === barTicks(time)
  return restSpans(time, from, to).map((s) => ({
    ticks: s.ticks,
    length: s.length,
    notes: [
      {
        id: id(),
        rest: whole ? { measure: true } : {},
        notations: [],
        attrs: {},
        extra: [],
      },
    ],
    beams: [],
    lyrics: [],
  }))
}

/** A note or chord written as tied notes of some lengths: each piece keeps
 * the pitches, ties on to the next, and gets new ids (the first keeps the
 * event's own). Lyrics and the stem stay on the first piece. */
export function tiedEvents(
  event: Event,
  spans: Span[],
  id: () => string,
): Event[] {
  return spans.map((span, i) => ({
    ...event,
    ticks: span.ticks,
    length: span.length,
    beams: [],
    lyrics: i === 0 ? event.lyrics : [],
    ...(i > 0 && { stem: undefined }),
    notes: event.notes.map((note) => {
      const first = i === 0
      const last = i === spans.length - 1
      const others = note.notations.filter((n) => n.name !== 'tied')
      const tied = (type: string) => ({
        name: 'tied',
        attrs: { type },
        children: [],
      })
      const own = (type: string) =>
        note.notations.filter((n) => n.name === 'tied' && n.attrs.type === type)
      return {
        ...note,
        id: first ? note.id : id(),
        tieStop: first ? note.tieStop : true,
        tieStart: last ? note.tieStart : true,
        notations: [
          ...(first ? own('stop') : [tied('stop')]),
          ...(last ? own('start') : [tied('start')]),
          ...others,
        ],
      }
    }),
  }))
}

/** A note that starts at `start` in a bar of `bar` ticks and runs past its
 * barline: the part that fits and the part carried into the next bar, as
 * tied pieces (rests are not tied). */
export function splitAtBarline(
  event: Event,
  start: number,
  bar: number,
  id: () => string,
): { here: Event[]; carry: Event[] } {
  const room = Math.max(0, bar - start)
  if (event.ticks <= room) return { here: [event], carry: [] }
  const spans = [...spansOf(room), ...spansOf(event.ticks - room)]
  const rest = event.notes.every((n) => !n.pitch)
  const pieces = rest
    ? spans.map((s, i) => ({
        ...event,
        ticks: s.ticks,
        length: s.length,
        notes: event.notes.map((n) => ({ ...n, id: i ? id() : n.id })),
      }))
    : tiedEvents(event, spans, id)
  const cut = spansOf(room).length
  return { here: pieces.slice(0, cut), carry: pieces.slice(cut) }
}

const silent = (m: EditMeasure) =>
  m.voices.every((v) => v.events.every((e) => e.notes.every((n) => !n.pitch)))

/** The score without the measures at its end that hold only rests (a new
 * piece starts with many); empty measures with music after them stay. The
 * last bar's closing barline moves to the new last bar. */
export function trimTrailingRests(score: EditScore): EditScore {
  const count = Math.max(...score.parts.map((p) => p.measures.length))
  let keep = count
  while (
    keep > 1 &&
    score.parts.every(
      (p) => !p.measures[keep - 1] || silent(p.measures[keep - 1]!),
    )
  )
    keep--
  if (keep === count) return score
  return {
    ...score,
    parts: score.parts.map((p) => {
      const measures = p.measures.slice(0, keep)
      const closing = p.measures
        .at(-1)
        ?.barlines.filter((b) => b.attrs.location !== 'left')
      const last = measures.at(-1)
      if (
        last &&
        closing?.length &&
        !last.barlines.some((b) => b.attrs.location !== 'left')
      )
        measures[measures.length - 1] = {
          ...last,
          barlines: [...last.barlines, ...closing],
        }
      return { ...p, measures }
    }),
  }
}
