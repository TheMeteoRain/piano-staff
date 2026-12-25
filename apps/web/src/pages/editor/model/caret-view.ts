// What the editor shows about the caret: where it sits on the engraving,
// the status line, and the pitch a letter key writes there; and for the
// mouse and the selection, the slot and pitch under the pointer and how a
// range is named.

import {
  beatTicks,
  clefIn,
  eventAt,
  keyAlter,
  keyIn,
  midiOf,
  nearestOctave,
  partStaves,
  pitchAtHeight,
  scoreStaff,
  timesOf,
  voiceAt,
  withStarts,
  written,
  type Caret,
  type EditScore,
  type Length,
  type Pitch,
  type Range,
  type Step,
} from '@piano-staff/core/score-edit'
import type { SheetCaret } from '@/widgets/score-sheet'

const FRACTIONS: Record<string, string> = { 0.25: '¼', 0.5: '½', 0.75: '¾' }

/** A number of beats as the status line says it: "2", "1½", "2.3". */
export function beatsText(beats: number): string {
  const whole = Math.floor(beats)
  const part = FRACTIONS[String(Math.round((beats - whole) * 100) / 100)]
  if (beats === whole) return String(whole)
  if (part) return `${whole || ''}${part}`
  return beats.toFixed(1)
}

/** "2 of 3 beats" for the caret's voice of its measure. */
export function fillText(score: EditScore, caret: Caret): string {
  const time = timesOf(score.parts[caret.part]!)[caret.measure]!
  const { beats, of } = written(score, caret, beatTicks(time))
  return `${beatsText(beats)} of ${beatsText(of)} beat${of === 1 ? '' : 's'}`
}

/** The measure's written number, or its place. */
export const measureLabel = (score: EditScore, caret: Caret) =>
  score.parts[caret.part]!.measures[caret.measure]?.attrs.number ??
  String(caret.measure + 1)

/** The beat the caret is on (1-based). */
export function beatOf(score: EditScore, caret: Caret): number {
  const time = timesOf(score.parts[caret.part]!)[caret.measure]!
  return Math.floor(caret.tick / beatTicks(time)) + 1
}

const firstId = (e?: { event: { notes: { id: string }[] } }) =>
  e?.event.notes[0]?.id

/** Where the sheet draws the caret. */
export function sheetCaret(score: EditScore, caret: Caret): SheetCaret {
  const bar = score.parts[0]!.measures[caret.measure]!.id
  const staff = scoreStaff(score, caret.part, caret.staff)
  const at = eventAt(score, caret, caret.measure, caret.tick)
  const events = withStarts(voiceAt(score, caret, caret.measure)?.events ?? [])
  const last = events.filter((e) => e.event.ticks > 0).at(-1)
  return {
    bar,
    staff,
    before: firstId(at),
    after: at ? undefined : firstId(last),
    fill: fillText(score, caret),
  }
}

/** The ids of the selected event's notes, drawn in the accent. */
export function selectedIds(score: EditScore, caret: Caret): string[] {
  const sel = caret.selected
  const at = sel && eventAt(score, caret, sel.measure, sel.tick)
  return at?.event.notes.filter((n) => n.pitch).map((n) => n.id) ?? []
}

/** The selected event's pitches. */
export function selectedPitches(score: EditScore, caret: Caret): Pitch[] {
  const sel = caret.selected
  const at = sel && eventAt(score, caret, sel.measure, sel.tick)
  return at?.event.notes.flatMap((n) => (n.pitch ? [n.pitch] : [])) ?? []
}

// the pitch a letter lands near: the selected note's, else the last note
// before the caret in its voice, else the middle of the staff
function reference(score: EditScore, caret: Caret): Pitch {
  const picked = selectedPitches(score, caret)
  if (picked.length) return picked.at(-1)!
  for (let m = caret.measure; m >= 0; m--) {
    const events = withStarts(voiceAt(score, caret, m)?.events ?? [])
    const before = events
      .filter((e) => m < caret.measure || e.start < caret.tick)
      .reverse()
      .find((e) => e.event.notes.some((n) => n.pitch))
    const pitch = before?.event.notes.find((n) => n.pitch)?.pitch
    if (pitch) return pitch
  }
  const clef = clefIn(score.parts[caret.part]!, caret.measure, caret.staff)
  return clef === 'F' ? { step: 'D', octave: 3 } : { step: 'B', octave: 4 }
}

/** The pitch a letter key writes: in the key's spelling, in the octave
 * nearest the note before it; for a chord (Shift), the nearest above the
 * selected note's top. */
export function letterPitch(
  score: EditScore,
  caret: Caret,
  step: Step,
  chord: boolean,
): Pitch {
  const fifths = keyIn(score.parts[caret.part]!, caret.measure, caret.staff)
  const alter = keyAlter(fifths, step)
  const near = reference(score, caret)
  const pitch = (octave: number): Pitch => ({
    step,
    octave,
    ...(alter && { alter }),
  })
  let p = pitch(nearestOctave(step, near))
  if (chord) {
    const top = selectedPitches(score, caret).reduce<Pitch | undefined>(
      (a, b) => (!a || midiOf(b) > midiOf(a) ? b : a),
      undefined,
    )
    if (top) while (midiOf(p) <= midiOf(top)) p = pitch(p.octave + 1)
  }
  return p
}

// --- the mouse

/** The slot a point on a staff falls in, in the caret's voice: the last of
 * the voice's events whose box reaches past it from the left, else its
 * first; a measure without the voice (or whose events have no box) gives
 * its start. `x` is where its box starts, when it has one. */
export function slotAt(
  score: EditScore,
  at: Pick<Caret, 'part' | 'staff' | 'voice'>,
  measure: number,
  boxes: { id: string; x: number; w: number }[],
  x: number,
): { tick: number; x?: number } {
  const placed = withStarts(voiceAt(score, at, measure)?.events ?? []).flatMap(
    (e) => {
      const box =
        e.event.ticks > 0 && boxes.find((b) => b.id === e.event.notes[0]?.id)
      return box ? [{ tick: e.start, x: box.x, w: box.w }] : []
    },
  )
  const chosen = placed.filter((p) => p.x - p.w / 2 <= x).at(-1) ?? placed[0]
  return chosen ? { tick: chosen.tick, x: chosen.x } : { tick: 0 }
}

/** The pitch at a height on a staff (half spaces down from its top line),
 * with the clef in force and the key's sharps and flats. */
export function pitchAt(
  score: EditScore,
  part: number,
  measure: number,
  staff: number,
  step: number,
): Pitch {
  const p = score.parts[part]!
  const at = pitchAtHeight(step, 0, 2, { sign: clefIn(p, measure, staff) })
  const alter = keyAlter(keyIn(p, measure, staff), at.step)
  return alter ? { ...at, alter } : at
}

const ALTERS: Record<number, string> = { [-1]: '♭', 1: '♯' }
/** "A5", "F♯4" */
export const pitchName = (p: Pitch) =>
  `${p.step}${ALTERS[p.alter ?? 0] ?? ''}${p.octave}`

/** "eighth", "dotted quarter" */
export const lengthName = (l: Length) =>
  `${l.dots ? 'dotted ' : ''}${l.type ?? ''}`

// --- the selection

/** "Measures 5–6", "Measure 5", by the measures' written numbers. */
export function rangeLabel(score: EditScore, range: Range): string {
  const measures = score.parts[range.part]!.measures
  const n = (i: number) => measures[i]?.attrs.number ?? String(i + 1)
  return range.from === range.to
    ? `Measure ${n(range.from)}`
    : `Measures ${n(range.from)}–${n(range.to)}`
}

const CLEF_NAMES: Record<string, string> = { G: 'treble', F: 'bass', C: 'alto' }
/** The staff a range is on, by its clef ("treble"), or "both staves". */
export function staffName(score: EditScore, range: Range): string {
  const part = score.parts[range.part]!
  if (range.staves.length > 1)
    return range.staves.length === 2 && partStaves(part) === 2
      ? 'both staves'
      : `${range.staves.length} staves`
  return CLEF_NAMES[clefIn(part, range.from, range.staves[0]!)] ?? 'staff'
}
