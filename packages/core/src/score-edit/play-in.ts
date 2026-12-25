// Play it in (DESIGN.md, Score editor › Play it in): what was played on a
// keyboard against the metronome, written into the score. Times are ticks
// from where recording started (the caret), so the clock that measured them
// (the player's) is the caller's.

import type { Caret } from './caret'
import { spansOf, tiedEvents } from './fill'
import { TICKS, partStaves, type EditScore, type Event, type Note } from './model'
import { idMaker, keyIn, writeEvent, type EditResult } from './ops'
import { spellMidi } from './pitch'

/** A key held from `on` to `off`, in ticks from where recording started. */
export interface PlayedNote {
  midi: number
  on: number
  off: number
}

/** The grid played notes snap to: Eighth | 16th | Triplets (eighth-note
 * triplets). */
export type SnapTo = 'eighth' | '16th' | 'triplets'
export const SNAP_TICKS: Record<SnapTo, number> = {
  eighth: TICKS / 2,
  '16th': TICKS / 4,
  triplets: TICKS / 3,
}

/** Keys below the split point go to the lower staff. */
export const MIDDLE_C = 60

/** The notes with their starts and ends on the grid: each at least one
 * step long; a note let go before recording started is dropped, one started
 * before it (in the count-in) starts with it. */
export function quantise(notes: PlayedNote[], snap: SnapTo): PlayedNote[] {
  const g = SNAP_TICKS[snap]
  return notes.flatMap((n) => {
    if (n.off <= 0) return []
    const on = Math.max(0, Math.round(n.on / g) * g)
    return [{ midi: n.midi, on, off: Math.max(on + g, Math.round(n.off / g) * g) }]
  })
}

/** The notes for the upper staff (the split point and above) and the
 * lower. */
export function splitHands(notes: PlayedNote[], split = MIDDLE_C) {
  return {
    upper: notes.filter((n) => n.midi >= split),
    lower: notes.filter((n) => n.midi < split),
  }
}

/** One staff's notes as one voice from 0 to `end`: chords (notes starting
 * together; one lasts until the next starts, or until its longest note
 * ends) and the rests between them (no keys). */
export function playedEvents(notes: PlayedNote[], end: number) {
  const out: { start: number; ticks: number; midi: number[] }[] = []
  const onsets = [...new Set(notes.map((n) => n.on))].sort((a, b) => a - b)
  let at = 0
  onsets.forEach((on, i) => {
    if (on > at) out.push({ start: at, ticks: on - at, midi: [] })
    const chord = notes.filter((n) => n.on === on)
    const stop = Math.min(onsets[i + 1] ?? end, Math.max(...chord.map((n) => n.off)))
    const midi = [...new Set(chord.map((n) => n.midi))].sort((a, b) => a - b)
    out.push({ start: on, ticks: stop - on, midi })
    at = stop
  })
  if (end > at) out.push({ start: at, ticks: end - at, midi: [] })
  return out
}

const pitchedIds = (score: EditScore) =>
  score.parts.flatMap((p) =>
    p.measures.flatMap((m) =>
      m.voices.flatMap((v) =>
        v.events.flatMap((e) => e.notes.filter((n) => n.pitch).map((n) => n.id)),
      ),
    ),
  )

/** The ids of the notes `after` has that `before` hasn't: what was played
 * in, drawn as the draft. */
export function addedNotes(before: EditScore, after: EditScore): string[] {
  const had = new Set(pitchedIds(before))
  return pitchedIds(after).filter((id) => !had.has(id))
}

const blank = (id: string): Omit<Note, 'pitch' | 'rest'> => ({
  id,
  notations: [],
  attrs: {},
  extra: [],
})

/** What was played, snapped to the grid and written over the score from
 * the caret on, in the first voice: on a part with two staves the keys
 * below the split point on the lower staff and the rest on the upper, each
 * staff written over the same stretch (rests where it had nothing played),
 * replacing what was there; a part with one staff takes everything on the
 * caret's. Notes are tied across barlines and measures are added at the
 * end as needed. The caret goes to the end of what was written. */
export function writePlayed(
  score: EditScore,
  caret: Caret,
  notes: PlayedNote[],
  { snap, split = MIDDLE_C }: { snap: SnapTo; split?: number },
): EditResult {
  const played = quantise(notes, snap)
  if (!played.length) return { score, caret }
  const end = Math.max(...played.map((n) => n.off))
  const hands = splitHands(played, split)
  const staves: [number, PlayedNote[]][] =
    partStaves(score.parts[caret.part]!) > 1
      ? [
          [1, hands.upper],
          [2, hands.lower],
        ]
      : [[caret.staff, played]]
  const ids = idMaker(score)
  let s = score
  let last = { measure: caret.measure, tick: caret.tick }
  for (const [staff, list] of staves) {
    const at: Caret = { ...caret, staff, voice: 1, selected: undefined }
    let measure = caret.measure
    let tick = caret.tick
    for (const e of playedEvents(list, end)) {
      const spans = spansOf(e.ticks)
      const fifths = keyIn(s.parts[caret.part]!, measure, staff)
      const base: Event = {
        ticks: e.ticks,
        length: spans[0]!.length,
        notes: e.midi.length
          ? e.midi.map((midi) => ({ ...blank(ids('n')), pitch: spellMidi(midi, fifths) }))
          : [{ ...blank(ids('r')), rest: {} }],
        beams: [],
        lyrics: [],
      }
      const pieces = e.midi.length
        ? tiedEvents(base, spans, () => ids('n'))
        : spans.map((span, i) => ({
            ...base,
            ticks: span.ticks,
            length: span.length,
            notes: base.notes.map((n) => ({ ...n, id: i ? ids('r') : n.id })),
          }))
      for (const piece of pieces) {
        const w = writeEvent(s, at, measure, tick, piece, ids)
        s = w.score
        ;({ measure, tick } = w.end)
      }
    }
    last = { measure, tick }
  }
  return { score: s, caret: { ...caret, ...last, selected: undefined } }
}
