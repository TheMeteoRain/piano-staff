import { describe, expect, it } from 'vitest'
import { transcriptionOf, type PhotoReading } from '@piano-staff/core'
import { TICKS, addNote, caretAt, readMusicXml, startCaret } from '@piano-staff/core/score-edit'
import { checkRows, nextRow, offBy, rowAt } from './to-check'

// six measures of 4/4 read from three lines; measure 4 holds three beats and
// the last line was read with low confidence
const XML = (() => {
  const q = (step: string) =>
    `<note><pitch><step>${step}</step><octave>5</octave></pitch><duration>1</duration><voice>1</voice><type>quarter</type></note>`
  const bar = (n: number, steps: string[], head = '') =>
    `<measure number="${n}">${head}${steps.map(q).join('')}</measure>`
  return (
    '<score-partwise version="4.0"><part-list><score-part id="P1"><part-name>Piano</part-name></score-part></part-list><part id="P1">' +
    bar(1, ['C', 'D', 'E', 'F'], '<attributes><divisions>1</divisions><time><beats>4</beats><beat-type>4</beat-type></time><clef><sign>G</sign><line>2</line></clef></attributes>') +
    bar(2, ['G', 'A', 'B', 'C']) +
    bar(3, ['C', 'E', 'G', 'E']) +
    bar(4, ['F', 'A', 'C']) +
    bar(5, ['G', 'F', 'E', 'D']) +
    bar(6, ['C', 'D', 'E', 'F']) +
    '</part></score-partwise>'
  )
})()
const crop = new Blob([''], { type: 'image/svg+xml' })
const reading: PhotoReading = {
  musicxml: XML,
  lines: [
    { photo: 1, line: 1, bars: [1, 2], crop, confidence: 0.93 },
    { photo: 1, line: 2, bars: [3, 4], crop, confidence: 0.9 },
    { photo: 2, line: 2, bars: [5, 6], crop, confidence: 0.42 },
  ],
  repeated: 0,
}
const imported = readMusicXml(reading.musicxml)
const transcription = transcriptionOf(reading, 3, ['Photo 1', 'Page 2'])

describe('checkRows', () => {
  it('says what each issue is and where it came from', () => {
    expect(checkRows(imported, imported, transcription).map((r) => [r.what, r.where])).toEqual([
      ['Measure 4 doesn’t add up', '3 of 4 beats · photo 1, line 2'],
      ['Maestro 3 was less confident', 'Measures 5–6 · page 2, line 2'],
    ])
  })

  it('names fixed and checked issues by what the learner did', () => {
    const at = { ...caretAt(startCaret(), 3, 1), tick: 2 * TICKS }
    const { score } = addNote(imported, at, [{ step: 'C', octave: 5 }], { type: 'half', dots: 0 })
    const marked = {
      ...transcription,
      issues: transcription.issues.map((i) => (i.kind === 'unsure' ? { ...i, checked: true } : i)),
    }
    expect(checkRows(score, imported, marked).map((r) => [r.what, r.where])).toEqual([
      ['Measure 4 fixed', 'You changed 1 note'],
      ['Measures 5–6 checked', 'You marked them as right'],
    ])
  })
})

describe('going through the issues', () => {
  const rows = checkRows(imported, imported, transcription)
  it('goes to the next open issue after the caret, then back to the first', () => {
    expect(nextRow(rows, 0)?.measures).toEqual([3])
    expect(nextRow(rows, 3)?.measures).toEqual([4, 5])
    expect(nextRow(rows, 5)?.measures).toEqual([3])
  })
  it('finds the issue the caret is in', () => {
    expect(rowAt(rows, 5)?.kind).toBe('unsure')
    expect(rowAt(rows, 0)).toBeUndefined()
  })
  it('says how far a measure is off', () => {
    expect(offBy({ beats: 3, of: 4 })).toBe('one beat short')
    expect(offBy({ beats: 5.5, of: 4 })).toBe('1½ beats too long')
  })
})
