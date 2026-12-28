import { describe, expect, it } from 'vitest'
import {
  TICKS,
  addLine,
  addNote,
  addSlur,
  addText,
  applyPatches,
  deleteMark,
  diffScore,
  flipMark,
  invertPatch,
  marksOf,
  moveMark,
  readMusicXml,
  resizeMark,
  setChordSymbol,
  setDynamic,
  setHairpin,
  setTempo,
  startCaret,
  swapMark,
  toggleArticulation,
  toggleNoteMark,
  writeMusicXml,
  type Caret,
  type EditScore,
  type Mark,
  type MarkFamily,
  type Pitch,
  type Range,
} from '../src/score-edit'

/** A one-part piano score of empty 4/4 measures on two staves. */
function piano(count = 4): EditScore {
  const rest = (staff: number) =>
    `<note><rest measure="yes"/><duration>8</duration><voice>${staff === 1 ? 1 : 5}</voice><staff>${staff}</staff></note>`
  const measures = Array.from(
    { length: count },
    (_, i) =>
      `<measure number="${i + 1}">${
        i === 0
          ? `<attributes><divisions>2</divisions><key><fifths>0</fifths></key><time><beats>4</beats><beat-type>4</beat-type></time><staves>2</staves><clef number="1"><sign>G</sign><line>2</line></clef><clef number="2"><sign>F</sign><line>4</line></clef></attributes>`
          : ''
      }${rest(1)}<backup><duration>8</duration></backup>${rest(2)}</measure>`,
  )
  return readMusicXml(
    `<score-partwise version="4.0"><part-list><score-part id="P1"><part-name>Piano</part-name></score-part></part-list><part id="P1">${measures.join('')}</part></score-partwise>`,
  )
}

const P = (s: string): Pitch => ({ step: s[0] as Pitch['step'], octave: Number(s.at(-1)) })

function write(score: EditScore, caret: Caret, notes: string[]) {
  let s = score
  let c = caret
  for (const n of notes) {
    const r = addNote(s, c, [P(n)], { type: 'quarter', dots: 0 })
    s = r.score
    c = { ...r.caret, selected: undefined }
  }
  return s
}

/** The edit keeps through MusicXML, and its patch turns the score before
 * into the score after and back. */
function keeps(before: EditScore, after: EditScore) {
  const xml = writeMusicXml(after)
  expect(writeMusicXml(readMusicXml(xml))).toBe(xml)
  const patch = diffScore(before, after)
  expect(patch.length).toBeGreaterThan(0)
  expect(writeMusicXml(applyPatches(before, [patch]))).toBe(xml)
  expect(writeMusicXml(applyPatches(after, [invertPatch(patch)]))).toBe(writeMusicXml(before))
  return readMusicXml(xml)
}

const m1: Range = { part: 0, from: 0, to: 0, staves: [1] }
const m12: Range = { ...m1, to: 1 }
const tune = () => write(piano(), startCaret(), ['C5', 'D5', 'E5', 'F5', 'G5', 'A5', 'B5', 'C6'])
const firstNote = (s: EditScore, m = 0, i = 0) =>
  s.parts[0]!.measures[m]!.voices[0]!.events[i]!.notes[0]!.id
const of = (s: EditScore, family: MarkFamily) => marksOf(s).filter((m) => m.family === family)
const one = (s: EditScore, family: MarkFamily): Mark => {
  const [m] = of(s, family)
  expect(m).toBeDefined()
  return m!
}
const Q = TICKS

/** A score with one mark of each family. */
function marked() {
  let s = tune()
  s = setDynamic(s, m1, 'mf')
  s = setHairpin(s, m12, 'crescendo')
  s = addSlur(s, m12)
  s = toggleArticulation(s, m1, 'staccato')
  s = addLine(s, { ...m12, staves: [2] }, 'pedal')
  s = addLine(s, m1, '8va')
  s = addText(s, { part: 0, measure: 1, tick: Q, staff: 1 }, 'dolce', 'below')
  s = setTempo(s, { part: 0, measure: 0 }, 90, 'Allegro')
  s = setChordSymbol(s, { part: 0, measure: 0, tick: 0, staff: 1 }, 'Am7')!
  const caret = { ...startCaret(), selected: { measure: 1, tick: 0 } }
  s = toggleNoteMark(s, { caret }, { group: 'technical', name: 'fingering', text: '3' })
  s = toggleNoteMark(s, { caret }, { group: 'ornaments', name: 'trill-mark' })
  s = toggleNoteMark(s, { caret: { ...caret, selected: { measure: 1, tick: Q } } }, { name: 'fermata', attrs: { type: 'upright' } })
  return s
}

describe('marks of the score', () => {
  it('reads every family with its place, symbol and side', () => {
    const s = marked()
    const by = (f: MarkFamily) => one(s, f)
    expect(by('dynamic')).toMatchObject({ symbol: 'mf', measure: 0, tick: 0, staff: 1, placement: 'below' })
    expect(by('hairpin')).toMatchObject({ symbol: 'crescendo', end: { measure: 1, tick: 4 * Q } })
    expect(by('slur')).toMatchObject({ note: firstNote(s), end: { measure: 1, note: firstNote(s, 1, 3) } })
    expect(of(s, 'articulation').map((m) => m.symbol)).toEqual(['staccato', 'staccato', 'staccato', 'staccato'])
    expect(by('pedal')).toMatchObject({ staff: 2, end: { measure: 1 } })
    expect(by('octave')).toMatchObject({ symbol: '8va', placement: 'above' })
    expect(by('text')).toMatchObject({ symbol: 'dolce', measure: 1, tick: Q, placement: 'below' })
    expect(by('tempo')).toMatchObject({ symbol: 'Allegro' })
    expect(by('chord')).toMatchObject({ symbol: 'Am7' })
    expect(by('fingering')).toMatchObject({ symbol: '3', measure: 1, tick: 0 })
    expect(by('ornament')).toMatchObject({ symbol: 'trill-mark', measure: 1 })
    expect(by('fermata')).toMatchObject({ measure: 1, tick: Q, placement: 'above' })
  })
})

describe('mark edits', () => {
  it('moves a dynamic to another beat of its staff', () => {
    const before = marked()
    const after = keeps(before, moveMark(before, one(before, 'dynamic'), { measure: 1, tick: 2 * Q }))
    expect(one(after, 'dynamic')).toMatchObject({ measure: 1, tick: 2 * Q, staff: 1, symbol: 'mf' })
  })

  it('moves a hairpin whole: its stop moves as far', () => {
    const before = marked()
    const after = keeps(before, moveMark(before, one(before, 'hairpin'), { measure: 0, tick: Q }))
    expect(one(after, 'hairpin')).toMatchObject({ measure: 0, tick: Q, end: { measure: 2, tick: Q } })
  })

  it('moves an articulation and a slur onto the notes at the spot', () => {
    const before = marked()
    const stacc = of(before, 'articulation')[0]!
    const a = keeps(before, moveMark(before, stacc, { measure: 1, tick: 2 * Q }))
    expect(of(a, 'articulation').map((m) => m.note)).toContain(firstNote(a, 1, 2))
    const b = keeps(before, moveMark(before, one(before, 'slur'), { measure: 0, tick: Q }))
    expect(one(b, 'slur')).toMatchObject({ note: firstNote(b, 0, 1), end: { note: firstNote(b, 1, 3) } })
    // no note there: nothing moves
    expect(moveMark(before, stacc, { measure: 3, tick: 0 })).toBe(before)
  })

  it('lengthens and shortens a line by either end, never past the other', () => {
    const before = marked()
    const hairpin = one(before, 'hairpin')
    const longer = keeps(before, resizeMark(before, hairpin, 'stop', { measure: 2, tick: Q }))
    expect(one(longer, 'hairpin').end).toMatchObject({ measure: 2, tick: Q })
    const later = keeps(before, resizeMark(before, hairpin, 'start', { measure: 0, tick: 2 * Q }))
    expect(one(later, 'hairpin')).toMatchObject({ measure: 0, tick: 2 * Q })
    expect(resizeMark(before, hairpin, 'start', { measure: 2, tick: 0 })).toBe(before)
    const slur = keeps(before, resizeMark(before, one(before, 'slur'), 'stop', { measure: 0, tick: 3 * Q }))
    expect(one(slur, 'slur').end?.note).toBe(firstNote(slur, 0, 3))
  })

  it('flips marks to the other side of the staff', () => {
    const before = marked()
    for (const family of ['dynamic', 'text', 'articulation', 'slur', 'fermata'] as const) {
      const mark = one(before, family)
      const after = keeps(before, flipMark(before, mark))
      expect(one(after, family).placement).not.toBe(mark.placement)
    }
  })

  it('swaps a mark for another of its family', () => {
    const before = marked()
    expect(one(keeps(before, swapMark(before, one(before, 'dynamic'), 'f')), 'dynamic').symbol).toBe('f')
    expect(one(keeps(before, swapMark(before, one(before, 'hairpin'), 'diminuendo')), 'hairpin').symbol).toBe('diminuendo')
    const tenuto = keeps(before, swapMark(before, of(before, 'articulation')[0]!, 'tenuto'))
    expect(of(tenuto, 'articulation').map((m) => m.symbol)).toEqual(['tenuto', 'staccato', 'staccato', 'staccato'])
    expect(one(keeps(before, swapMark(before, one(before, 'octave'), '8vb')), 'octave').symbol).toBe('8vb')
  })

  it('deletes a mark, a line with its stop', () => {
    const before = marked()
    for (const family of ['dynamic', 'hairpin', 'slur', 'pedal', 'octave', 'text', 'tempo', 'chord', 'fingering', 'ornament', 'fermata'] as const) {
      const after = keeps(before, deleteMark(before, one(before, family)))
      expect(of(after, family)).toHaveLength(0)
    }
    // nothing of a line is left behind
    const xml = writeMusicXml(deleteMark(before, one(before, 'hairpin')))
    expect(xml).not.toContain('<wedge')
    expect(writeMusicXml(deleteMark(before, one(before, 'slur')))).not.toContain('<slur')
  })
})
