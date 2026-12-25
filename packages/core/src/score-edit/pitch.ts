import { STEPS, type EditClef, type Pitch, type Step } from './model'

// the note on a clef's line, as a diatonic number (octave × 7 + step)
const CLEF_NOTE: Record<string, number> = {
  G: 4 * 7 + 4,
  F: 3 * 7 + 3,
  C: 4 * 7,
}
const CLEF_LINE: Record<string, number> = { G: 2, F: 4, C: 3 }

/** The note on the staff at a height: `top` is the top line's height and
 * `space` the distance between lines (any unit, y growing downwards);
 * heights between a line and a space go to the nearer one. A clef without a
 * pitch (percussion, TAB) reads as treble. */
export function pitchAtHeight(
  y: number,
  top: number,
  space: number,
  clef: Pick<EditClef, 'sign' | 'line' | 'octaveChange'>,
): { step: Step; octave: number } {
  const pitched = clef.sign in CLEF_NOTE
  const sign = pitched ? clef.sign : 'G'
  const line = pitched ? (clef.line ?? CLEF_LINE[sign]!) : 2
  const lineY = top + (5 - line) * space
  const n =
    CLEF_NOTE[sign]! +
    (clef.octaveChange ?? 0) * 7 +
    Math.round((lineY - y) / (space / 2))
  return { step: STEPS[((n % 7) + 7) % 7]!, octave: Math.floor(n / 7) }
}

// sharps are added in this order, flats in the reverse
const SHARPS: Step[] = ['F', 'C', 'G', 'D', 'A', 'E', 'B']
const STEP_SEMITONES: Record<Step, number> = {
  C: 0,
  D: 2,
  E: 4,
  F: 5,
  G: 7,
  A: 9,
  B: 11,
}

/** The alteration a key signature (fifths: sharps above 0, flats below)
 * gives a step. */
export function keyAlter(fifths: number, step: Step): number {
  if (fifths > 0) return SHARPS.indexOf(step) < fifths ? 1 : 0
  if (fifths < 0) return SHARPS.indexOf(step) >= 7 + fifths ? -1 : 0
  return 0
}

/** A pitch's MIDI number (C4 = 60). */
export const midiOf = (p: Pitch) =>
  (p.octave + 1) * 12 + STEP_SEMITONES[p.step] + (p.alter ?? 0)

/** A MIDI number written as a pitch: the key's own note where the key has
 * one, else a natural, else a sharp (`prefer` 1, or a key with sharps) or a
 * flat. */
export function spellMidi(
  midi: number,
  fifths: number,
  prefer?: 1 | -1,
): Pitch {
  const candidates = STEPS.flatMap((step) =>
    [-1, 0, 1].flatMap((alter) => {
      const pc = (STEP_SEMITONES[step] + alter + 12) % 12
      if (pc !== ((midi % 12) + 12) % 12) return []
      const octave = Math.round((midi - STEP_SEMITONES[step] - alter) / 12) - 1
      return [{ step, alter, octave }]
    }),
  )
  const side = prefer ?? (fifths < 0 ? -1 : 1)
  const chosen =
    candidates.find((c) => keyAlter(fifths, c.step) === c.alter) ??
    candidates.find((c) => c.alter === 0) ??
    candidates.find((c) => c.alter === side) ??
    candidates[0]!
  return chosen.alter
    ? chosen
    : { step: chosen.step, octave: chosen.octave }
}

// a pitch's place on the staff, counted in steps
const diatonic = (p: { step: Step; octave: number }) =>
  p.octave * 7 + STEPS.indexOf(p.step)

/** The octave that puts a step nearest to a pitch (a letter typed after a
 * note lands next to it). */
export function nearestOctave(
  step: Step,
  near: { step: Step; octave: number },
): number {
  const from = diatonic(near)
  return [near.octave - 1, near.octave, near.octave + 1].reduce(
    (best, octave) =>
      Math.abs(diatonic({ step, octave }) - from) <
      Math.abs(diatonic({ step, octave: best }) - from)
        ? octave
        : best,
  )
}

/** A pitch moved a step of the scale up or down, in the key. */
export function stepPitch(p: Pitch, dir: 1 | -1, fifths: number): Pitch {
  const n = diatonic(p) + dir
  const step = STEPS[((n % 7) + 7) % 7]!
  const alter = keyAlter(fifths, step)
  return { step, octave: Math.floor(n / 7), ...(alter && { alter }) }
}
