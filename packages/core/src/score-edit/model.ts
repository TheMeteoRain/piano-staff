// The score editor's model of a piece: what it edits (notes, rests, voices,
// clefs, keys, times) is structured; everything else MusicXML can say is kept
// as XML at its measure, staff and tick, and written back where it came from.

import type { XmlElement } from './xml'

/** Ticks per quarter note: 2^7 · 3^2 · 5 · 7 · 11 · 13, exact for 128ths, 64th
 * triplets and every group of up to 16 notes. */
export const TICKS = 5_765_760

export type Step = 'C' | 'D' | 'E' | 'F' | 'G' | 'A' | 'B'
export const STEPS: readonly Step[] = ['C', 'D', 'E', 'F', 'G', 'A', 'B']

export type NoteType =
  | 'maxima'
  | 'long'
  | 'breve'
  | 'whole'
  | 'half'
  | 'quarter'
  | 'eighth'
  | '16th'
  | '32nd'
  | '64th'
  | '128th'
  | '256th'
  | '512th'
  | '1024th'

/** Each note type's length in quarter notes. */
export const TYPE_QUARTERS: Record<NoteType, number> = {
  maxima: 32,
  long: 16,
  breve: 8,
  whole: 4,
  half: 2,
  quarter: 1,
  eighth: 1 / 2,
  '16th': 1 / 4,
  '32nd': 1 / 8,
  '64th': 1 / 16,
  '128th': 1 / 32,
  '256th': 1 / 64,
  '512th': 1 / 128,
  '1024th': 1 / 256,
}

/** `actual` notes in the time of `normal` (a triplet is 3 in 2). */
export interface Tuplet {
  actual: number
  normal: number
  normalType?: NoteType
  normalDots?: number
}

/** A written length. A whole-bar rest and some imported notes have no type. */
export interface Length {
  type?: NoteType
  dots: number
  tuplet?: Tuplet
}

export interface Pitch {
  step: Step
  /** semitones: -1 flat, 1 sharp */
  alter?: number
  octave: number
}

/** One MusicXML <note>: a chord member or a rest. */
export interface Note {
  id: string
  /** none for a rest (or an unpitched note, kept in `extra`) */
  pitch?: Pitch
  rest?: { measure?: boolean; displayStep?: Step; displayOctave?: number }
  /** the staff, where it is not its voice's (a cross-staff note) */
  staff?: number
  tieStart?: boolean
  tieStop?: boolean
  accidental?: XmlElement
  /** the children of <notations>: tied, slur, tuplet, articulations,
   * ornaments, fermata, … */
  notations: XmlElement[]
  /** the <note> element's attributes other than id (print-object, …) */
  attrs: Record<string, string>
  /** other children of <note> (notehead, play, unpitched, …) */
  extra: XmlElement[]
}

/** A chord, a rest, or a gap in a voice (no notes: written <forward>). */
export interface Event {
  /** how long it lasts (0 for a grace note) */
  ticks: number
  length: Length
  /** chord members in written order; one for a rest; none for a gap */
  notes: Note[]
  /** a grace note's <grace> attributes (slash, …) */
  grace?: Record<string, string>
  cue?: boolean
  /** written on the first note */
  stem?: XmlElement
  beams: XmlElement[]
  lyrics: XmlElement[]
}

export interface Voice {
  /** the staff of its first note */
  staff: number
  voice: string
  events: Event[]
}

export interface Key {
  fifths: number
  mode?: string
  /** the staff it is for; none for every staff */
  number?: number
  attrs: Record<string, string>
}

export interface Time {
  /** "3", or "3+2" */
  beats: string
  beatType: string
  attrs: Record<string, string>
}

export interface EditClef {
  sign: string
  line?: number
  octaveChange?: number
  number?: number
  attrs: Record<string, string>
}

/** Clefs, keys and times starting at a tick; other <attributes> children
 * (staff-details, transpose, measure-style, …) kept as they are. */
export interface Attributes {
  kind: 'attributes'
  tick: number
  keys: Key[]
  times: Time[]
  staves?: number
  clefs: EditClef[]
  other: XmlElement[]
}

/** A <direction>, <harmony>, <figured-bass>, <sound> or any other measure
 * child at a tick, kept as XML (its <staff> child says which staff). */
export interface Placed {
  kind: 'placed'
  tick: number
  el: XmlElement
}

export type Item = Attributes | Placed

export interface EditMeasure {
  id: string
  /** the <measure> element's attributes other than id (number, implicit…) */
  attrs: Record<string, string>
  print?: XmlElement
  barlines: XmlElement[]
  items: Item[]
  voices: Voice[]
}

export interface EditPart {
  id: string
  measures: EditMeasure[]
}

export interface EditScore {
  /** score-partwise's children before the parts: work, identification,
   * defaults, credits, part-list */
  header: XmlElement[]
  parts: EditPart[]
}

/** The length in ticks of a written length. */
export function lengthTicks(length: Length): number | undefined {
  if (!length.type) return undefined
  const base = TYPE_QUARTERS[length.type] * TICKS
  const dotted = base * (2 - 0.5 ** length.dots)
  const t = length.tuplet
  return Math.round(t ? (dotted * t.normal) / t.actual : dotted)
}

/** The staff an item is on, when it says. */
export function itemStaff(item: Item): number | undefined {
  if (item.kind === 'placed') {
    const staff = item.el.children.find(
      (c) => typeof c !== 'string' && c.name === 'staff',
    ) as XmlElement | undefined
    const n = Number(staff?.children.join('').trim())
    return n > 0 ? n : undefined
  }
  const numbers = new Set(
    [...item.keys, ...item.clefs].map((x) => x.number ?? 0),
  )
  if (item.times.length || item.staves || item.other.length) return undefined
  const [only] = numbers
  return numbers.size === 1 && only ? only : undefined
}

/** Whether a measure counts in the numbering: not a pickup or another
 * implicit measure (a measure split by a repeat), not a non-controlling one. */
export const countedMeasure = (m: EditMeasure) =>
  m.attrs.implicit !== 'yes' && m.attrs['non-controlling'] !== 'yes'

/** The measures numbered again from index `at` on, counting on from the last
 * counted measure before it (none: from 1); measures that don't count keep
 * their number. Measures whose number is already right stay the same
 * object. */
export function numberedFrom(
  measures: EditMeasure[],
  at: number,
): EditMeasure[] {
  let n = 0
  for (let i = Math.min(at, measures.length) - 1; i >= 0; i--)
    if (countedMeasure(measures[i]!)) {
      n = parseInt(measures[i]!.attrs.number ?? '', 10) || 0
      break
    }
  return measures.map((m, i) => {
    if (i < at || !countedMeasure(m)) return m
    const number = String(++n)
    return m.attrs.number === number
      ? m
      : { ...m, attrs: { ...m.attrs, number } }
  })
}

/** The number of staves of a part. */
export function partStaves(part: EditPart): number {
  for (const m of part.measures)
    for (const item of m.items)
      if (item.kind === 'attributes' && item.staves) return item.staves
  return 1
}
