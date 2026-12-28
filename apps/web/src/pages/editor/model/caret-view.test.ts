import { describe, expect, it } from 'vitest'
import {
  TICKS,
  addNote,
  newScoreXml,
  readMusicXml,
  startCaret,
} from '@piano-staff/core/score-edit'
import { pitchAt, pitchName, rangeLabel, slotAt, staffName } from './caret-view'

const piece = (fifths = 0) =>
  readMusicXml(
    newScoreXml({
      title: 'T',
      composer: '',
      fifths,
      mode: 'major',
      beats: 4,
      beatType: 4,
      tempo: 100,
      staves: 2,
      pickup: false,
    }),
  )

describe('the mouse and the selection', () => {
  it('reads the pitch at a height with the clef and the key', () => {
    const s = piece(1)
    // treble: the top line is F (sharp in G major), a space above it is A
    expect(pitchName(pitchAt(s, 0, 0, 1, 0))).toBe('F♯5')
    expect(pitchName(pitchAt(s, 0, 0, 1, -2))).toBe('A5')
    // bass: the bottom line is G2, middle C sits a ledger line above
    expect(pitchName(pitchAt(s, 0, 0, 2, 8))).toBe('G2')
    expect(pitchName(pitchAt(s, 0, 0, 2, -2))).toBe('C4')
  })

  it('finds the slot under the pointer by the boxes of the voice’s events', () => {
    let s = piece()
    let c = startCaret()
    for (const step of ['C', 'D', 'E', 'F'] as const) {
      const r = addNote(s, c, [{ step, octave: 5 }], { type: 'quarter', dots: 0 })
      s = r.score
      c = { ...r.caret, selected: undefined }
    }
    const ids = s.parts[0]!.measures[0]!.voices[0]!.events.map((e) => e.notes[0]!.id)
    const boxes = ids.map((id, i) => ({ id, x: 100 + 40 * i, w: 10 }))
    const voice = { part: 0, staff: 1, voice: 1 as const }
    expect(slotAt(s, voice, 0, boxes, 0)).toEqual({ tick: 0, x: 100 })
    expect(slotAt(s, voice, 0, boxes, 141)).toEqual({ tick: TICKS, x: 140 })
    expect(slotAt(s, voice, 0, boxes, 500)).toEqual({ tick: 3 * TICKS, x: 220 })
    // a measure without the voice: its start
    expect(slotAt(s, { ...voice, voice: 2 }, 0, boxes, 141)).toEqual({ tick: 0 })
  })

  it('names a range by its measures and its staff', () => {
    const s = piece()
    expect(rangeLabel(s, { part: 0, from: 4, to: 5, staves: [1] })).toBe('Measures 5–6')
    expect(rangeLabel(s, { part: 0, from: 4, to: 4, staves: [1] })).toBe('Measure 5')
    expect(staffName(s, { part: 0, from: 0, to: 0, staves: [1] })).toBe('treble')
    expect(staffName(s, { part: 0, from: 0, to: 0, staves: [2] })).toBe('bass')
    expect(staffName(s, { part: 0, from: 0, to: 0, staves: [1, 2] })).toBe('both staves')
  })
})
