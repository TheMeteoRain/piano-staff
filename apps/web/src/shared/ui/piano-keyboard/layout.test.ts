import { describe, expect, it } from 'vitest'
import { layoutKeys, toMidi } from './layout'

describe('toMidi', () => {
  it('orders keys by pitch across octaves', () => {
    expect(toMidi('B3')).toBeLessThan(toMidi('C4'))
    expect(toMidi('C#4') - toMidi('C4')).toBe(1)
    expect(toMidi('C5') - toMidi('C4')).toBe(12)
  })

  it('rejects names that are not keys', () => {
    expect(() => toMidi('H4')).toThrowErrorMatchingInlineSnapshot(`[Error: Not a key name: H4]`)
    expect(() => toMidi('Db4')).toThrowErrorMatchingInlineSnapshot(`[Error: Not a key name: Db4]`)
  })
})

describe('layoutKeys', () => {
  it('lays out one octave as 7 white and 5 black keys', () => {
    const { whites, blacks } = layoutKeys('C4', 'B4')
    expect(whites.map((k) => k.id)).toEqual([
      'C4',
      'D4',
      'E4',
      'F4',
      'G4',
      'A4',
      'B4',
    ])
    expect(blacks.map((k) => k.id)).toEqual(['C#4', 'D#4', 'F#4', 'G#4', 'A#4'])
    expect(whites[0].name).toBe('C')
    expect(blacks[0].name).toBe('C#')
  })

  it('crosses octave boundaries', () => {
    const { whites, blacks } = layoutKeys('F3', 'D4')
    expect(whites.map((k) => k.id)).toEqual([
      'F3',
      'G3',
      'A3',
      'B3',
      'C4',
      'D4',
    ])
    expect(blacks.map((k) => k.id)).toEqual(['F#3', 'G#3', 'A#3', 'C#4'])
  })

  it('centres each black key, 60% wide, over the boundary after its white key', () => {
    const { blacks } = layoutKeys('C4', 'B4')
    const white = 100 / 7
    expect(blacks[0].width).toBeCloseTo(white * 0.6)
    expect(blacks[0].left + blacks[0].width / 2).toBeCloseTo(white) // C|D
    expect(blacks[2].left + blacks[2].width / 2).toBeCloseTo(white * 4) // F|G
  })

  it('leaves out black keys that would hang off either end', () => {
    expect(layoutKeys('C#4', 'E4').blacks.map((k) => k.id)).toEqual(['D#4'])
    expect(layoutKeys('C4', 'C#4').blacks).toEqual([])
  })

  it('handles a single key', () => {
    const { whites, blacks } = layoutKeys('C4', 'C4')
    expect(whites).toHaveLength(1)
    expect(blacks).toHaveLength(0)
  })
})
