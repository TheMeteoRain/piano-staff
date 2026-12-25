import { describe, expect, it } from 'vitest'
import { showOnPhone } from './on-phone'

describe('showOnPhone', () => {
  it('Auto needs phone width and a coarse pointer', () => {
    expect(showOnPhone('auto', true, true)).toBe(true)
    expect(showOnPhone('auto', true, false)).toBe(false)
    expect(showOnPhone('auto', false, true)).toBe(false)
    expect(showOnPhone('auto', false, false)).toBe(false)
  })

  it('Phone needs only phone width', () => {
    expect(showOnPhone('phone', true, false)).toBe(true)
    expect(showOnPhone('phone', true, true)).toBe(true)
    expect(showOnPhone('phone', false, true)).toBe(false)
    expect(showOnPhone('phone', false, false)).toBe(false)
  })

  it('Desktop never shows them', () => {
    expect(showOnPhone('desktop', true, true)).toBe(false)
    expect(showOnPhone('desktop', true, false)).toBe(false)
    expect(showOnPhone('desktop', false, true)).toBe(false)
  })
})
