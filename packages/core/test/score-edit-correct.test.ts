import { describe, expect, it } from 'vitest'
import {
  correctKey,
  correctTempo,
  corrected,
  measuresThrownOff,
  readMusicXml,
  writeMusicXml,
  type CorrectKey,
} from '../src/score-edit'
import { scoreFacts } from '../src'

const G: CorrectKey = { fifths: 1, mode: 'major' }
const F: CorrectKey = { fifths: -1, mode: 'major' }

interface N {
  /** "F5", "F#5" (sounds sharp), "F#5!" (with the sharp printed), "Fn5!" */
  p: string
  chord?: boolean
  grace?: boolean
  staff?: number
  tie?: ('start' | 'stop')[]
}
const PRINTED: Record<string, string> = { '#': 'sharp', b: 'flat', n: 'natural' }
/** A note: quarters, voice 1 on staff 1 and 5 on staff 2. */
function note(n: string | N): string {
  const { p, chord, grace, staff = 1, tie = [] } = typeof n === 'string' ? { p: n } : n
  const [, step, acc, octave, printed] = /^([A-G])([#bn]?)(\d)(!?)$/.exec(p)!
  const alter = { '#': 1, b: -1 }[acc!]
  return (
    `<note>${grace ? '<grace/>' : ''}${chord ? '<chord/>' : ''}<pitch><step>${step}</step>${alter ? `<alter>${alter}</alter>` : ''}<octave>${octave}</octave></pitch>` +
    `${grace ? '' : '<duration>1</duration>'}${tie.map((t) => `<tie type="${t}"/>`).join('')}<voice>${staff * 4 - 3}</voice><type>quarter</type>` +
    `${printed ? `<accidental>${PRINTED[acc!]}</accidental>` : ''}<staff>${staff}</staff></note>`
  )
}
const key = (fifths: number, mode?: string, number?: number) =>
  `<attributes><key${number ? ` number="${number}"` : ''}><fifths>${fifths}</fifths>${mode ? `<mode>${mode}</mode>` : ''}</key></attributes>`
const back = (n: number) => `<backup><duration>${n}</duration></backup>`
const shift = (type: string, staff = 1, size = 8) =>
  `<direction><direction-type><octave-shift type="${type}" size="${size}"/></direction-type><staff>${staff}</staff></direction>`
const partXml = (measures: string[], fifths: number, id = 'P1', extra = '') =>
  `<part id="${id}">${measures
    .map(
      (m, i) =>
        `<measure number="${i + 1}">${i ? '' : `<attributes><divisions>1</divisions><key><fifths>${fifths}</fifths></key><time><beats>4</beats><beat-type>4</beat-type></time><staves>2</staves>${extra}</attributes>`}${m}</measure>`,
    )
    .join('')}</part>`
const score = (measures: string[], fifths = 0) =>
  readMusicXml(
    `<score-partwise><part-list><score-part id="P1"><part-name/></score-part></part-list>${partXml(measures, fifths)}</score-partwise>`,
  )
const line = (...notes: (string | N)[]) => notes.map(note).join('')

/** Every note as it sounds and is printed: "F#5", "F#5!" */
const read = (s: ReturnType<typeof readMusicXml>, part = 0) =>
  s.parts[part]!.measures.map((m) =>
    m.voices
      .flatMap((v) => v.events.flatMap((e) => e.notes))
      .flatMap((n) => {
        if (!n.pitch) return []
        const { step, alter = 0, octave } = n.pitch
        const acc = n.accidental?.children[0]
        const sign = alter === 1 ? '#' : alter === -1 ? 'b' : acc === 'natural' ? 'n' : ''
        return [`${step}${sign}${octave}${acc ? '!' : ''}`]
      })
      .join(' '),
  )

describe('correctKey: the notes stay on the staff and sound as the right key says', () => {
  it('sharps: a misread C major becomes G major', () => {
    const s = correctKey(score([line('F5', 'G5', 'C5', 'F4')]), G)
    expect(read(s)).toEqual(['F#5 G5 C5 F#4'])
    expect(scoreFacts(writeMusicXml(s)).key).toBe('G major')
  })

  it('flats, and from one side of the circle to the other', () => {
    expect(read(correctKey(score([line('B4', 'E5', 'A4')]), { fifths: -2 }))).toEqual(['Bb4 Eb5 A4'])
    expect(read(correctKey(score([line('Bb4', 'F5', 'C5')], -1), { fifths: 2 }))).toEqual(['B4 F#5 C#5'])
  })

  it('drops alterations the wrong key gave: <alter> without <accidental>', () => {
    expect(read(correctKey(score([line('F#5', 'C#5', 'G5')], 2), { fifths: 0 }))).toEqual(['F5 C5 G5'])
  })

  it('keeps notes with an accidental of their own, and what it carries to in the measure', () => {
    const s = correctKey(
      score([line('F5', 'Fn5!', 'F5', 'F4'), line('F5', 'F#5!', 'F#5', 'Bb4!')]),
      G,
    )
    expect(read(s)).toEqual(['F#5 Fn5! F5 F#4', 'F#5 F#5! F#5 Bb4!'])
  })

  it('an accidental ends at the barline', () => {
    expect(read(correctKey(score([line('Bn4!', 'B4'), line('B4')]), F))).toEqual(['Bn4! B4', 'Bb4'])
  })

  it('a tie holds its accidental over the barline, and only for the tied note', () => {
    const s = correctKey(
      score([
        line({ p: 'Fn5!', tie: ['start'] }),
        line({ p: 'F5', tie: ['stop', 'start'] }),
        line({ p: 'F5', tie: ['stop'] }, 'F5'),
      ]),
      G,
    )
    expect(read(s)).toEqual(['Fn5!', 'F5', 'F5 F#5'])
  })

  it('both ends of a plain tie take the key', () => {
    const s = correctKey(score([line({ p: 'F5', tie: ['start'] }), line({ p: 'F5', tie: ['stop'] })]), G)
    expect(read(s)).toEqual(['F#5', 'F#5'])
  })

  it('a tie into the next key keeps its sound there', () => {
    const s = correctKey(
      score([line({ p: 'F5', tie: ['start'] }), key(-3) + line({ p: 'F5', tie: ['stop'] }, 'F5')]),
      G,
    )
    expect(read(s)).toEqual(['F#5', 'F#5 F5'])
  })

  it('grace notes and chords', () => {
    const s = correctKey(
      score([line({ p: 'F5', grace: true }, 'D4', { p: 'F4', chord: true }, { p: 'Fn5!', grace: true }, 'F5')]),
      G,
    )
    expect(read(s)).toEqual(['F#5 D4 F#4 Fn5! F5'])
  })

  it('both staves, an accidental holding on its own staff only', () => {
    const s = correctKey(
      score([line('Fn4!', 'F4') + back(2) + line({ p: 'F4', staff: 2 }, { p: 'F3', staff: 2 })]),
      G,
    )
    expect(read(s)).toEqual(['Fn4! F4 F#4 F#3'])
  })

  it('an accidental reaches a second voice later in the measure, not before it', () => {
    const second = note('F5') + note('F5') + note('F5')
    const s = correctKey(
      score([line('G5', 'Fn5!') + back(2) + second.replaceAll('<voice>1<', '<voice>2<')]),
      G,
    )
    expect(read(s)).toEqual(['G5 Fn5! F#5 F5 F5'])
  })

  it('under an octave line an accidental holds for the place written, not the pitch', () => {
    // F6 under 8va is written on the F5 line: its ♮ holds for the F5 after
    // the line, and not for an F6 written there
    const s = correctKey(
      score([shift('down') + line('Fn6!', 'F6') + shift('stop') + line('F5', 'F6')]),
      G,
    )
    expect(read(s)).toEqual(['Fn6! F6 F5 F#6'])
    const low = correctKey(score([shift('up', 1, 15) + line('Fn2!') + shift('stop') + line('F4', 'F2')]), G)
    expect(read(low)).toEqual(['Fn2! F4 F#2'])
  })

  it('an octave line goes on over the barline', () => {
    const s = correctKey(
      score([shift('down') + line('F6'), line('Fn6!') + shift('stop') + line('F5')]),
      G,
    )
    expect(read(s)).toEqual(['F#6', 'Fn6! F5'])
  })

  it('stops at the next key change, and leaves the music after it alone', () => {
    const before = score([line('F5'), key(-3) + line('F5', 'Bb4', 'B4', 'F#5')])
    const s = correctKey(before, G)
    expect(read(s)).toEqual(['F#5', 'F5 Bb4 B4 F#5'])
    expect(s.parts[0]!.measures[1]).toBe(before.parts[0]!.measures[1])
  })

  it('stops at a key change inside a measure', () => {
    const s = correctKey(score([line('F5', 'F4') + key(-3) + line('F3', 'Eb5')]), G)
    expect(read(s)).toEqual(['F#5 F#4 F3 Eb5'])
  })

  it('goes on through the same signature stated again', () => {
    const s = correctKey(score([line('F5'), key(0) + line('F5'), key(1) + line('F#5')]), G)
    expect(read(s)).toEqual(['F#5', 'F#5', 'F#5'])
    expect(writeMusicXml(s).match(/<fifths>-?\d+/g)).toEqual(['<fifths>1', '<fifths>1', '<fifths>1'])
  })

  it('a key change on one staff ends the correction there only', () => {
    const second = (p: string) => back(1) + line({ p, staff: 2 })
    const s = correctKey(score([line('F5') + second('F3'), key(0, 'major', 1) + key(-1, 'major', 2) + line('F5') + second('F3')]), G)
    expect(read(s)).toEqual(['F#5 F#3', 'F#5 F3'])
  })

  it('keeps a pitch the file alters without printing it, and shows it where the key would hide it', () => {
    // sharp in the right key: nothing to print; natural after it: a ♮
    expect(read(correctKey(score([line('F#5', 'F#5', 'F5')]), G))).toEqual(['F#5 F#5 Fn5!'])
    // still outside the key: its accidental is printed
    expect(read(correctKey(score([line('Bb4', 'Bb4'), line('B4')]), G))).toEqual(['Bb4! Bb4', 'B4'])
  })

  it('only the mode differs: no note changes', () => {
    const before = score([line('F#5', 'Fn5!'), line('F#5')], 1)
    const s = correctKey(before, { fifths: 1, mode: 'minor' })
    expect(read(s)).toEqual(read(before))
    expect(s.parts[0]!.measures[1]).toBe(before.parts[0]!.measures[1])
    expect(scoreFacts(writeMusicXml(s)).key).toBe('E minor')
  })

  it('correcting back gives the score as it was', () => {
    const before = score([line('F5', 'Fn5!', 'F5'), line({ p: 'F#5!', tie: ['start'] }), line({ p: 'F#5', tie: ['stop'] }, 'B4')])
    expect(read(correctKey(correctKey(before, { fifths: 4 }), { fifths: 0 }))).toEqual(read(before))
  })

  it('corrects every part, a transposing one by as much', () => {
    const list = '<part-list><score-part id="P1"><part-name/></score-part><score-part id="P2"><part-name/></score-part></part-list>'
    const transpose = '<transpose><diatonic>-1</diatonic><chromatic>-2</chromatic></transpose>'
    const s = readMusicXml(
      `<score-partwise>${list}${partXml([line('F5')], 0)}${partXml([line('F#5', 'G5')], 2, 'P2', transpose)}</score-partwise>`,
    )
    const out = correctKey(s, G)
    expect([read(out), read(out, 1)]).toEqual([['F#5'], ['F#5 G#5']])
    expect(writeMusicXml(out).match(/<fifths>\d/g)).toEqual(['<fifths>1', '<fifths>3'])
  })
})

describe('correctTempo', () => {
  const mark = (xml: string) => score([xml + line('C5')])
  const facts = (s: ReturnType<typeof readMusicXml>) => scoreFacts(writeMusicXml(s)).tempo

  it('keeps the words and the beat unit marked', () => {
    const s = correctTempo(
      mark(
        '<direction><direction-type><words>Andante</words></direction-type><direction-type><metronome><beat-unit>quarter</beat-unit><beat-unit-dot/><per-minute>60</per-minute></metronome></direction-type><sound tempo="90"/></direction>',
      ),
      66 * 1.5,
    )
    const xml = writeMusicXml(s)
    expect(facts(s)).toEqual({ bpm: 66, quarters: 1.5 })
    expect(xml).toContain('Andante')
    expect(xml).toContain('tempo="99"')
    expect(xml.match(/<per-minute>/g)).toHaveLength(1)
  })

  it('corrects a tempo that is only a sound, and marks one where there is none', () => {
    const sound = correctTempo(mark('<sound tempo="120"/>'), 80)
    expect(facts(sound)).toEqual({ bpm: 80, quarters: 1 })
    expect(writeMusicXml(sound)).not.toContain('tempo="120"')
    expect(facts(correctTempo(mark(''), 72))).toEqual({ bpm: 72, quarters: 1 })
  })
})

it('counts the measures a corrected time throws off, not those off before', () => {
  const s = score([line('C5', 'C5', 'C5', 'C5'), line('C5', 'C5', 'C5'), line('C5', 'C5', 'C5', 'C5', 'C5')])
  // the second is short of 4/4 and full in 3/4; the third fits neither
  expect(measuresThrownOff(s, corrected(s, { time: [3, 4] }))).toBe(1)
  expect(measuresThrownOff(s, corrected(s, { time: [5, 4] }))).toBe(0)
})
