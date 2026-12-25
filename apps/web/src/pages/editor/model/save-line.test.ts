import { describe, expect, it } from 'vitest'
import { draftTime, saveLine } from './save-line'

describe('the save line', () => {
  it('says where the piece stands', () => {
    expect(saveLine('Editing', 'saved')).toBe('Editing · no changes yet')
    expect(saveLine('Editing', 'unsaved')).toBe('Editing · unsaved changes')
    expect(
      saveLine('Transcribed by Maestro 3', 'saved', new Date(2026, 9, 28, 14, 32)),
    ).toBe('Transcribed by Maestro 3 · saved at 14:32')
    expect(saveLine('Editing', 'failed')).toBe('Couldn’t save · try again')
  })

  it('dates a draft today, yesterday or by the day', () => {
    const now = new Date(2026, 9, 28, 16, 0)
    expect(draftTime(new Date(2026, 9, 28, 14, 32), now)).toBe('today at 14:32')
    expect(draftTime(new Date(2026, 9, 27, 9, 5), now)).toBe('yesterday at 09:05')
    expect(draftTime(new Date(2026, 9, 12, 18, 40), now)).toBe('12 Oct at 18:40')
  })
})
