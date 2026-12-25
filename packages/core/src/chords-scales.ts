// The chords and scales cheat sheet (FEATURES.md › Cheat sheets › Chords and
// scales): any key's chords, scales and the chords of its major scale, with
// the notes spelled by letter, the keys to light and the fingering.
import { LETTERS, midiAnswer, notePitch, spell, step } from './drills'

export type ChartMode = 'chord' | 'scale' | 'degrees'
export type ChordType = 'major' | 'minor' | 'seventh' | 'augmented' | 'diminished'
export type ScaleType = 'major' | 'minor'
export type ChartHand = 'left' | 'off' | 'right'

/** The twelve keys as the sheet offers them: the naturals A–G, then the
 * black keys with both names. `pc` is the pitch class (C = 0). */
export const CHART_KEYS: { label: string; pc: number }[] = [
  ['A', 9],
  ['B', 11],
  ['C', 0],
  ['D', 2],
  ['E', 4],
  ['F', 5],
  ['G', 7],
  ['A♭/G♯', 8],
  ['B♭/A♯', 10],
  ['D♭/C♯', 1],
  ['E♭/D♯', 3],
  ['G♭/F♯', 6],
].map(([label, pc]) => ({ label: label as string, pc: pc as number }))

// ---- scales ------------------------------------------------------------

/** Semitones from the root, including the octave. */
export const SCALE_INTERVALS: Record<ScaleType, number[]> = {
  major: [0, 2, 4, 5, 7, 9, 11, 12],
  // natural minor
  minor: [0, 2, 3, 5, 7, 8, 10, 12],
}

// The standard one-octave fingerings
// (cross-checked against LearnMusicTheory.net, pianoscales.org and
// piano-keyboard-guide.com; Alfred/ABRSM/Hanon). Stored per root, never
// derived: thumbs land on different degrees in each key. Eight fingers, one
// per note from the tonic up (1 = thumb … 5 = little finger), for both
// hands. The same fingering serves every form of a minor; D♯ and A♯ minor
// use E♭ and B♭ minor's, the same keys. Keyed by pitch class.
type Fingering = { rh: number[]; lh: number[] }
export const SCALE_FINGERINGS: Record<ScaleType, Record<number, Fingering>> = {
  major: {
    0: { rh: [1, 2, 3, 1, 2, 3, 4, 5], lh: [5, 4, 3, 2, 1, 3, 2, 1] }, // C
    7: { rh: [1, 2, 3, 1, 2, 3, 4, 5], lh: [5, 4, 3, 2, 1, 3, 2, 1] }, // G
    2: { rh: [1, 2, 3, 1, 2, 3, 4, 5], lh: [5, 4, 3, 2, 1, 3, 2, 1] }, // D
    9: { rh: [1, 2, 3, 1, 2, 3, 4, 5], lh: [5, 4, 3, 2, 1, 3, 2, 1] }, // A
    4: { rh: [1, 2, 3, 1, 2, 3, 4, 5], lh: [5, 4, 3, 2, 1, 3, 2, 1] }, // E
    11: { rh: [1, 2, 3, 1, 2, 3, 4, 5], lh: [4, 3, 2, 1, 4, 3, 2, 1] }, // B
    6: { rh: [2, 3, 4, 1, 2, 3, 1, 2], lh: [4, 3, 2, 1, 3, 2, 1, 4] }, // F♯/G♭
    1: { rh: [2, 3, 1, 2, 3, 4, 1, 2], lh: [3, 2, 1, 4, 3, 2, 1, 3] }, // D♭/C♯
    8: { rh: [3, 4, 1, 2, 3, 1, 2, 3], lh: [3, 2, 1, 4, 3, 2, 1, 3] }, // A♭/G♯
    3: { rh: [3, 1, 2, 3, 4, 1, 2, 3], lh: [3, 2, 1, 4, 3, 2, 1, 3] }, // E♭/D♯
    10: { rh: [2, 1, 2, 3, 1, 2, 3, 4], lh: [3, 2, 1, 4, 3, 2, 1, 3] }, // B♭/A♯
    5: { rh: [1, 2, 3, 4, 1, 2, 3, 4], lh: [5, 4, 3, 2, 1, 3, 2, 1] }, // F
  },
  minor: {
    9: { rh: [1, 2, 3, 1, 2, 3, 4, 5], lh: [5, 4, 3, 2, 1, 3, 2, 1] }, // A
    4: { rh: [1, 2, 3, 1, 2, 3, 4, 5], lh: [5, 4, 3, 2, 1, 3, 2, 1] }, // E
    11: { rh: [1, 2, 3, 1, 2, 3, 4, 5], lh: [4, 3, 2, 1, 4, 3, 2, 1] }, // B
    6: { rh: [2, 3, 1, 2, 3, 1, 2, 3], lh: [4, 3, 2, 1, 3, 2, 1, 4] }, // F♯
    1: { rh: [3, 4, 1, 2, 3, 1, 2, 3], lh: [3, 2, 1, 4, 3, 2, 1, 3] }, // C♯
    8: { rh: [3, 4, 1, 2, 3, 1, 2, 3], lh: [3, 2, 1, 3, 2, 1, 4, 3] }, // G♯
    3: { rh: [3, 1, 2, 3, 4, 1, 2, 3], lh: [2, 1, 4, 3, 2, 1, 3, 2] }, // D♯/E♭
    10: { rh: [2, 1, 2, 3, 1, 2, 3, 4], lh: [2, 1, 3, 2, 1, 4, 3, 2] }, // A♯/B♭
    5: { rh: [1, 2, 3, 4, 1, 2, 3, 4], lh: [5, 4, 3, 2, 1, 3, 2, 1] }, // F
    0: { rh: [1, 2, 3, 1, 2, 3, 4, 5], lh: [5, 4, 3, 2, 1, 3, 2, 1] }, // C
    7: { rh: [1, 2, 3, 1, 2, 3, 4, 5], lh: [5, 4, 3, 2, 1, 3, 2, 1] }, // G
    2: { rh: [1, 2, 3, 1, 2, 3, 4, 5], lh: [5, 4, 3, 2, 1, 3, 2, 1] }, // D
  },
}

/** A scale's eight fingers from the tonic up. */
export const scaleFingering = (
  type: ScaleType,
  pc: number,
  hand: 'left' | 'right',
) => SCALE_FINGERINGS[type][pc]![hand === 'left' ? 'lh' : 'rh']

// ---- chords ------------------------------------------------------------

const CHORD_SEMITONES: Record<ChordType, number[]> = {
  major: [0, 4, 7],
  minor: [0, 3, 7],
  seventh: [0, 4, 7, 10],
  augmented: [0, 4, 8],
  diminished: [0, 3, 6],
}

// root-position fingering by the number of notes (a triad, a seventh chord)
const CHORD_FINGERS: Record<'left' | 'right', Record<number, number[]>> = {
  right: { 3: [1, 3, 5], 4: [1, 2, 3, 5] },
  left: { 3: [5, 3, 1], 4: [5, 3, 2, 1] },
}

// the spelling of each pitch class as a root: major keys and the chords
// built like them as their keys are written, minor keys as theirs, and
// diminished chords on the sharp side, so no root needs a double flat
const ROOTS: Record<'major' | 'minor' | 'diminished', string[]> = {
  major: 'C Db D Eb E F Gb G Ab A Bb B'.split(' '),
  minor: 'C C# D Eb E F F# G G# A Bb B'.split(' '),
  diminished: 'C C# D D# E F F# G G# A A# B'.split(' '),
}
const rootName = (pc: number, type: ChordType | ScaleType) =>
  ROOTS[type === 'minor' || type === 'diminished' ? type : 'major'][pc]!

// "C#5": the note `semis` above `root` (a pitch from 60 to 71) on the
// letter `steps` letters above the root's
function spelled(root: string, rootPitch: number, semis: number, steps: number) {
  const octave = (rootPitch - notePitch(`${root}0`)) / 12
  const s = step(`${root[0]}${octave}`) + steps
  const natural = `${LETTERS[s % 7]}${Math.floor(s / 7)}`
  const diff = rootPitch + semis - notePitch(natural)
  return natural.replace(/\d+$/, (o) => (diff > 0 ? '#'.repeat(diff) : 'b'.repeat(-diff)) + o)
}
const notesOf = (root: string, semitones: number[], steps: number[]) => {
  const pitch = 60 + (notePitch(`${root}4`) % 12)
  return semitones.map((s, i) => spelled(root, pitch, s, steps[i]!))
}

// ---- degrees -----------------------------------------------------------

type Triad = 'major' | 'minor' | 'diminished'
// the qualities of the triads on the seven degrees of a major scale
const DEGREE_QUALITY: Triad[] = [
  'major',
  'minor',
  'minor',
  'major',
  'major',
  'minor',
  'diminished',
]
const ROMAN = ['I', 'ii', 'iii', 'IV', 'V', 'vi', 'vii°']
const DEGREE_NAMES = [
  'tonic',
  'supertonic',
  'mediant',
  'subdominant',
  'dominant',
  'submediant',
  'leading tone',
]
const SUFFIX: Record<Triad, string> = { major: '', minor: 'm', diminished: '°' }

const noteName = (note: string) => note.replace(/\d+$/, '')
// a major key's scale, one letter per degree, from the tonic in octave 4
const majorScale = (pc: number) =>
  notesOf(rootName(pc, 'major'), SCALE_INTERVALS.major, [0, 1, 2, 3, 4, 5, 6, 7])

export interface Degree {
  /** "ii" */
  roman: string
  /** "Dm", "B°" */
  name: string
  quality: Triad
}

/** The seven triads of a major key: I, ii, iii, IV, V, vi, vii°. */
export function degreeChords(pc: number): Degree[] {
  const scale = majorScale(pc)
  return ROMAN.map((roman, i) => ({
    roman,
    name: spell(noteName(scale[i]!)) + SUFFIX[DEGREE_QUALITY[i]!],
    quality: DEGREE_QUALITY[i]!,
  }))
}

// ---- the view ----------------------------------------------------------

export interface ChartChoice {
  mode: ChartMode
  /** the key's pitch class, C = 0 */
  pc: number
  /** the chord type; in Scale only major and minor */
  type: ChordType
  /** 0–6, the degree shown in Degrees */
  degree: number
  hand: ChartHand
}

export interface ChartView {
  /** "C major", "G major scale · right hand", "C major · V · G major, the
   * dominant" */
  name: string
  /** the notes spelled by letter from the root up: "Eb4", "G4", "Bb4" */
  notes: string[]
  /** the same notes as the keyboard's keys: "D#4" */
  keys: string[]
  pitches: number[]
  /** the keyboard's window: C4–E5 for roots C to E, F4–B5 for F to B, so a
   * black-key group is never cut */
  range: [string, string]
  /** finger numbers by key, with a hand chosen (not in Degrees) */
  fingers: Record<string, number>
  /** the keys of a scale where the hand shifts: the thumb tucks under or a
   * finger crosses over */
  crossovers: string[]
}

/** Scale has only major and minor: a chord-only type falls back to major. */
export const scaleType = (type: ChordType): ScaleType =>
  type === 'minor' ? 'minor' : 'major'

export function chartView(c: ChartChoice): ChartView {
  let name: string
  let notes: string[]
  let fingers: number[] = []
  if (c.mode === 'degrees') {
    const scale = majorScale(c.pc)
    const quality = DEGREE_QUALITY[c.degree]!
    const root = noteName(scale[c.degree]!)
    notes = notesOf(root, CHORD_SEMITONES[quality], [0, 2, 4])
    name =
      `${spell(noteName(scale[0]!))} major · ${ROMAN[c.degree]} · ` +
      `${spell(root)} ${quality}, the ${DEGREE_NAMES[c.degree]}`
  } else if (c.mode === 'scale') {
    const type = scaleType(c.type)
    const root = rootName(c.pc, type)
    notes = notesOf(root, SCALE_INTERVALS[type], [0, 1, 2, 3, 4, 5, 6, 7])
    name = `${spell(root)} ${type} scale`
    if (c.hand !== 'off') fingers = scaleFingering(type, c.pc, c.hand)
  } else {
    const root = rootName(c.pc, c.type)
    const semitones = CHORD_SEMITONES[c.type]
    notes = notesOf(root, semitones, [0, 2, 4, 6])
    name = `${spell(root)} ${c.type}`
    if (c.hand !== 'off') fingers = CHORD_FINGERS[c.hand][notes.length]!
  }
  if (c.mode !== 'degrees' && c.hand !== 'off') name += ` · ${c.hand} hand`
  const pitches = notes.map(notePitch)
  const keys = pitches.map(midiAnswer)
  const rising = c.hand === 'right'
  return {
    name,
    notes,
    keys,
    pitches,
    range: pitches[0]! % 12 <= 4 ? ['C4', 'E5'] : ['F4', 'B5'],
    fingers: Object.fromEntries(fingers.map((f, i) => [keys[i]!, f])),
    // going up, the right hand's fingers rise and the left hand's fall; a
    // turn the other way is where the hand moves
    crossovers:
      c.mode === 'scale'
        ? keys.filter(
            (_, i) =>
              i > 0 &&
              fingers.length > 0 &&
              (rising ? fingers[i]! < fingers[i - 1]! : fingers[i]! > fingers[i - 1]!),
          )
        : [],
  }
}
