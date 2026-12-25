// Cheat sheets: reference pages in Exercises to look a topic up. Nothing on
// them is scored, timed or remembered.
import {
  MAJOR_KEYS,
  accidentalCount,
  chordNotes,
  keyAccidentals,
  majorKey,
  midiAnswer,
  notePitch,
  spell,
  type MajorKey,
  type Quality,
} from './drills'
import { grandStaffKeyMei } from './drill-staff'

export interface CheatSheet {
  /** its address: /exercises/cheat-sheets/<id> */
  id: string
  name: string
  /** the one line under the name in Exercises */
  line: string
  /** the line under the sheet's title; the circle of fifths and Chords and
   * scales have none, which leaves them the room */
  summary?: string
  /** the notation its tile shows in Exercises, as MEI */
  tile?: string
  /** or the keys its tile lights on a small keyboard; the circle of fifths,
   * which has neither, draws its own tile */
  tileKeys?: string[]
}

export const CHEAT_SHEETS: CheatSheet[] = [
  {
    id: 'key-signatures',
    name: 'Key signatures',
    line: '15 keys, major and minor',
    summary:
      'Every major key and its relative minor. Sharps and flats are always written in the same order.',
    tile: grandStaffKeyMei('A'),
  },
  {
    id: 'circle-of-fifths',
    name: 'Circle of fifths',
    line: 'Keys, relatives and chords',
  },
  {
    id: 'chords-and-scales',
    name: 'Chords and scales',
    line: 'Any key, with fingering',
    tileKeys: ['C4', 'E4', 'G4'],
  },
]

/** The staves' Look up sheet, opened from their topics rather than the
 * Cheat sheets section; `?topic=notes-treble|notes-bass|notes-mixed` picks
 * its staff. */
export const NOTES_SHEET: CheatSheet = {
  id: 'notes-on-the-staff',
  name: 'Notes on the staff',
  line: 'Every note the drills use',
  summary:
    'Every note the drill uses, with its name and its key. Tap a note to hear it.',
}

export const cheatSheet = (id: string) =>
  [...CHEAT_SHEETS, NOTES_SHEET].find((s) => s.id === id)

// ---- key signatures ----------------------------------------------------

// the minor key with the same key signature as each major key
const RELATIVE_MINOR: Record<string, string> = {
  C: 'A',
  G: 'E',
  D: 'B',
  A: 'F#',
  E: 'C#',
  B: 'G#',
  'F#': 'D#',
  'C#': 'A#',
  F: 'D',
  Bb: 'G',
  Eb: 'C',
  Ab: 'F',
  Db: 'Bb',
  Gb: 'Eb',
  Cb: 'Ab',
}

// the major keys written differently that sound the same
const SOUNDS_THE_SAME: Record<string, string> = {
  B: 'Cb',
  Cb: 'B',
  'F#': 'Gb',
  Gb: 'F#',
  'C#': 'Db',
  Db: 'C#',
}

export interface KeySignature {
  key: MajorKey
  /** "D major" */
  major: string
  /** "B minor" */
  minor: string
  /** "2 sharps · F♯ C♯", "No sharps or flats" */
  accidentals: string
  /** "G♭ major", for the keys that sound the same as another */
  soundsTheSameAs?: string
  /** what a screen reader says for the key's card */
  spoken: string
  /** the major key's tonic chord and the relative minor's, root position
   * from octave 4, as MIDI pitches */
  chords: [number[], number[]]
}

const spoken = (name: string) =>
  name.replace(/♯/g, ' sharp').replace(/♭/g, ' flat')

function keySignature(key: MajorKey): KeySignature {
  const minorRoot = RELATIVE_MINOR[key.id]!
  const major = `${spell(key.id)} major`
  const minor = `${spell(minorRoot)} minor`
  const notes = keyAccidentals(key)
  const count = accidentalCount(key)
  const same = SOUNDS_THE_SAME[key.id]
  return {
    key,
    major,
    minor,
    accidentals: notes
      ? `${count} · ${notes}`
      : count[0]!.toUpperCase() + count.slice(1),
    soundsTheSameAs: same && `${spell(same)} major`,
    spoken:
      `${spoken(major)}, ${spoken(minor)}, ${count}` +
      (notes ? `: ${notes.split(' ').map(spoken).join(', ')}` : '') +
      '. Press to hear the chords.',
    chords: [
      chordNotes(`${key.id}:major`).map(notePitch),
      chordNotes(`${minorRoot}:minor`).map(notePitch),
    ],
  }
}

/** Every major key with its relative minor: C first, then the sharp keys
 * from 1 to 7 sharps, then the flat keys from 1 to 7 flats. */
export const KEY_SIGNATURES: KeySignature[] = MAJOR_KEYS.map(keySignature)

// ---- circle of fifths --------------------------------------------------

export interface CircleKey {
  /** "F#" */
  root: string
  quality: Quality
  /** "F♯ major", "D♯ minor" */
  name: string
  /** its label on the circle: "F♯", "D♯m" */
  label: string
  /** "Relative minor: D♯ minor" */
  relative: string
  /** the major key whose key signature it has */
  key: MajorKey
  /** the triad's notes in root position: ["F♯", "A♯", "C♯"] */
  notes: string[]
  /** the triad voiced around middle C (the root in F3–E4), as MIDI pitches */
  pitches: number[]
  /** the piano keys of `pitches`: ["F#3", "A#3", "C#4"] */
  pianoKeys: string[]
  /** what a screen reader says for its slice */
  spoken: string
}

// clockwise from C at the top
const CIRCLE_MAJORS = 'C G D A E B F# Db Ab Eb Bb F'.split(' ')
const CIRCLE_MINORS = 'A E B F# C# G# D# Bb F C G D'.split(' ')

function circleKey(index: number, quality: Quality): CircleKey {
  const [roots, others] =
    quality === 'major'
      ? [CIRCLE_MAJORS, CIRCLE_MINORS]
      : [CIRCLE_MINORS, CIRCLE_MAJORS]
  const root = roots[index]!
  const key = majorKey(CIRCLE_MAJORS[index]!)
  const written = chordNotes(`${root}:${quality}`)
  const notes = written.map((n) => spell(n.replace(/\d+$/, '')))
  // chordNotes puts the root in octave 4; from F4 up it moves an octave down
  let pitches = written.map(notePitch)
  if (pitches[0]! >= 65) pitches = pitches.map((p) => p - 12)
  const name = `${spell(root)} ${quality}`
  const otherQuality = quality === 'major' ? 'minor' : 'major'
  const otherName = `${spell(others[index]!)} ${otherQuality}`
  return {
    root,
    quality,
    name,
    label: spell(root) + (quality === 'minor' ? 'm' : ''),
    relative: `Relative ${otherQuality}: ${otherName}`,
    key,
    notes,
    pitches,
    pianoKeys: pitches.map(midiAnswer),
    spoken: `${spoken(name)}, ${accidentalCount(key)}, relative ${otherQuality} ${spoken(otherName)}: ${notes.map(spoken).join(', ')}`,
  }
}

/** The 12 keys of each ring, clockwise from C major and A minor at the top;
 * a major and its relative minor share an index. */
export const CIRCLE: Record<Quality, CircleKey[]> = {
  major: CIRCLE_MAJORS.map((_, i) => circleKey(i, 'major')),
  minor: CIRCLE_MINORS.map((_, i) => circleKey(i, 'minor')),
}

/** The accidentals written outside a major on the circle: "", "1♯", "3♭". */
export const circleAccidentals = (key: MajorKey) =>
  key.accidentals === 0
    ? ''
    : `${Math.abs(key.accidentals)}${key.accidentals > 0 ? '♯' : '♭'}`

/** The circle's second name for a major that has one: B is also C♭. */
export function circleSecondName(key: MajorKey): string | undefined {
  const same = SOUNDS_THE_SAME[key.id]
  return same && spell(same)
}
