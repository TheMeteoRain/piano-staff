import { describe, expect, it } from 'vitest'
import { DECK_TOPICS, modesInOrder } from '../src'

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

  it('lists Play first', () => {
    expect(modesInOrder('notes-treble')).toEqual(['play', 'cards', 'look'])
    expect(modesInOrder('keys-sharps')).toEqual(['cards', 'look'])
  })
})
