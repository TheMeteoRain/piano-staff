import { describe, expect, it } from 'vitest'
import { BLACK_SPAN, keyboardLayout, toMidi, UNITS } from './layout'

describe('toMidi', () => {
  it('orders keys by pitch', () => {
    expect(toMidi('C0')).toBe(0)
    expect(toMidi('C#4')).toBe(49)
    expect(toMidi('B3')).toBe(47)
  })
  it('rejects anything but a sharp key name with octave', () => {
    expect(() => toMidi('Db4')).toThrowErrorMatchingInlineSnapshot(`[Error: Not a key name: Db4]`)
  })
})

describe('keyboardLayout', () => {
  it('lays out one octave as 7 white and 5 black keys', () => {
    const k = keyboardLayout('C4', 'B4')
    expect(k.whites.map((w) => w.id)).toEqual([
      'C4',
      'D4',
      'E4',
      'F4',
      'G4',
      'A4',
      'B4',
    ])
    expect(k.blacks.map((b) => b.id)).toEqual([
      'C#4',
      'D#4',
      'F#4',
      'G#4',
      'A#4',
    ])
    expect(k.columns).toBe(7 * UNITS)
  })

  it('centres each black key over the boundary after its white key', () => {
    const k = keyboardLayout('C4', 'B4')
    const col = Object.fromEntries(k.blacks.map((b) => [b.name, b.col]))
    // the C|D boundary is column 10
    expect(col['C#']).toBe(UNITS - BLACK_SPAN / 2)
    expect(col['A#']).toBe(6 * UNITS - BLACK_SPAN / 2)
  })

  it('leaves out a black key at either end of the range', () => {
    expect(keyboardLayout('C#4', 'E4').whites.map((w) => w.id)).toEqual([
      'D4',
      'E4',
    ])
    expect(keyboardLayout('C#4', 'E4').blacks.map((b) => b.id)).toEqual(['D#4'])
    expect(keyboardLayout('C4', 'C#5').blacks.at(-1)!.id).toBe('A#4')
  })

  it('spans octaves with their numbers', () => {
    const k = keyboardLayout('C2', 'C7')
    expect(k.whites).toHaveLength(36)
    expect(k.blacks).toHaveLength(25)
    expect(k.whites.at(-1)!.id).toBe('C7')
  })
})
