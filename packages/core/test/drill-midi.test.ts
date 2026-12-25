import { describe, expect, it } from 'vitest'
import {
  heldChord,
  isRight,
  itemPitches,
  midiAnswers,
  notePitch,
  type MidiNoteEvent,
} from '../src'

const on = (pitch: number): MidiNoteEvent => ({
  type: 'on',
  pitch,
  velocity: 80,
})
const off = (pitch: number): MidiNoteEvent => ({
  type: 'off',
  pitch,
  velocity: 0,
})

describe('MIDI answers', () => {
  it('answers a note drill with the exact key played', () => {
    const given: [string, boolean][] = []
    const listen = midiAnswers('notes', (g, exact) => given.push([g, exact]))
    listen(on(64))
    listen(off(64))
    listen(on(61))
    expect(given).toEqual([
      ['E4', true],
      ['C#4', true],
    ])
    expect(isRight('notes-treble', 'E4', 'E4', true)).toBe(true)
    expect(isRight('notes-treble', 'E4', 'E3', true)).toBe(false)
    expect(isRight('notes-treble', 'E4', 'E3')).toBe(true)
  })

  it('answers a chord drill once the held keys make a triad', () => {
    const given: string[] = []
    const listen = midiAnswers('chords', (g) => given.push(g))
    // first inversion of A minor, with the bass doubled
    listen(on(48))
    listen(on(52))
    expect(given).toEqual([])
    listen(on(57))
    expect(given).toEqual(['A:minor'])
    // a fourth key makes no triad
    listen(on(55))
    expect(given).toEqual(['A:minor'])
    listen(off(57))
    listen(on(43))
    expect(given).toEqual(['A:minor', 'C:major'])
  })

  it('takes no MIDI answers in key signature drills', () => {
    const given: string[] = []
    const listen = midiAnswers('keys', (g) => given.push(g))
    listen(on(60))
    listen(on(64))
    listen(on(67))
    expect(given).toEqual([])
  })

  it('finds triads by their notes in any order', () => {
    expect(heldChord([66, 61, 70])).toBe('F#:major')
    expect(heldChord([68, 63, 71])).toBe('G#:minor')
    expect(heldChord([60, 64])).toBeUndefined()
    expect(heldChord([60, 63, 66])).toBeUndefined()
  })
})

describe('note sounds', () => {
  it('sounds the note or the chord asked, and nothing for a key', () => {
    expect(notePitch('C4')).toBe(60)
    expect(notePitch('C#5')).toBe(73)
    expect(notePitch('Bb3')).toBe(58)
    expect(itemPitches('notes-bass', 'E2')).toEqual([40])
    expect(itemPitches('chords-triads', 'A:major')).toEqual([69, 73, 76])
    expect(itemPitches('keys-flats', 'Bb')).toEqual([])
  })
})
