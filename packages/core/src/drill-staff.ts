// Drill staves as small MEI snippets for the notation renderer to engrave.
// Each note carries its state as its MEI type, which the engraving keeps as
// a class (`note current`), so the app colours notes with its own tokens.
import { chordNotes, clefOf, majorKey, type Clef, type DrillId } from './drills'
import {
  STAFF_NOTES,
  sheetClef,
  type StaffChoice,
} from './staff-notes'

/** A note's place in the note drill's row: the one asked, the ones answered
 * (right or wrong), and the ones still to come. */
export type NoteMark =
  | 'current'
  | 'right'
  | 'wrong'
  | 'next'
  | 'later'
  /** an empty place that keeps the others where they are */
  | 'none'
  /** in note ink, outside a game (thumbnails) */
  | 'plain'
  /** a hidden note that only marks where a note of the row sits */
  | 'slot'
  /** one of the learner's landmarks, in the accent (Notes on the staff) */
  | 'landmark'

export interface StaffNote {
  /** "E2" */
  item: string
  mark: NoteMark
}

const CLEF: Record<Clef, string> = {
  treble: 'clef.shape="G" clef.line="2"',
  bass: 'clef.shape="F" clef.line="4"',
}

const ACCID: Record<string, string> = { '#': 's', '##': 'ss', b: 'f', bb: 'ff' }

// "C#5" → pname, accid and octave attributes
function pitch(note: string): string {
  const m = note.match(/^([A-G])(#{1,2}|b{1,2})?(\d)$/)
  if (!m) throw new Error(`Not a note: ${note}`)
  const accid = m[2] ? ` accid="${ACCID[m[2]]}"` : ''
  return `pname="${m[1]!.toLowerCase()}" oct="${m[3]}"${accid}`
}

function mei(staffDefs: string, staves: string, right = 'invis'): string {
  return (
    '<mei xmlns="http://www.music-encoding.org/ns/mei" meiversion="5.0"><meiHead><fileDesc><titleStmt><title/></titleStmt><pubStmt/></fileDesc></meiHead><music><body><mdiv><score>' +
    `<scoreDef>${staffDefs}</scoreDef>` +
    `<section><measure right="${right}">${staves}</measure></section>` +
    '</score></mdiv></body></music></mei>'
  )
}

const staffDef = (n: number, clef: Clef, extra = '') =>
  `<staffDef n="${n}" lines="5" ${CLEF[clef]}${extra}/>`

/** The note drill's row of quarter notes, the n-th note with xml:id "n<n>".
 * The mixed drill writes a grand staff, each note on its own clef's staff;
 * `stems: false` draws noteheads only and sets the grand staff's staves
 * close together (thumbnails); `wide` puts an eighth's room between the
 * notes (wide game staves); `dur` is the notes' value (4: quarters). */
export function notesMei(
  id: DrillId,
  notes: StaffNote[],
  { stems = true, wide = false, dur = 4 } = {},
): string {
  const stem = stems ? '' : ' stem.visible="false"'
  const gap = wide ? '<space dur="8"/>' : ''
  const note = (n: StaffNote, i: number) =>
    (n.mark === 'none'
      ? `<space dur="${dur}"/>`
      : `<note xml:id="n${i}" type="${n.mark}" dur="${dur}" ${pitch(n.item)}${stem}/>`) +
    gap
  if (id !== 'notes-mixed') {
    const clef = clefOf(id, notes[0]?.item ?? 'C4')
    return mei(
      `<staffGrp>${staffDef(1, clef)}</staffGrp>`,
      `<staff n="1"><layer n="1">${notes.map(note).join('')}</layer></staff>`,
    )
  }
  const layer = (clef: Clef) =>
    notes
      .map((n, i) =>
        clefOf(id, n.item) === clef || n.mark === 'none'
          ? note(n, i)
          : `<space dur="${dur}"/>${gap}`,
      )
      .join('')
  return mei(
    `<staffGrp symbol="brace" bar.thru="true">${staffDef(1, 'treble')}${staffDef(2, 'bass', stems ? '' : ' spacing="2vu"')}</staffGrp>`,
    `<staff n="1"><layer n="1">${layer('treble')}</layer></staff>` +
      `<staff n="2"><layer n="1">${layer('bass')}</layer></staff>`,
  )
}

// a note on the middle line of its staff: no ledger lines
const MIDDLE: Record<Clef, string> = { treble: 'B4', bass: 'D3' }

/** The moving note drill's staff: `count` hidden slot notes ("n0"…), so
 * the engraving says where each place of the row is. Slot 1 is the
 * question line. */
export function slotsMei(id: DrillId, count: number, { wide = false } = {}) {
  const item = MIDDLE[id === 'notes-bass' ? 'bass' : 'treble']
  return notesMei(
    id,
    Array.from({ length: count }, () => ({ item, mark: 'slot' as const })),
    { wide },
  )
}

/** One note of the moving row ("n0") on its staff, without staff lines,
 * clefs, and on the grand staff the brace and the line joining the staves,
 * so it can be laid over the staff of slotsMei at the same height and moved
 * along it. */
export function movingNoteMei(id: DrillId, item: string): string {
  return notesMei(id, [{ item, mark: 'current' }])
    .replace('<scoreDef>', '<scoreDef system.leftline="false">')
    .replace(' symbol="brace"', '')
    .replace(
      /<staffDef /g,
      '<staffDef lines.visible="false" clef.visible="false" ',
    )
}

/** A treble staff with the key signature of a major key and nothing else;
 * `short` leaves little staff after it (thumbnails). */
export function keySignatureMei(keyId: string, { short = false } = {}): string {
  return mei(
    `<staffGrp>${staffDef(1, 'treble', keysig(keyId))}</staffGrp>`,
    `<staff n="1"><layer n="1"><space dur="${short ? 4 : 1}"/></layer></staff>`,
    'single',
  )
}

// a major key's signature as a staffDef attribute
function keysig(keyId: string): string {
  const n = majorKey(keyId).accidentals
  return ` keysig="${n === 0 ? '0' : `${Math.abs(n)}${n > 0 ? 's' : 'f'}`}"`
}

/** A grand staff (brace, treble and bass) set close together, with the key
 * signature of a major key and empty staff after it, longer than a
 * thumbnail shows. */
export function grandStaffKeyMei(keyId: string): string {
  const empty = `<layer n="1">${'<space dur="1"/>'.repeat(4)}</layer>`
  return mei(
    `<staffGrp symbol="brace" bar.thru="true">${staffDef(1, 'treble', keysig(keyId))}${staffDef(2, 'bass', `${keysig(keyId)} spacing="7vu"`)}</staffGrp>`,
    `<staff n="1">${empty}</staff><staff n="2">${empty}</staff>`,
  )
}

/** A triad as one whole-note chord on a treble staff, with room after it,
 * or (`centred`) in the middle of its bar, the clef included. */
export function chordMei(chordId: string, { centred = false } = {}): string {
  const notes = chordNotes(chordId)
    .map((n) => `<note ${pitch(n)}/>`)
    .join('')
  const chord = `<chord dur="1">${notes}</chord>`
  // spaces measured from Verovio's spacing: a half before and a quarter
  // after put the chord's middle at the bar's middle
  const layer = centred
    ? `<space dur="2"/>${chord}<space dur="4"/>`
    : `${chord}<space dur="1"/>`
  return mei(
    `<staffGrp>${staffDef(1, 'treble')}</staffGrp>`,
    `<staff n="1"><layer n="1">${layer}</layer></staff>`,
    'single',
  )
}

// the notes each note drill's card shows: a few steps across the staff
const CARD_NOTES: Record<string, string[]> = {
  'notes-treble': ['E4', 'G4', 'F4', 'B4', 'A4', 'D5', 'C5'],
  'notes-bass': ['B2', 'G2', 'E2', 'A2', 'D3', 'F2', 'C3'],
  'notes-mixed': ['E5', 'G3', 'A4', 'C3', 'F5', 'E2', 'B4'],
}
const CARD_KEYS: Record<string, string> = {
  'keys-sharps': 'A',
  'keys-flats': 'Eb',
  'keys-mixed': 'D',
}

/** The staff on a drill's card on the Exercises screen; `notes` shortens
 * the note drills' row for small thumbnails. */
export function drillCardMei(id: DrillId, { notes = 7 } = {}): string {
  if (id in CARD_NOTES)
    return notesMei(
      id,
      CARD_NOTES[id]!.slice(0, notes).map((item) => ({ item, mark: 'plain' })),
      // spread like the game's row, so the staff runs across the card
      { stems: false, wide: true },
    )
  if (id in CARD_KEYS) return grandStaffKeyMei(CARD_KEYS[id]!)
  return chordMei('C:major')
}

/** A flash card's notation: a key signature alone on the grand staff, or
 * one whole note on the drill's staff with room either side. */
export function flashCardMei(id: DrillId, item: string): string {
  if (id.startsWith('keys')) return grandStaffKeyMei(item)
  return notesMei(
    id,
    [
      { item, mark: 'none' },
      { item, mark: 'plain' },
      { item, mark: 'none' },
    ],
    { dur: 1 },
  )
}

/** The staff of a missed item on the results screen. */
export function itemMei(id: DrillId, item: string): string {
  if (id.startsWith('notes'))
    return notesMei(
      id,
      // empty room after the note keeps its staff as wide as a key's
      [
        { item, mark: 'plain' },
        { item, mark: 'none' },
      ],
      { stems: false },
    )
  if (id.startsWith('keys')) return keySignatureMei(item, { short: true })
  return chordMei(item)
}

/** The chords and scales sheet's treble staff: a chord as the block chord
 * (a quarter, its notes "b0"…) then, after a barline, broken into beamed
 * eighths ("n0"…); a scale as a run of quarter notes ("n0"…). */
export function chartStaffMei(notes: string[], scale: boolean): string {
  const note = (n: string, i: number, dur: number) =>
    `<note xml:id="n${i}" type="plain" dur="${dur}" ${pitch(n)}/>`
  const staff = (layer: string) =>
    `<staff n="1"><layer n="1">${layer}</layer></staff>`
  const def = `<staffGrp>${staffDef(1, 'treble')}</staffGrp>`
  if (scale) return mei(def, staff(notes.map((n, i) => note(n, i, 4)).join('')))
  const block = notes
    .map((n, i) => `<note xml:id="b${i}" type="plain" ${pitch(n)}/>`)
    .join('')
  return mei(
    def,
    staff(`<chord dur="4">${block}</chord>`) +
      `</measure><measure right="invis">` +
      staff(`<beam>${notes.map((n, i) => note(n, i, 8)).join('')}</beam>`),
    'single',
  )
}

/** How far apart the chart's notes are at each length, in staff spaces. */
export const NOTE_STEP = { 1: 7.1, 2: 4.67, 4: 3.06, 8: 2.2 }

/** The Notes on the staff chart: `notes` in order, the n-th with xml:id
 * "n<n>", landmarks marked; on the grand staff each note on its own clef's
 * staff, the staves two spaces apart, so middle C's line is halfway and the
 * notes climb without a gap. All are open heads; the app draws filled and
 * lettered ones in their place. `dur` is how close they are: the engraving
 * spaces notes by their length (NOTE_STEP). */
export function staffChartMei(
  staff: StaffChoice,
  landmarks: string[],
  notes = STAFF_NOTES[staff],
  dur: 1 | 2 | 4 | 8 = 2,
): string {
  const layer = (clef: Clef) =>
    notes
      .map((n, i) =>
        sheetClef(staff, n) === clef
          ? `<note xml:id="n${i}" type="${landmarks.includes(n) ? 'landmark' : 'plain'}" dur="${dur}" head.shape="whole" stem.visible="false" ${pitch(n)}/>`
          : `<space dur="${dur}"/>`,
      )
      .join('')
  const staves: Clef[] = staff === 'both' ? ['treble', 'bass'] : [staff]
  return mei(
    `<staffGrp${staff === 'both' ? ' bar.thru="true"' : ''}>${staves.map((c, i) => staffDef(i + 1, c, i ? ' spacing="4vu"' : '')).join('')}</staffGrp>`,
    staves
      .map(
        (c, i) =>
          `<staff n="${i + 1}"><layer n="1">${layer(c)}</layer></staff>`,
      )
      .join(''),
  )
}
