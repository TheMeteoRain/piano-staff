import { describe, expect, it } from 'vitest'
import {
  TICKS,
  addLine,
  addNote,
  addSlur,
  addText,
  readMusicXml,
  setDynamic,
  setHairpin,
  startCaret,
  toggleArticulation,
  toggleNoteMark,
  type EditScore,
  type Range,
} from '@piano-staff/core/score-edit'
import { idsOf, matchMarks, type DrawnMark } from './mark-hits'

const Q = TICKS

function tune(): EditScore {
  const rest = (staff: number) =>
    `<note><rest measure="yes"/><duration>8</duration><voice>${staff === 1 ? 1 : 5}</voice><staff>${staff}</staff></note>`
  const measures = [0, 1, 2].map(
    (i) =>
      `<measure number="${i + 1}" id="m${i + 1}">${
        i === 0
          ? '<attributes><divisions>2</divisions><time><beats>4</beats><beat-type>4</beat-type></time><staves>2</staves><clef number="1"><sign>G</sign><line>2</line></clef><clef number="2"><sign>F</sign><line>4</line></clef></attributes>'
          : ''
      }${rest(1)}<backup><duration>8</duration></backup>${rest(2)}</measure>`,
  )
  let s = readMusicXml(
    `<score-partwise version="4.0"><part-list><score-part id="P1"><part-name>Piano</part-name></score-part></part-list><part id="P1">${measures.join('')}</part></score-partwise>`,
  )
  let c = startCaret()
  for (const step of 'CDEFGABC') {
    const r = addNote(s, c, [{ step: step as 'C', octave: 5 }], { type: 'quarter', dots: 0 })
    s = r.score
    c = { ...r.caret, selected: undefined }
  }
  return s
}

const m1: Range = { part: 0, from: 0, to: 0, staves: [1] }
const note = (s: EditScore, m: number, i: number) =>
  s.parts[0]!.measures[m]!.voices[0]!.events[i]!.notes[0]!.id

describe('the mark hit map', () => {
  it('finds directions by measure, staff and beat, and marks on notes by their note', () => {
    let s = tune()
    s = setDynamic(s, m1, 'mf')
    s = setDynamic(s, m1, 'p', 2 * Q)
    s = setHairpin(s, { ...m1, to: 1 }, 'crescendo')
    s = addSlur(s, { ...m1, to: 1 })
    s = toggleArticulation(s, m1, 'staccato')
    s = addLine(s, { ...m1, to: 1, staves: [2] }, 'pedal')
    s = addLine(s, m1, '8va')
    s = addText(s, { part: 0, measure: 1, tick: Q, staff: 1 }, 'dolce')
    s = toggleNoteMark(s, { caret: { ...startCaret(), selected: { measure: 1, tick: 0 } } }, {
      group: 'technical',
      name: 'fingering',
      text: '2',
    })
    const n1 = note(s, 0, 0)
    // in the engraving's order, which is not the model's
    const drawn: DrawnMark[] = [
      { id: 'd2', cls: 'dynam', bar: 'm1', staff: 1, tstamp: 3 },
      { id: 'd1', cls: 'dynam', bar: 'm1', staff: 1, tstamp: 1 },
      { id: 'h', cls: 'hairpin', bar: 'm1', staff: 1, tstamp: 1 },
      { id: 's', cls: 'slur', bar: 'm1', startid: n1 },
      { id: 'a2', cls: 'artic', bar: 'm1', artic: 'stacc', note: note(s, 0, 1) },
      { id: 'pd', cls: 'pedal', bar: 'm1', staff: 2, tstamp: 1, dir: 'down' },
      { id: 'pu', cls: 'pedal', bar: 'm2', staff: 2, tstamp: 4.9, dir: 'up' },
      { id: 'o', cls: 'octave', bar: 'm1', staff: 1 },
      { id: 't', cls: 'dir', bar: 'm2', staff: 1, tstamp: 2 },
      { id: 'f', cls: 'fing', bar: 'm2', startid: note(s, 1, 0) },
      // a mark the model doesn't have
      { id: 'x', cls: 'dynam', bar: 'm3', staff: 1, tstamp: 1 },
    ]
    const map = matchMarks(s, drawn)
    const at = (id: string) => map.get(id)
    expect(at('d1')).toMatchObject({ family: 'dynamic', symbol: 'mf', tick: 0 })
    expect(at('d2')).toMatchObject({ family: 'dynamic', symbol: 'p', tick: 2 * Q })
    expect(at('h')).toMatchObject({ family: 'hairpin', symbol: 'crescendo' })
    expect(at('s')).toMatchObject({ family: 'slur', note: n1 })
    expect(at('a2')).toMatchObject({ family: 'articulation', note: note(s, 0, 1) })
    expect(at('pd')).toMatchObject({ family: 'pedal', staff: 2 })
    expect(at('pu')).toBe(at('pd'))
    expect(at('o')).toMatchObject({ family: 'octave', symbol: '8va' })
    expect(at('t')).toMatchObject({ family: 'text', symbol: 'dolce' })
    expect(at('f')).toMatchObject({ family: 'fingering', symbol: '2' })
    expect(at('x')).toBeUndefined()
    // a pedal is drawn by both its elements
    expect(idsOf(map, at('pd')!.ref)).toEqual(['pd', 'pu'])
  })
})
