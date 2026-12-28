import { describe, expect, it } from 'vitest'
import { TICKS, addNote, newScoreXml, readMusicXml, startCaret } from '@piano-staff/core/score-edit'
import { noteCaret } from './symbol-drop'

describe('noteCaret', () => {
  it('puts the caret on the note with an id, selected', () => {
    const empty = readMusicXml(
      newScoreXml({
        title: 'T',
        composer: '',
        fifths: 0,
        mode: 'major',
        beats: 4,
        beatType: 4,
        tempo: 100,
        staves: 2,
        pickup: false,
      }),
    )
    const first = addNote(empty, startCaret(), [{ step: 'C', octave: 5 }], { type: 'quarter', dots: 0 })
    const second = addNote(first.score, { ...first.caret, selected: undefined }, [{ step: 'D', octave: 5 }], {
      type: 'quarter',
      dots: 0,
    })
    const s = second.score
    const id = s.parts[0]!.measures[0]!.voices[0]!.events[1]!.notes[0]!.id
    expect(noteCaret(s, id)).toEqual({
      part: 0,
      measure: 0,
      staff: 1,
      voice: 1,
      tick: TICKS,
      selected: { measure: 0, tick: TICKS },
    })
    // a rest is no note to drop on
    const rest = s.parts[0]!.measures[0]!.voices[0]!.events[2]!.notes[0]!.id
    expect(noteCaret(s, rest)).toBeUndefined()
    expect(noteCaret(s, 'nope')).toBeUndefined()
  })
})
