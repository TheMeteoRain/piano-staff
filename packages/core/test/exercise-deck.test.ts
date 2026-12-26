import { describe, expect, it } from 'vitest'
import {
  DECK_TOPICS,
  howItWorks,
  modesInOrder,
  roundLine,
  tapHint,
} from '../src'

const settings = { roundLength: 20, noteAnswerSeconds: 5, ownPace: false }
const item = (id: string) =>
  DECK_TOPICS.flatMap((t) => t.items).find((i) => i.id === id)!

describe('the exercises', () => {
  it('has a section for each subject', () => {
    expect(DECK_TOPICS.map((t) => [t.name, t.items.map((i) => i.name)])).toEqual([
      ['Reading music', ['Treble clef', 'Bass clef', 'Grand staff', 'Chords']],
      [
        'Keys and scales',
        ['Sharps', 'Flats', 'All keys', 'Circle of fifths', 'Chords and scales'],
      ],
    ])
  })

  it('lists Play first and says what a tap does', () => {
    expect(modesInOrder('notes-treble')).toEqual(['play', 'cards', 'look'])
    expect(modesInOrder('keys-sharps')).toEqual(['cards', 'look'])
    expect(tapHint('chords-triads')).toBe('Tap to play')
    expect(tapHint('keys-flats')).toBe('Tap to select mode')
  })

  it('follows the round settings, at your own pace for note drills only', () => {
    expect(roundLine(item('notes-bass'), settings)).toBe(
      '20 notes a round · 5 s each · both set in Settings',
    )
    const own = { ...settings, ownPace: true }
    expect(roundLine(item('notes-bass'), own)).toContain('at your own pace')
    expect(howItWorks(item('chords-triads'), own)).toContain('before time runs out')
    expect(roundLine(item('keys-mixed'), settings)).toBeUndefined()
    expect(howItWorks(item('circle-of-fifths'), settings)).toMatch(/^Majors/)
  })
})
