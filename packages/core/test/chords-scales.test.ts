import { describe, expect, it } from 'vitest'
import {
  CHART_KEYS,
  chartStaffMei,
  chartView,
  degreeChords,
  scaleFingering,
  type ChartChoice,
} from '../src'

const view = (c: Partial<ChartChoice>) =>
  chartView({ mode: 'chord', pc: 0, type: 'major', degree: 0, hand: 'off', ...c })

describe('scale fingerings', () => {
  it('has eight fingers for every key, type and hand', () => {
    for (const type of ['major', 'minor'] as const)
      for (const { pc } of CHART_KEYS)
        for (const hand of ['left', 'right'] as const) {
          const f = scaleFingering(type, pc, hand)
          expect(f, `${type} ${pc} ${hand}`).toHaveLength(8)
          expect(f.every((n) => n >= 1 && n <= 5)).toBe(true)
        }
  })

  it('keeps the table', () => {
    expect(scaleFingering('major', 0, 'right')).toEqual([1, 2, 3, 1, 2, 3, 4, 5])
    expect(scaleFingering('major', 0, 'left')).toEqual([5, 4, 3, 2, 1, 3, 2, 1])
    expect(scaleFingering('major', 5, 'right')).toEqual([1, 2, 3, 4, 1, 2, 3, 4])
    expect(scaleFingering('major', 10, 'right')).toEqual([2, 1, 2, 3, 1, 2, 3, 4])
    expect(scaleFingering('minor', 3, 'left')).toEqual([2, 1, 4, 3, 2, 1, 3, 2])
    expect(scaleFingering('minor', 8, 'left')).toEqual([3, 2, 1, 3, 2, 1, 4, 3])
  })

  it('puts the fingers on the scale keys and marks where the hand moves', () => {
    const g = view({ mode: 'scale', pc: 7, hand: 'right' })
    expect(g.name).toBe('G major scale · right hand')
    expect(g.notes).toEqual(['G4', 'A4', 'B4', 'C5', 'D5', 'E5', 'F#5', 'G5'])
    expect(g.fingers).toEqual({
      G4: 1, A4: 2, B4: 3, C5: 1, D5: 2, E5: 3, 'F#5': 4, G5: 5,
    })
    // the thumb tucks under onto C
    expect(g.crossovers).toEqual(['C5'])
    // the left hand crosses its third finger over onto the sixth note
    expect(view({ mode: 'scale', pc: 0, hand: 'left' }).crossovers).toEqual(['A4'])
    expect(view({ mode: 'scale', pc: 0 }).fingers).toEqual({})
  })

  it('spells a scale one letter a degree, its keys by sharps', () => {
    const eb = view({ mode: 'scale', pc: 3, type: 'minor' })
    expect(eb.name).toBe('E♭ minor scale')
    expect(eb.notes).toEqual(['Eb4', 'F4', 'Gb4', 'Ab4', 'Bb4', 'Cb5', 'Db5', 'Eb5'])
    expect(eb.keys).toEqual(['D#4', 'F4', 'F#4', 'G#4', 'A#4', 'B4', 'C#5', 'D#5'])
    // a chord-only type shows the major scale
    expect(view({ mode: 'scale', type: 'seventh' }).name).toBe('C major scale')
  })
})

describe('chords', () => {
  it('builds each type from the root in octave 4', () => {
    expect(view({}).notes).toEqual(['C4', 'E4', 'G4'])
    expect(view({ type: 'minor', pc: 1 }).notes).toEqual(['C#4', 'E4', 'G#4'])
    expect(view({ type: 'seventh', pc: 7 }).notes).toEqual(['G4', 'B4', 'D5', 'F5'])
    expect(view({ type: 'augmented', pc: 8 }).notes).toEqual(['Ab4', 'C5', 'E5'])
    expect(view({ type: 'diminished', pc: 11 }).notes).toEqual(['B4', 'D5', 'F5'])
    expect(view({ type: 'diminished', pc: 3 }).name).toBe('D♯ diminished')
  })

  it('fingers a chord by hand and size', () => {
    expect(view({ hand: 'right' }).fingers).toEqual({ C4: 1, E4: 3, G4: 5 })
    expect(view({ type: 'seventh', hand: 'left' }).fingers).toEqual({
      C4: 5, E4: 3, G4: 2, 'A#4': 1,
    })
    expect(view({ hand: 'left' }).name).toBe('C major · left hand')
  })

  it('shows roots C to E in C4–E5 and F to B in F4–B5', () => {
    expect(view({ pc: 4, type: 'seventh' }).range).toEqual(['C4', 'E5'])
    expect(view({ pc: 5 }).range).toEqual(['F4', 'B5'])
    // every chord and scale fits its window
    for (const mode of ['chord', 'scale'] as const)
      for (const type of ['major', 'seventh', 'augmented'] as const)
        for (const { pc } of CHART_KEYS) {
          const v = view({ mode, type, pc })
          const top = v.range[1] === 'E5' ? 76 : 83
          expect(Math.max(...v.pitches)).toBeLessThanOrEqual(top)
        }
  })
})

describe('degrees', () => {
  it('names the seven triads of a major key by quality', () => {
    expect(degreeChords(0).map((d) => `${d.roman} ${d.name}`)).toEqual([
      'I C', 'ii Dm', 'iii Em', 'IV F', 'V G', 'vi Am', 'vii° B°',
    ])
    expect(degreeChords(6).map((d) => d.name)).toEqual([
      'G♭', 'A♭m', 'B♭m', 'C♭', 'D♭', 'E♭m', 'F°',
    ])
    expect(degreeChords(2).map((d) => d.quality)).toEqual([
      'major', 'minor', 'minor', 'major', 'major', 'minor', 'diminished',
    ])
  })

  it('shows the selected degree’s triad with no fingering', () => {
    const v = view({ mode: 'degrees', degree: 4, hand: 'right' })
    expect(v.name).toBe('C major · V · G major, the dominant')
    expect(v.notes).toEqual(['G4', 'B4', 'D5'])
    expect(v.fingers).toEqual({})
    const vii = view({ mode: 'degrees', pc: 6, degree: 3 })
    expect(vii.name).toBe('G♭ major · IV · C♭ major, the subdominant')
    expect(vii.notes).toEqual(['Cb5', 'Eb5', 'Gb5'])
    expect(vii.range).toEqual(['F4', 'B5'])
  })
})

describe('the staff', () => {
  it('writes a chord block then broken, a scale as a run', () => {
    const chord = chartStaffMei(['C4', 'E4', 'G4'], false)
    expect(chord).toContain('<chord dur="4"><note xml:id="b0"')
    expect(chord.match(/dur="8"/g)).toHaveLength(3)
    expect(chord).toContain('<beam>')
    const scale = chartStaffMei(view({ mode: 'scale' }).notes, true)
    expect(scale.match(/dur="4"/g)).toHaveLength(8)
  })
})
