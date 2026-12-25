import { describe, expect, it } from 'vitest'
import {
  TICKS,
  addNote,
  addRest,
  addTie,
  addToChord,
  clearAtCaret,
  deleteMeasures,
  movePitch,
  moveCaret,
  readMusicXml,
  setAccidental,
  setLength,
  startCaret,
  voiceIndex,
  writeMusicXml,
  written,
  type Caret,
  type EditScore,
  type Length,
  type Pitch,
} from '../src/score-edit'

/** A one-part score of empty measures in a time, on one or two staves. */
function empty(
  beats: number,
  beatType: number,
  count = 2,
  { staves = 1, fifths = 0, pickup = 0 } = {},
): EditScore {
  const bar = (beats * 4 * 2) / beatType
  const rest = (staff: number, d = bar) =>
    `<note><rest${pickup ? '' : ' measure="yes"'}/><duration>${d}</duration><voice>${staff === 1 ? 1 : 5}</voice>${staves > 1 ? `<staff>${staff}</staff>` : ''}</note>`
  const fill = (d?: number) =>
    rest(1, d) +
    (staves > 1 ? `<backup><duration>${d ?? bar}</duration></backup>${rest(2, d)}` : '')
  const measures = Array.from(
    { length: count },
    (_, i) =>
      `<measure number="${pickup ? i : i + 1}"${pickup && i === 0 ? ' implicit="yes"' : ''}>${
        i === 0
          ? `<attributes><divisions>2</divisions><key><fifths>${fifths}</fifths></key><time><beats>${beats}</beats><beat-type>${beatType}</beat-type></time>${staves > 1 ? `<staves>${staves}</staves>` : ''}<clef number="1"><sign>G</sign><line>2</line></clef>${staves > 1 ? '<clef number="2"><sign>F</sign><line>4</line></clef>' : ''}</attributes>`
          : ''
      }${fill(pickup && i === 0 ? pickup : undefined)}</measure>`,
  )
  return readMusicXml(
    `<score-partwise version="4.0"><part-list><score-part id="P1"><part-name>Piano</part-name></score-part></part-list><part id="P1">${measures.join('')}</part></score-partwise>`,
  )
}

const P = (s: string): Pitch => ({
  step: s[0] as Pitch['step'],
  octave: Number(s.at(-1)),
  ...(s.includes('#') && { alter: 1 }),
  ...(s.includes('b', 1) && { alter: -1 }),
})
const L = (type: Length['type'], dots = 0): Length => ({ type, dots })
const Q = TICKS
const E = TICKS / 2

// what the caret's voice of a measure holds: "C4:quarter", "r:half", "bar"
function voice(score: EditScore, measure: number, staff = 1, v: 1 | 2 = 1) {
  const m = score.parts[0]!.measures[measure]!
  const found = m.voices[voiceIndex(m, staff, v)]
  return (found?.events ?? []).map((e) => {
    const n = e.notes[0]
    const what = n?.pitch
      ? e.notes
          .map(
            (x) =>
              `${x.pitch!.step}${x.pitch!.alter === 1 ? '#' : x.pitch!.alter === -1 ? 'b' : ''}${x.pitch!.octave}`,
          )
          .join('+')
      : 'r'
    if (n?.rest?.measure) return 'bar'
    const tie = e.notes.some((x) => x.tieStart) ? '~' : ''
    return `${what}:${e.length.type}${'.'.repeat(e.length.dots)}${tie}`
  })
}

const type = (score: EditScore, caret: Caret, ...notes: [string, Length][]) =>
  notes.reduce(
    (r, [p, l]) =>
      p === 'r' ? addRest(r.score, r.caret, l) : addNote(r.score, r.caret, [P(p)], l),
    { score, caret },
  )

describe('addNote', () => {
  it('replaces the rest at the caret and moves on', () => {
    const r = addNote(empty(4, 4), startCaret(), [P('C4')], L('quarter'))
    expect(voice(r.score, 0)).toEqual(['C4:quarter', 'r:quarter', 'r:half'])
    expect(r.caret).toMatchObject({ measure: 0, tick: Q, selected: { measure: 0, tick: 0 } })
  })

  it('replaces notes, never pushing the music after them along', () => {
    let r = type(empty(4, 4), startCaret(), ['C4', L('quarter')], ['D4', L('quarter')], ['E4', L('half')])
    r = addNote(r.score, { ...startCaret(), tick: 0 }, [P('G4')], L('half'))
    expect(voice(r.score, 0)).toEqual(['G4:half', 'E4:half'])
    // an eighth over a quarter leaves an eighth rest
    r = addNote(r.score, { ...startCaret(), tick: 0 }, [P('A4')], L('eighth'))
    expect(voice(r.score, 0)).toEqual(['A4:eighth', 'r:eighth', 'r:quarter', 'E4:half'])
  })

  it('splits a note at the barline and ties it into the next measure', () => {
    const r = addNote(empty(3, 4), { ...startCaret(), tick: 2 * Q }, [P('C5')], L('half'))
    expect(voice(r.score, 0)).toEqual(['r:half', 'C5:quarter~'])
    expect(voice(r.score, 1)).toEqual(['C5:quarter', 'r:quarter', 'r:quarter'])
    expect(r.caret).toMatchObject({ measure: 1, tick: Q })
  })

  it('adds measures at the end as you write', () => {
    let r = { score: empty(2, 4, 1), caret: startCaret() }
    r = type(r.score, r.caret, ['C4', L('half')])
    expect(r.score.parts[0]!.measures).toHaveLength(2)
    expect(r.caret).toMatchObject({ measure: 1, tick: 0 })
    expect(r.score.parts[0]!.measures[1]!.attrs.number).toBe('2')
    r = type(r.score, r.caret, ['D4', L('whole')])
    expect(voice(r.score, 1)).toEqual(['D4:half~'])
    expect(voice(r.score, 2)).toEqual(['D4:half'])
    expect(r.score.parts[0]!.measures).toHaveLength(4)
  })

  it('groups rests by beats in 6/8 and 5/8', () => {
    const six = addNote(empty(6, 8), startCaret(), [P('C4')], L('eighth'))
    expect(voice(six.score, 0)).toEqual(['C4:eighth', 'r:quarter', 'r:quarter.'])
    const five = addNote(empty(5, 8), startCaret(), [P('C4')], L('quarter'))
    expect(voice(five.score, 0)).toEqual(['C4:quarter', 'r:quarter', 'r:eighth'])
  })

  it('keeps a pickup measure as long as it is', () => {
    const s = empty(4, 4, 2, { pickup: 2 })
    const r = addNote(s, startCaret(), [P('G4')], L('half'))
    expect(voice(r.score, 0)).toEqual(['G4:quarter~'])
    expect(voice(r.score, 1)).toEqual(['G4:quarter', 'r:quarter', 'r:half'])
  })

  it('beams eighths by the beat', () => {
    const r = type(empty(2, 4), startCaret(), ['C4', L('eighth')], ['D4', L('eighth')], ['E4', L('eighth')])
    const beams = r.score.parts[0]!.measures[0]!.voices[0]!.events.map((e) =>
      e.beams.map((b) => b.children.join('')).join(','),
    )
    expect(beams).toEqual(['begin', 'end', '', ''])
  })

  it('shows an accidental where the key or the measure does not give it', () => {
    let r = type(empty(4, 4, 2, { fifths: 1 }), startCaret(), ['F#4', L('quarter')], ['F4', L('quarter')], ['F4', L('quarter')], ['C#4', L('quarter')])
    const shown = r.score.parts[0]!.measures[0]!.voices[0]!.events.map(
      (e) => e.notes[0]!.accidental?.children.join('') ?? '',
    )
    expect(shown).toEqual(['', 'natural', '', 'sharp'])
    r = { ...r, score: r.score }
    expect(writeMusicXml(r.score)).toContain('<accidental>natural</accidental>')
  })
})

describe('the selected note', () => {
  const one = () => addNote(empty(4, 4), startCaret(), [P('C4')], L('quarter'))

  it('takes chord members', () => {
    let r = addToChord(one().score, one().caret, P('E4'), L('quarter'))
    r = addToChord(r.score, r.caret, P('G4'), L('quarter'))
    expect(voice(r.score, 0)[0]).toBe('C4+E4+G4:quarter')
    expect(r.caret.selected?.note).toBe(2)
  })

  it('changes length: shorter leaves rests, longer replaces what follows', () => {
    let r = setLength(one().score, one().caret, L('eighth'))
    expect(voice(r.score, 0)).toEqual(['C4:eighth', 'r:eighth', 'r:quarter', 'r:half'])
    expect(r.caret.tick).toBe(E)
    r = setLength(r.score, r.caret, L('half', 1))
    expect(voice(r.score, 0)).toEqual(['C4:half.', 'r:quarter'])
  })

  it('moves by a semitone, a step of the scale or an octave', () => {
    let r = movePitch(one().score, one().caret, 'semitone', 1)
    expect(voice(r.score, 0)[0]).toBe('C#4:quarter')
    r = movePitch(r.score, r.caret, 'semitone', -1)
    r = movePitch(r.score, r.caret, 'semitone', -1)
    expect(voice(r.score, 0)[0]).toBe('B3:quarter')
    r = movePitch(r.score, r.caret, 'step', 1)
    expect(voice(r.score, 0)[0]).toBe('C4:quarter')
    r = movePitch(r.score, r.caret, 'octave', 1)
    expect(voice(r.score, 0)[0]).toBe('C5:quarter')
  })

  it('takes an accidental', () => {
    const r = setAccidental(one().score, one().caret, -1)
    expect(voice(r.score, 0)[0]).toBe('Cb4:quarter')
  })

  it('is tied on with T', () => {
    const r = addTie(one().score, one().caret, L('quarter'))
    expect(voice(r.score, 0).slice(0, 2)).toEqual(['C4:quarter~', 'C4:quarter'])
    expect(r.score.parts[0]!.measures[0]!.voices[0]!.events[1]!.notes[0]!.tieStop).toBe(true)
  })
})

describe('Del and Ctrl Del', () => {
  it('clears to rests, merged by the meter', () => {
    const r = clearAtCaret(addNote(empty(3, 4), startCaret(), [P('C4')], L('quarter')).score, {
      ...startCaret(),
      selected: { measure: 0, tick: 0 },
    })
    expect(voice(r.score, 0)).toEqual(['bar'])
    expect(r.caret).toMatchObject({ measure: 0, tick: 0 })
    expect(r.caret.selected).toBeUndefined()
  })

  it('removes from a measure holding too much', () => {
    const s = readMusicXml(
      `<score-partwise><part-list><score-part id="P1"><part-name>P</part-name></score-part></part-list><part id="P1"><measure number="1"><attributes><divisions>1</divisions><time><beats>2</beats><beat-type>4</beat-type></time></attributes>${['C', 'D', 'E'].map((p) => `<note><pitch><step>${p}</step><octave>4</octave></pitch><duration>1</duration><voice>1</voice><type>quarter</type></note>`).join('')}</measure></part></score-partwise>`,
    )
    const r = clearAtCaret(s, { ...startCaret(), tick: Q })
    expect(voice(r.score, 0)).toEqual(['C4:quarter', 'E4:quarter'])
    // no longer too long: Del clears to a rest
    const again = clearAtCaret(r.score, { ...startCaret(), tick: Q })
    expect(voice(again.score, 0)).toEqual(['C4:quarter', 'r:quarter'])
  })

  it('deletes measures, renumbers the rest and maps them', () => {
    const s = empty(4, 4, 5)
    const r = deleteMeasures(s, { ...startCaret(), measure: 2 }, 1, 2)
    expect(r.score.parts[0]!.measures.map((m) => m.attrs.number)).toEqual(['1', '2', '3'])
    expect(r.measureMap).toEqual([0, null, null, 1, 2])
    expect(r.caret.measure).toBe(1)
    // deleting all keeps one empty measure
    const all = deleteMeasures(s, startCaret(), 0, 4)
    expect(all.score.parts[0]!.measures).toHaveLength(1)
  })

  it('keeps the time a deleted first measure set', () => {
    const r = deleteMeasures(empty(3, 4, 3), startCaret(), 0, 0)
    const items = r.score.parts[0]!.measures[0]!.items
    expect(items.some((i) => i.kind === 'attributes' && i.times[0]?.beats === '3')).toBe(true)
  })
})

describe('voices and the caret', () => {
  it('writes voice 2 next to voice 1, filled with rests', () => {
    const s = type(empty(4, 4, 1, { staves: 2 }), startCaret(), ['E5', L('half')]).score
    const r = addNote(s, { ...startCaret(), voice: 2 }, [P('C4')], L('quarter'))
    expect(voice(r.score, 0, 1, 1)).toEqual(['E5:half', 'r:half'])
    expect(voice(r.score, 0, 1, 2)).toEqual(['C4:quarter', 'r:quarter', 'r:half'])
    expect(writeMusicXml(r.score)).toMatch(/<voice>2<\/voice>/)
    // the second staff's voice is untouched
    expect(voice(r.score, 0, 2, 1)).toEqual(['bar'])
  })

  it('moves by event and by measure, crossing barlines', () => {
    const s = type(empty(2, 4, 2), startCaret(), ['C4', L('quarter')], ['D4', L('quarter')]).score
    let c = moveCaret(s, startCaret(), 1, 'event')
    expect(c.tick).toBe(Q)
    c = moveCaret(s, c, 1, 'event')
    expect(c).toMatchObject({ measure: 1, tick: 0 })
    c = moveCaret(s, c, -1, 'event')
    expect(c).toMatchObject({ measure: 0, tick: Q })
    expect(moveCaret(s, c, 1, 'measure')).toMatchObject({ measure: 1, tick: 0 })
    expect(moveCaret(s, startCaret(), -1, 'measure')).toMatchObject({ measure: 0 })
  })

  it('says how much of a measure is written', () => {
    const s = type(empty(3, 4), startCaret(), ['C4', L('quarter')], ['D4', L('eighth')]).score
    expect(written(s, startCaret(), Q)).toEqual({ beats: 1.5, of: 3 })
    expect(written(empty(6, 8), startCaret(), 3 * E)).toEqual({ beats: 0, of: 2 })
  })
})

describe('round trip', () => {
  it('writes what it reads back the same', () => {
    const r = type(empty(4, 4, 2, { staves: 2 }), startCaret(), ['C4', L('eighth')], ['D4', L('eighth')], ['E4', L('half', 1)])
    const xml = writeMusicXml(r.score)
    expect(writeMusicXml(readMusicXml(xml))).toBe(xml)
  })
})
