import { describe, expect, it } from 'vitest'
import { besideLine } from '../src/beside'

const sheet = { left: 0, right: 390 }

describe('besideLine', () => {
  it('sits to the right of the line', () => {
    expect(besideLine(100, 120, 40, sheet)).toBe(140)
  })
  it('flips to the left when the right would cross the edge', () => {
    expect(besideLine(300, 120, 40, sheet)).toBe(140)
  })
  it('is clamped 8px inside the edge when neither side fits', () => {
    expect(besideLine(200, 260, 40, sheet)).toBe(122)
    expect(besideLine(120, 260, 40, sheet)).toBe(122)
    expect(besideLine(-50, 60, 16, { left: 0, right: 1000 })).toBe(8)
  })
  it('starts 8px in when it is wider than the sheet', () => {
    expect(besideLine(200, 500, 40, sheet)).toBe(8)
  })
})
