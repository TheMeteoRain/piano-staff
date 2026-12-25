import { describe, expect, it } from 'vitest'
import { pitchAtHeight } from '../src/score-edit'

const name = (p: { step: string; octave: number }) => `${p.step}${p.octave}`
// top line at 100, a staff space of 10
const at = (y: number, sign: string, line?: number, octaveChange?: number) =>
  name(pitchAtHeight(y, 100, 10, { sign, line, octaveChange }))

describe('pitchAtHeight', () => {
  it('reads the treble staff', () => {
    expect(at(100, 'G')).toBe('F5')
    expect(at(130, 'G')).toBe('G4')
    expect(at(140, 'G')).toBe('E4')
    // middle C on the first ledger line below, B3 just under it
    expect(at(150, 'G')).toBe('C4')
    expect(at(155, 'G')).toBe('B3')
    // a little off a line still reads as the line
    expect(at(132, 'G')).toBe('G4')
  })

  it('reads bass, alto and octave clefs', () => {
    expect(at(110, 'F')).toBe('F3')
    expect(at(90, 'F')).toBe('C4')
    expect(at(120, 'C')).toBe('C4')
    expect(at(130, 'G', 2, -1)).toBe('G3')
  })
})
