// The Notes on the staff sheet (FEATURES.md › Notes on the staff): every
// natural note of a staff's range, and the learner's landmark notes, kept
// for the treble and the bass staff on the device and shared by the grand
// staff. Flash cards read the landmarks for their backs.
import { noteRange, step, type Clef, type DrillId } from './drills'
import type { Preferences } from './ports/preferences'
import { DEFAULT_PREFERENCES } from './preferences'

/** The sheet's staves: treble, bass, or both as the grand staff. */
export type StaffChoice = 'treble' | 'bass' | 'both'
/** How the sheet draws its notes: open ovals, or filled heads with stems. */
export type NoteLook = 'whole' | 'quarter'
/** Which notes the sheet names. */
export type NamedNotes = 'all' | 'landmarks' | 'none'
/** Where it writes the names: a row under them, or a letter in
 * each head. */
export type NamePlace = 'under' | 'inside'

/** The notes on the sheet, low to high: two octaves on each staff,
 * from middle C out to the second ledger line. The grand staff shares middle
 * C. */
export const STAFF_NOTES: Record<StaffChoice, string[]> = {
  treble: noteRange('C4', 'C6'),
  bass: noteRange('C2', 'C4'),
  both: noteRange('C2', 'C6'),
}

/** A staff's notes at most `reach` notes from middle C. */
export const notesWithin = (staff: StaffChoice, reach: number) =>
  STAFF_NOTES[staff].filter((n) => Math.abs(step(n) - step('C4')) <= reach)

/** The staff a note drill reads (its sheet and its landmarks); none for
 * other drills or anything else. */
export function drillStaff(id: string): StaffChoice | undefined {
  if (id === 'notes-treble') return 'treble'
  if (id === 'notes-bass') return 'bass'
  if (id === 'notes-mixed') return 'both'
  return undefined
}

/** The staff a note of the sheet is written on: middle C and up in the
 * treble on the grand staff. */
export function sheetClef(staff: StaffChoice, note: string): Clef {
  if (staff !== 'both') return staff
  return step(note) >= step('C4') ? 'treble' : 'bass'
}

/** A note's place on its staff, in steps up from the bottom line: 4 is the
 * middle line. */
export const staffStep = (staff: StaffChoice, note: string) =>
  step(note) - step(sheetClef(staff, note) === 'treble' ? 'E4' : 'G2')

/** The letters on the lines and in the spaces, bottom to top. */
export const LINES_AND_SPACES: Record<Clef, { lines: string; spaces: string }> =
  {
    treble: { lines: 'E G B D F', spaces: 'F A C E' },
    bass: { lines: 'G B D F A', spaces: 'A C E G' },
  }

const KEY = {
  treble: 'landmarksTreble',
  bass: 'landmarksBass',
} as const

// a sheet's notes kept in the treble or the bass staff's set, each looked
// up in the set of the staff it is drawn on; low to high
const kept = (staff: StaffChoice, set: (clef: Clef) => string) =>
  STAFF_NOTES[staff].filter((n) =>
    set(sheetClef(staff, n)).split(',').includes(n),
  )

/** The learner's landmarks on a staff, low to high: the defaults (middle C,
 * treble G, bass F, as the staff has them) until they choose their own.
 * Notes the staff doesn't have are left out. Both has none of its own: it
 * shows the treble staff's landmarks on its treble staff and the bass
 * staff's on its bass staff. */
export const landmarks = (preferences: Preferences, staff: StaffChoice) =>
  kept(staff, (clef) => preferences.get(KEY[clef]))

/** Keeps the landmarks chosen on a staff; on Both, each note goes to the
 * treble or the bass staff's landmarks, by the staff it is drawn on, and
 * the notes Both doesn't draw on that staff keep their place. */
export function setLandmarks(
  preferences: Preferences,
  staff: StaffChoice,
  notes: string[],
) {
  const chosen = new Set(notes)
  for (const clef of staff === 'both' ? (['treble', 'bass'] as const) : [staff]) {
    const shown = STAFF_NOTES[staff].filter((n) => sheetClef(staff, n) === clef)
    const next = new Set([
      ...preferences
        .get(KEY[clef])
        .split(',')
        .filter((n) => !shown.includes(n)),
      ...shown.filter((n) => chosen.has(n)),
    ])
    preferences.set(
      KEY[clef],
      STAFF_NOTES[clef].filter((n) => next.has(n)).join(','),
    )
  }
}

/** The landmarks a staff starts with: middle C and treble G on the treble
 * staff, bass F and middle C on the bass staff, bass F, middle C and
 * treble G on both. */
export const defaultLandmarks = (staff: StaffChoice) =>
  kept(staff, (clef) => DEFAULT_PREFERENCES[KEY[clef]])

/** Whether a note drill's note is one of the learner's landmarks (the back
 * of a flash card says "Your landmark"). */
export function isLandmark(
  preferences: Preferences,
  id: DrillId,
  note: string,
): boolean {
  const staff = drillStaff(id)
  return !!staff && landmarks(preferences, staff).includes(note)
}

const NAMED: Record<string, string> = {
  C4: 'middle C',
  G4: 'treble G',
  F3: 'bass F',
}

/** A landmark's caption under its name: "middle C", "treble G", "bass F",
 * or "landmark" for one the learner chose. */
export const landmarkCaption = (note: string) => NAMED[note] ?? 'landmark'

/** The landmarks as the line under the chart says them: "middle C,
 * treble G, E5"; "none" without any. */
export function landmarksLine(notes: string[]): string {
  return notes.map((n) => NAMED[n] ?? n).join(', ') || 'none'
}
