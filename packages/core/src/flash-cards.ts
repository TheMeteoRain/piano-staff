// Flash cards: a drill's items as a shuffled, self-marked deck with no clock.
// A card marked "Not yet" the first time comes back once at the end. A
// finished deck is stored as a drill result in the cards mode, which counts
// as played but never as the topic's score (drill-result.ts, `scored`).
import { SCHEMA_VERSION } from './piece'
import { drillItems, shuffle, type DrillId, type Random } from './drills'
import type { Answer } from './drill-round'
import type { DrillResult } from './drill-result'

export interface Deck {
  drill: DrillId
  /** the cards in the order shown; not-yet cards join the end as marked */
  cards: string[]
  /** cards dealt at the start, before any came back */
  size: number
  /** the card showing now (cards.length once the deck is done) */
  at: number
  /** the mark each dealt card got the first time it showed */
  firstSight: Answer[]
  startedAt: Date
}

/** A deck of `items` (the drill's own by default), shuffled. */
export function newDeck(
  drill: DrillId,
  random: Random,
  items: readonly string[] = drillItems(drill),
  startedAt = new Date(),
): Deck {
  const cards = shuffle(items, random)
  return { drill, cards, size: cards.length, at: 0, firstSight: [], startedAt }
}

export const deckDone = (deck: Deck) => deck.at >= deck.cards.length

/** Marks the card showing now and moves to the next. A card not known the
 * first time it shows comes back once at the end. */
export function markCard(deck: Deck, knew: boolean): Deck {
  if (deckDone(deck)) return deck
  const item = deck.cards[deck.at]!
  const first = deck.at < deck.size
  return {
    ...deck,
    at: deck.at + 1,
    cards: first && !knew ? [...deck.cards, item] : deck.cards,
    firstSight: first
      ? [...deck.firstSight, { item, given: null, correct: knew, ms: 0 }]
      : deck.firstSight,
  }
}

/** Cards known at first sight. */
export const knewCount = (deck: Deck) =>
  deck.firstSight.filter((a) => a.correct).length

/** The end card's line for the cards that came back, none when none did. */
export function cameBackLine(deck: Deck): string | undefined {
  const n = deck.cards.length - deck.size
  return n ? `${n} came back a second time.` : undefined
}

/** The cards marked "Not yet" the first time, in the order they showed. */
export const notYetCards = (deck: Deck) =>
  deck.firstSight.filter((a) => !a.correct).map((a) => a.item)

/** A finished deck as a stored result: played, never scored. */
export function deckResult(deck: Deck, finishedAt = new Date()): DrillResult {
  const at = finishedAt.toISOString()
  return {
    id: crypto.randomUUID(),
    drill: deck.drill,
    mode: 'cards',
    startedAt: deck.startedAt.toISOString(),
    finishedAt: at,
    asked: deck.size,
    correct: knewCount(deck),
    answers: deck.firstSight,
    createdAt: at,
    updatedAt: at,
    deleted: false,
    schemaVersion: SCHEMA_VERSION,
  }
}
