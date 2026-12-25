// A piece written from nothing, and the music outside the editor without
// the empty measures a new piece starts with.
import { trimTrailingRests } from './fill'
import { TICKS } from './model'
import { readMusicXml } from './musicxml-read'
import { writeMusicXml } from './musicxml-write'

/** A new piece starts with this many measures (DESIGN.md, New piece). */
export const NEW_MEASURES = 32

export interface NewScore {
  title: string
  composer: string
  /** the key signature: sharps (positive) or flats (negative) */
  fifths: number
  mode: 'major' | 'minor'
  beats: number
  beatType: number
  /** quarter notes a minute */
  tempo: number
  staves: 1 | 2
  /** a one-beat measure before beat 1 */
  pickup: boolean
}

const escape = (s: string) =>
  s.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;')

/** The MusicXML of a new piece: NEW_MEASURES empty measures (after the
 * pickup, when it has one), a grand staff or one treble staff. */
export function newScoreXml(s: NewScore): string {
  const bar = (s.beats * 4 * TICKS) / s.beatType
  const beat = (4 * TICKS) / s.beatType
  const rests = (ticks: number, whole: boolean) =>
    Array.from({ length: s.staves }, (_, i) => {
      const staff = s.staves > 1 ? `<staff>${i + 1}</staff>` : ''
      const rest = whole
        ? `<note><rest measure="yes"/><duration>${ticks}</duration><voice>${i * 4 + 1}</voice>${staff}</note>`
        : `<note><rest/><duration>${ticks}</duration><voice>${i * 4 + 1}</voice><type>${BEAT_TYPES[s.beatType] ?? 'quarter'}</type>${staff}</note>`
      return i ? `<backup><duration>${ticks}</duration></backup>${rest}` : rest
    }).join('')
  const clefs =
    s.staves > 1
      ? '<staves>2</staves><clef number="1"><sign>G</sign><line>2</line></clef><clef number="2"><sign>F</sign><line>4</line></clef>'
      : '<clef><sign>G</sign><line>2</line></clef>'
  const attributes = `<attributes><divisions>${TICKS}</divisions><key><fifths>${s.fifths}</fifths><mode>${s.mode}</mode></key><time><beats>${s.beats}</beats><beat-type>${s.beatType}</beat-type></time>${clefs}</attributes><direction placement="above"><direction-type><metronome><beat-unit>quarter</beat-unit><per-minute>${s.tempo}</per-minute></metronome></direction-type><sound tempo="${s.tempo}"/></direction>`
  const measures: string[] = []
  if (s.pickup)
    measures.push(
      `<measure number="0" implicit="yes">${attributes}${rests(beat, false)}</measure>`,
    )
  for (let n = 1; n <= NEW_MEASURES; n++) {
    const first = n === 1 && !s.pickup ? attributes : ''
    const end =
      n === NEW_MEASURES
        ? '<barline location="right"><bar-style>light-heavy</bar-style></barline>'
        : ''
    measures.push(
      `<measure number="${n}">${first}${rests(bar, true)}${end}</measure>`,
    )
  }
  const composer = s.composer.trim()
    ? `<identification><creator type="composer">${escape(s.composer.trim())}</creator></identification>`
    : ''
  return `<?xml version="1.0" encoding="UTF-8"?><score-partwise version="4.0"><work><work-title>${escape(s.title.trim())}</work-title></work>${composer}<part-list><score-part id="P1"><part-name>Piano</part-name></score-part></part-list><part id="P1">${measures.join('')}</part></score-partwise>`
}

const BEAT_TYPES: Record<number, string> = {
  1: 'whole',
  2: 'half',
  4: 'quarter',
  8: 'eighth',
  16: '16th',
}

/** A piece's MusicXML without the measures at its end that hold only
 * rests, as it is practised and exported; undefined when it has none to
 * drop. */
export function trimmedMusicXml(xml: string): string | undefined {
  // most pieces end with notes: their last measures say so without
  // reading the whole score
  const sounds = [...xml.matchAll(/<part\s[\s\S]*?<\/part>/g)].some(([part]) => {
    const last = [...part.matchAll(/<measure[\s>]/g)].at(-1)?.index ?? 0
    return /<(pitch|unpitched)\b/.test(part.slice(last))
  })
  if (sounds) return undefined
  const score = readMusicXml(xml)
  const trimmed = trimTrailingRests(score)
  return trimmed === score ? undefined : writeMusicXml(trimmed)
}
