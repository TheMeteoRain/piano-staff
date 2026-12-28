import { describe, expect, it } from 'vitest'
import { transcriptionOf, type PhotoReading } from '../src'
import {
  TICKS,
  addNote,
  checks,
  clearAtCaret,
  deleteMeasures,
  measureOff,
  notesChanged,
  readMusicXml,
  startCaret,
} from '../src/score-edit'

// four bars of 4/4 on one staff; bar 2 holds three beats, bar 3 five
const XML = (() => {
  const q = (step: string) =>
    `<note><pitch><step>${step}</step><octave>4</octave></pitch><duration>1</duration><voice>1</voice><type>quarter</type></note>`
  const bar = (n: number, steps: string[], head = '') =>
    `<measure number="${n}">${head}${steps.map(q).join('')}</measure>`
  const attributes =
    '<attributes><divisions>1</divisions><time><beats>4</beats><beat-type>4</beat-type></time><clef><sign>G</sign><line>2</line></clef></attributes>'
  return (
    '<score-partwise version="4.0"><part-list><score-part id="P1"><part-name>Piano</part-name></score-part></part-list><part id="P1">' +
    bar(1, ['C', 'D', 'E', 'F'], attributes) +
    bar(2, ['G', 'A', 'B']) +
    bar(3, ['C', 'D', 'E', 'F', 'G']) +
    bar(4, ['C', 'D', 'E', 'F']) +
    '</part></score-partwise>'
  )
})()

const crop = new Blob(['<svg/>'], { type: 'image/svg+xml' })
const reading: PhotoReading = {
  musicxml: XML,
  lines: [
    { photo: 1, line: 1, bars: [1, 2], crop, confidence: 0.93 },
    { photo: 2, line: 1, bars: [3, 4], crop, confidence: 0.42 },
  ],
  repeated: 0,
}

describe('transcriptionOf', () => {
  it('keeps each line with its measures, image and crop, and the measures to check', () => {
    const t = transcriptionOf(reading, 3, ['Photo 1', 'Page 2'])
    expect(t.maestro).toBe(3)
    expect(t.lines.map(({ crop: c, ...l }) => ({ ...l, crop: c === crop }))).toEqual([
      { photo: 1, line: 1, name: 'Photo 1', measures: ['m1', 'm2'], crop: true, confidence: 0.93 },
      { photo: 2, line: 1, name: 'Page 2', measures: ['m3', 'm4'], crop: true, confidence: 0.42 },
    ])
    expect(t.issues).toEqual([
      { kind: 'off', measure: 'm2', beats: 3, of: 4 },
      { kind: 'off', measure: 'm3', beats: 5, of: 4 },
      { kind: 'unsure', line: 1, measures: ['m3', 'm4'] },
    ])
  })

  it('reports no confidence issue when the reader gives no confidence', () => {
    const t = transcriptionOf(
      { ...reading, lines: reading.lines.map((l) => ({ ...l, confidence: undefined })) },
      3,
      [],
    )
    expect(t.issues.map((i) => i.kind)).toEqual(['off', 'off'])
    expect(t.lines[0]!.name).toBe('Photo 1')
  })
})

describe('checks', () => {
  const imported = readMusicXml(XML)
  const t = transcriptionOf(reading, 3, ['Photo 1', 'Photo 2'])

  it('finds the measures that are off and how far', () => {
    expect(measureOff(imported, 0)).toBeUndefined()
    expect(measureOff(imported, 1)).toEqual({ beats: 3, of: 4 })
    expect(measureOff(imported, 2)).toEqual({ beats: 5, of: 4 })
  })

  it('lists every issue open as imported, in measure order', () => {
    expect(checks(imported, imported, t)).toEqual([
      { issue: 0, kind: 'off', open: true, measures: [1], off: { beats: 3, of: 4 }, line: 0 },
      { issue: 1, kind: 'off', open: true, measures: [2], off: { beats: 5, of: 4 }, line: 1 },
      { issue: 2, kind: 'unsure', open: true, measures: [2, 3], line: 1 },
    ])
  })

  it('moves a measure that adds up after an edit under the fixed ones, counting the notes changed', () => {
    // a quarter written at the end of measure 2 fills its fourth beat
    const caret = { ...startCaret(), measure: 1, tick: 3 * TICKS }
    const { score } = addNote(imported, caret, [{ step: 'C', octave: 5 }], { type: 'quarter', dots: 0 })
    const list = checks(score, imported, t)
    expect(list.map((c) => [c.issue, c.open])).toEqual([
      [1, true],
      [2, true],
      [0, false],
    ])
    expect(list[2]).toMatchObject({ changed: 1, measures: [1] })
  })

  it('counts a deleted measure as fixed, with its number as imported', () => {
    const { score } = deleteMeasures(imported, { ...startCaret(), measure: 2 }, 2, 2)
    const fixed = checks(score, imported, t).find((c) => c.issue === 1)!
    expect(fixed).toMatchObject({ open: false, measures: [], number: '3' })
    expect(fixed.changed).toBeUndefined()
  })

  it('closes a less confident line only once it is marked checked', () => {
    const marked = {
      ...t,
      issues: t.issues.map((i) => (i.kind === 'unsure' ? { ...i, checked: true } : i)),
    }
    expect(checks(imported, imported, marked).find((c) => c.kind === 'unsure')!.open).toBe(false)
  })

  it('counts a note changed once and an unchanged measure as none', () => {
    const m = imported.parts[0]!.measures[0]!
    expect(notesChanged(m, m)).toBe(0)
    const { score } = clearAtCaret(imported, { ...startCaret(), selected: { measure: 0, tick: 0 } })
    expect(notesChanged(m, score.parts[0]!.measures[0]!)).toBe(1)
  })
})
