import { describe, expect, it } from 'vitest'
import {
  cameBackLine,
  deckDone,
  deckResult,
  drillItems,
  lastResult,
  markCard,
  newDeck,
  newDrillResult,
  knewCount,
  notYetCards,
  playedThisWeek,
  seededRandom,
  startRound,
  weakestDrill,
  type Deck,
} from '../src'

const mark = (deck: Deck, ...knew: boolean[]) =>
  knew.reduce((d, k) => markCard(d, k), deck)

describe('flash card decks', () => {
  it('deals every item of the drill once, shuffled', () => {
    const deck = newDeck('keys-mixed', seededRandom(3))
    expect(deck.size).toBe(15)
    expect([...deck.cards].sort()).toEqual([...drillItems('keys-mixed')].sort())
    expect(deck.cards).not.toEqual(drillItems('keys-mixed'))
    expect(newDeck('notes-treble', seededRandom(3)).size).toBe(
      drillItems('notes-treble').length,
    )
    expect(newDeck('keys-sharps', seededRandom(1)).size).toBe(7)
  })

  it('brings a not-yet card back once, at the end', () => {
    let deck = newDeck('keys-sharps', seededRandom(1), ['G', 'D', 'A'])
    const [first, second, third] = deck.cards as [string, string, string]
    deck = mark(deck, true, false, true)
    expect(deck.cards).toEqual([first, second, third, second])
    expect(deckDone(deck)).toBe(false)
    // marked not yet again, it doesn't come back a second time
    deck = markCard(deck, false)
    expect(deckDone(deck)).toBe(true)
    expect(deck.cards).toHaveLength(4)
    expect(markCard(deck, true)).toBe(deck)
  })

  it('counts the first sight only', () => {
    const deck = mark(
      newDeck('keys-sharps', seededRandom(1), ['G', 'D', 'A']),
      false,
      true,
      false,
      true,
      true,
    )
    expect(deckDone(deck)).toBe(true)
    expect(knewCount(deck)).toBe(1)
    expect(notYetCards(deck)).toEqual([deck.cards[0], deck.cards[2]])
  })

  it('says how many cards came back, and nothing when none did', () => {
    const deck = newDeck('keys-sharps', seededRandom(1), ['G', 'D', 'A'])
    expect(cameBackLine(mark(deck, true, true, true))).toBeUndefined()
    expect(cameBackLine(mark(deck, true, false, true))).toBe(
      '1 came back a second time.',
    )
    expect(cameBackLine(mark(deck, false, false, true))).toBe(
      '2 came back a second time.',
    )
  })

  it('counts a deck as played but never as the score', () => {
    const now = new Date()
    const round = startRound('keys-mixed', { random: seededRandom(1), length: 1 })
    round.answer('nope', 100)
    const played = newDrillResult(round, now, now)
    const deck = deckResult(
      mark(newDeck('keys-mixed', seededRandom(2), ['G', 'D']), true, true),
      new Date(now.getTime() + 1000),
    )
    expect(deck).toMatchObject({ mode: 'cards', asked: 2, correct: 2 })
    expect(playedThisWeek([played, deck], now)).toBe(2)
    expect(lastResult([played, deck], 'keys-mixed')).toBe(played)
    expect(weakestDrill([deck])).toBeUndefined()
  })
})
