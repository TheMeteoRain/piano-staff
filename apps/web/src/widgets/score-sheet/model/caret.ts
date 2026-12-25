import type { EventBox } from '@piano-staff/engine'

/** Where the editor's caret is on the engraving (ScoreSheet, edit mode). */
export interface SheetCaret {
  /** the measure's element id */
  bar: string
  /** the staff as the engraving numbers it, through every part */
  staff: number
  /** the note or rest the caret stands before (a chord's first note) */
  before?: string
  /** at the end of a measure: the note or rest it stands after */
  after?: string
  /** the measure's fill, shown above its end ("2 of 3 beats") */
  fill?: string
  /** the measure doesn't add up: its fill shows in ember */
  off?: boolean
}

/** Where a line of music is drawn, in the music's coordinates: as wide
 * as the page's full lines, and the top and bottom of its measures'
 * boxes. */
export interface SheetLineBox {
  left: number
  right: number
  top: number
  bottom: number
}

/** Where the pointer is over the music in edit mode: the measure, the
 * staff nearest to it, and its height on that staff, in the music's
 * coordinates. */
export interface SheetAim {
  bar: string
  /** the staff as the engraving numbers it */
  staff: number
  /** half staff spaces down from the top line (0 the top line, 8 the
   * bottom one, negative above the staff) */
  step: number
  /** the pointer's x */
  x: number
  /** the staff's top line and the distance between its lines */
  top: number
  space: number
  /** the notes and rests of that staff in the measure, with their boxes */
  events: EventBox[]
  /** the note (its head) under the pointer; rests are not hit */
  hit?: string
}

/** A click on a measure in edit mode: where it fell, and whether it adds to
 * the chord (Shift) or a rest (right-click). */
export interface SheetPick extends SheetAim {
  /** the note or rest nearest to it on that staff */
  event?: string
  shift: boolean
  rest: boolean
  /** a tap: it places the caret or selects, never adds */
  touch: boolean
}

/** Measures selected by a drag over the music: from the measure it started
 * in to the one it reaches, on the staff it started on or (Ctrl) all. */
export interface SheetDrag {
  from: string
  to: string
  staff: number
  all: boolean
  /** made on touch: a long press, or a handle dragged */
  touch?: boolean
}

/** The range drawn on the music: its measures and the staves (as
 * engraved) it covers. */
export interface SheetRange {
  bars: string[]
  staves: number[]
}

/** The engraved classes of the marks select mode picks and drags. */
export const SHEET_MARKS = [
  'dynam',
  'hairpin',
  'dir',
  'tempo',
  'harm',
  'pedal',
  'octave',
  'slur',
  'fing',
  'trill',
  'mordent',
  'turn',
  'fermata',
  'artic',
] as const

/** The selected mark as engraved: its elements, the staff it belongs to,
 * the note or rest where it starts (what a drag moves it from), and whether
 * it is a line with two ends to drag. */
export interface SheetMark {
  ids: string[]
  staff: number
  anchor?: string
  line: boolean
}

/** Where a dragged mark, or one end of a line, would go: the note or rest
 * of its staff it snaps to. */
export interface SheetMarkMove {
  end?: 'start' | 'stop'
  bar: string
  staff: number
  event: string
}

/** Where the selected mark is drawn: its left, and the top line of the
 * first staff of its measure (the mark bar floats above it). */
export interface SheetMarkBox {
  left: number
  top: number
}

/** Where the range's first line is drawn, in the music's coordinates: its
 * left, the top line of its first staff and the bottom line of its last. */
export interface SheetRangeBox {
  left: number
  top: number
  bottom: number
}
