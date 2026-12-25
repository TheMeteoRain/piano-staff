// The drills: what each one asks, the answers it offers and how an answer is
// checked. Plain data and functions; the round (drill-round.ts) runs them.

export type DrillId =
  | 'notes-treble'
  | 'notes-bass'
  | 'notes-mixed'
  | 'keys-sharps'
  | 'keys-flats'
  | 'keys-mixed'
  | 'chords-triads'

export type DrillKind = 'notes' | 'keys' | 'chords'

export interface Drill {
  id: DrillId
  kind: DrillKind
  /** "Bass clef", "Key signatures · Mixed": the game bar and results */
  title: string
  /** "Key signatures: mixed": the Exercises screen */
  name: string
  /** the card's second line on the Exercises screen */
  description: string
  /** the game bar's second line for drills without a running tally */
  subtitle: string
  /** what the learner names: "note", "key", "chord" */
  noun: string
  /** seconds to answer before the question counts as missed */
  seconds: number
}

export const DRILLS: Drill[] = [
  {
    id: 'notes-treble',
    kind: 'notes',
    title: 'Treble clef',
    name: 'Treble clef',
    description: 'C4 to C6, ledger lines included',
    subtitle: 'Name the note',
    noun: 'note',
    seconds: 5,
  },
  {
    id: 'notes-bass',
    kind: 'notes',
    title: 'Bass clef',
    name: 'Bass clef',
    description: 'E2 to C4, ledger lines included',
    subtitle: 'Name the note',
    noun: 'note',
    seconds: 5,
  },
  {
    id: 'notes-mixed',
    kind: 'notes',
    title: 'Grand staff, mixed',
    name: 'Grand staff, mixed',
    description: 'Both clefs, E2 to C6',
    subtitle: 'Name the note',
    noun: 'note',
    seconds: 5,
  },
  {
    id: 'keys-sharps',
    kind: 'keys',
    title: 'Key signatures · Sharps',
    name: 'Key signatures: sharps',
    description: 'G major to C♯ major',
    subtitle: 'Sharp keys',
    noun: 'key',
    seconds: 8,
  },
  {
    id: 'keys-flats',
    kind: 'keys',
    title: 'Key signatures · Flats',
    name: 'Key signatures: flats',
    description: 'F major to C♭ major',
    subtitle: 'Flat keys',
    noun: 'key',
    seconds: 8,
  },
  {
    id: 'keys-mixed',
    kind: 'keys',
    title: 'Key signatures · Mixed',
    name: 'Key signatures: mixed',
    description: 'Sharp and flat keys together',
    subtitle: 'Flats and sharps',
    noun: 'key',
    seconds: 8,
  },
  {
    id: 'chords-triads',
    kind: 'chords',
    title: 'Chords · Triads',
    name: 'Chords',
    description: 'Major and minor triads',
    subtitle: 'Major and minor',
    noun: 'chord',
    seconds: 8,
  },
]

export function drill(id: string): Drill | undefined {
  return DRILLS.find((d) => d.id === id)
}

/** A random number in [0, 1). Rounds take one so tests can fix the order. */
export type Random = () => number

/** A seeded random source (mulberry32): the same seed gives the same rounds. */
export function seededRandom(seed: number): Random {
  let a = seed >>> 0
  return () => {
    a = (a + 0x6d2b79f5) >>> 0
    let t = a
    t = Math.imul(t ^ (t >>> 15), t | 1)
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61)
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296
  }
}

export function shuffle<T>(items: readonly T[], random: Random): T[] {
  const a = [...items]
  for (let i = a.length - 1; i > 0; i--) {
    const j = Math.floor(random() * (i + 1))
    ;[a[i], a[j]] = [a[j]!, a[i]!]
  }
  return a
}

/** One item, each as likely as its weight (missing weights count as 1). */
export function pickWeighted(
  items: readonly string[],
  weights: Record<string, number>,
  random: Random,
): string {
  const total = items.reduce((sum, item) => sum + (weights[item] ?? 1), 0)
  let r = random() * total
  for (const item of items) {
    r -= weights[item] ?? 1
    if (r < 0) return item
  }
  return items[items.length - 1]!
}

// ---- notes ------------------------------------------------------------

export const LETTERS = ['C', 'D', 'E', 'F', 'G', 'A', 'B'] as const
export type Clef = 'treble' | 'bass'

/** Diatonic step of a note like "E2" (C0 = 0), ignoring accidentals. */
export function step(note: string): number {
  return Number(note.slice(-1)) * 7 + LETTERS.indexOf(note[0] as 'C')
}
const fromStep = (s: number) => `${LETTERS[s % 7]}${Math.floor(s / 7)}`
/** The natural notes from one to another, both included: "C4", "D4", … */
export const noteRange = (from: string, to: string) =>
  Array.from({ length: step(to) - step(from) + 1 }, (_, i) =>
    fromStep(step(from) + i),
  )

// treble and bass include two ledger lines' worth past each side of the staff
const NOTE_ITEMS: Record<
  'notes-treble' | 'notes-bass' | 'notes-mixed',
  string[]
> = {
  'notes-treble': noteRange('C4', 'C6'),
  'notes-bass': noteRange('E2', 'C4'),
  'notes-mixed': [...noteRange('E2', 'B3'), ...noteRange('C4', 'C6')],
}

/** The clef a note of a drill is written in: middle C and up in the treble
 * on the grand staff. */
export function clefOf(id: DrillId, note: string): Clef {
  if (id === 'notes-treble') return 'treble'
  if (id === 'notes-bass') return 'bass'
  return step(note) >= step('C4') ? 'treble' : 'bass'
}

const ORDINALS = ['first', 'second', 'third', 'fourth', 'fifth']
const BOTTOM_LINE: Record<Clef, string> = { treble: 'E4', bass: 'G2' }

/** Where a note sits on its staff: "first space", "second line", "first
 * ledger line below", "above the staff". */
export function staffPlace(note: string, clef: Clef): string {
  const s = step(note) - step(BOTTOM_LINE[clef])
  if (s >= 0 && s <= 8)
    return s % 2 === 0
      ? `${ORDINALS[s / 2]} line`
      : `${ORDINALS[(s - 1) / 2]} space`
  if (s === -1) return 'below the staff'
  if (s === 9) return 'above the staff'
  const below = s < 0
  const n = below ? -s : s - 8
  const ledger = ORDINALS[Math.floor(n / 2) - 1]
  if (n % 2 === 0) return `${ledger} ledger line ${below ? 'below' : 'above'}`
  return `${below ? 'below' : 'above'} the ${ledger} ledger line`
}

// ---- key signatures ----------------------------------------------------

export interface MajorKey {
  /** "Bb" */
  id: string
  /** +sharps, -flats */
  accidentals: number
}

// around the circle of fifths: sharps clockwise, then the flats
export const MAJOR_KEYS: MajorKey[] = [
  ['C', 0],
  ['G', 1],
  ['D', 2],
  ['A', 3],
  ['E', 4],
  ['B', 5],
  ['F#', 6],
  ['C#', 7],
  ['F', -1],
  ['Bb', -2],
  ['Eb', -3],
  ['Ab', -4],
  ['Db', -5],
  ['Gb', -6],
  ['Cb', -7],
].map(([id, accidentals]) => ({
  id: id as string,
  accidentals: accidentals as number,
}))

const KEY_POOLS: Record<
  'keys-sharps' | 'keys-flats' | 'keys-mixed',
  MajorKey[]
> = {
  'keys-sharps': MAJOR_KEYS.filter((k) => k.accidentals > 0),
  'keys-flats': MAJOR_KEYS.filter((k) => k.accidentals < 0),
  'keys-mixed': MAJOR_KEYS,
}

export const majorKey = (id: string) => MAJOR_KEYS.find((k) => k.id === id)!

/** "Bb" as "B♭", "F#" as "F♯". */
export const spell = (name: string) =>
  name.replace(/^([A-G])#/, '$1♯').replace(/^([A-G])b/, '$1♭')

/** The accidentals of a key signature in written order: "F♯ C♯ G♯ D♯". */
export function keyAccidentals(key: MajorKey): string {
  const order = key.accidentals > 0 ? 'FCGDAEB' : 'BEADGCF'
  const mark = key.accidentals > 0 ? '♯' : '♭'
  return order
    .slice(0, Math.abs(key.accidentals))
    .split('')
    .map((l) => l + mark)
    .join(' ')
}

/** "4 flats", "1 sharp", "no sharps or flats" */
export function accidentalCount(key: MajorKey): string {
  const n = Math.abs(key.accidentals)
  if (n === 0) return 'no sharps or flats'
  return `${n} ${key.accidentals > 0 ? 'sharp' : 'flat'}${n === 1 ? '' : 's'}`
}

// the right key and three with a nearby number of accidentals, so the
// choices teach something
function keyChoices(answer: MajorKey, pool: MajorKey[], random: Random) {
  const nearby = pool
    .filter((k) => k.id !== answer.id)
    .sort(
      (a, b) =>
        Math.abs(a.accidentals - answer.accidentals) -
        Math.abs(b.accidentals - answer.accidentals),
    )
    .slice(0, 6)
  return shuffle(
    [answer, ...shuffle(nearby, random).slice(0, 3)].map((k) => k.id),
    random,
  )
}

// ---- chords ------------------------------------------------------------

export type Quality = 'major' | 'minor'

const PITCH: Record<string, number> = {
  C: 0,
  D: 2,
  E: 4,
  F: 5,
  G: 7,
  A: 9,
  B: 11,
}
// conventional spellings of the twelve roots for each quality
const ROOTS: Record<Quality, string[]> = {
  major: 'C Db D Eb E F F# G Ab A Bb B'.split(' '),
  minor: 'C C# D Eb E F F# G G# A Bb B'.split(' '),
}
const pitchClass = (name: string) =>
  (PITCH[name[0]!]! +
    (name.endsWith('#') ? 1 : name.length > 1 && name.endsWith('b') ? -1 : 0) +
    12) %
  12
const rootFor = (pc: number, quality: Quality) =>
  ROOTS[quality].find((r) => pitchClass(r) === (pc + 12) % 12)!

export const CHORDS = (['major', 'minor'] as Quality[]).flatMap((q) =>
  ROOTS[q].map((root) => `${root}:${q}`),
)

export function parseChord(id: string): { root: string; quality: Quality } {
  const [root, quality] = id.split(':') as [string, Quality]
  return { root, quality }
}

/** "C# minor" as "C♯ minor" */
export function chordName(id: string): string {
  const { root, quality } = parseChord(id)
  return `${spell(root)} ${quality}`
}

/** The triad's notes in root position from the root's octave 4, spelled by
 * letter: "A:major" is A4 C#5 E5. */
export function chordNotes(id: string): string[] {
  const { root, quality } = parseChord(id)
  const rootStep = step(`${root[0]}4`)
  const rootPc = pitchClass(root)
  return [0, quality === 'major' ? 4 : 3, 7].map((semis, i) => {
    const s = rootStep + i * 2
    const letter = LETTERS[s % 7]!
    let diff = (rootPc + semis - PITCH[letter]! + 12) % 12
    if (diff > 6) diff -= 12
    const accidental =
      diff === 0 ? '' : diff > 0 ? '#'.repeat(diff) : 'b'.repeat(-diff)
    return `${letter}${accidental}${Math.floor(s / 7)}`
  })
}

// the parallel, relative and one more triad sharing two notes with it
function chordChoices(id: string, random: Random) {
  const { root, quality } = parseChord(id)
  const pc = pitchClass(root)
  const others =
    quality === 'major'
      ? [
          `${rootFor(pc, 'minor')}:minor`,
          `${rootFor(pc + 9, 'minor')}:minor`,
          `${rootFor(pc + 4, 'minor')}:minor`,
        ]
      : [
          `${rootFor(pc, 'major')}:major`,
          `${rootFor(pc + 3, 'major')}:major`,
          `${rootFor(pc + 8, 'major')}:major`,
        ]
  return shuffle([id, ...others], random)
}

// ---- every drill -------------------------------------------------------

/** Everything a drill can ask, in its natural order (low to high, around the
 * circle of fifths, by root). */
export function drillItems(id: DrillId): string[] {
  if (id in NOTE_ITEMS) return NOTE_ITEMS[id as keyof typeof NOTE_ITEMS]
  if (id in KEY_POOLS)
    return KEY_POOLS[id as keyof typeof KEY_POOLS].map((k) => k.id)
  return CHORDS
}

export interface Question {
  item: string
  /** the answers offered, in button order */
  choices: string[]
}

/** A question about `item`: the seven letters for notes, four choices for
 * keys and chords. */
export function question(id: DrillId, item: string, random: Random): Question {
  const kind = drill(id)!.kind
  if (kind === 'notes') return { item, choices: [...LETTERS] }
  if (kind === 'keys')
    return {
      item,
      choices: keyChoices(
        majorKey(item),
        KEY_POOLS[id as keyof typeof KEY_POOLS],
        random,
      ),
    }
  return { item, choices: chordChoices(item, random) }
}

/** Whether an answer names the item. A note is answered by its letter or by
 * any key with that letter ("E3"); a black key never names a drill note.
 * An `exact` answer (a key played on a MIDI keyboard) must be the note's
 * own key. */
export function isRight(
  id: DrillId,
  item: string,
  answer: string,
  exact = false,
): boolean {
  if (drill(id)!.kind === 'notes')
    return exact
      ? answer === item
      : /^[A-G]\d*$/.test(answer) && answer[0] === item[0]
  return answer === item
}

/** An item as the results name it: "E2", "A♭ major", "C♯ minor". */
export function itemLabel(id: DrillId, item: string): string {
  const kind = drill(id)!.kind
  if (kind === 'notes') return item
  if (kind === 'keys') return `${spell(item)} major`
  return chordName(item)
}

/** An answer as its button reads: "E", "A♭", "C♯ minor". */
export function choiceLabel(id: DrillId, choice: string): string {
  const kind = drill(id)!.kind
  if (kind === 'notes') return choice
  if (kind === 'keys') return spell(choice)
  return chordName(choice)
}

/** The piano key of a MIDI pitch as the answer it gives: 64 is "E4", 61
 * "C#4" (middle C, 60, is C4). */
export function midiAnswer(pitch: number): string {
  const names = [
    'C',
    'C#',
    'D',
    'D#',
    'E',
    'F',
    'F#',
    'G',
    'G#',
    'A',
    'A#',
    'B',
  ]
  return `${names[pitch % 12]}${Math.floor(pitch / 12) - 1}`
}

/** The MIDI pitch of a note like "C#5" (middle C, "C4", is 60). */
export function notePitch(note: string): number {
  const [, letter, accidentals, octave] = note.match(/^([A-G])([#b]*)(-?\d+)$/)!
  const shift = [...accidentals!].reduce((n, a) => n + (a === '#' ? 1 : -1), 0)
  return (Number(octave) + 1) * 12 + PITCH[letter!]! + shift
}

/** The keys that sound an item: the note, or the chord's three notes; a key
 * signature has none. */
export function itemPitches(id: DrillId, item: string): number[] {
  const kind = drill(id)!.kind
  if (kind === 'notes') return [notePitch(item)]
  if (kind === 'chords') return chordNotes(item).map(notePitch)
  return []
}

/** The chord held keys make, any inversion and octave, keys doubled or
 * not; undefined unless they are exactly a major or minor triad. */
export function heldChord(pitches: Iterable<number>): string | undefined {
  const classes = new Set([...pitches].map((p) => p % 12))
  if (classes.size !== 3) return undefined
  return CHORDS.find((id) => {
    const notes = chordNotes(id).map((n) => notePitch(n) % 12)
    return notes.every((pc) => classes.has(pc))
  })
}

/** An item's short name on tiles: "E2", "A♭", "C♯ minor". */
export function shortLabel(id: DrillId, item: string): string {
  return drill(id)!.kind === 'keys' ? spell(item) : itemLabel(id, item)
}

/** What an item is: where the note sits, the key's accidentals, the chord's
 * notes ("first space", "4 flats", "A C♯ E"). */
export function itemDetail(id: DrillId, item: string): string {
  const kind = drill(id)!.kind
  if (kind === 'notes') return staffPlace(item, clefOf(id, item))
  if (kind === 'keys') return accidentalCount(majorKey(item))
  return chordNotes(item)
    .map((n) => spell(n.replace(/\d$/, '')))
    .join(' ')
}
