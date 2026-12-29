import { SCHEMA_VERSION } from './piece'
import {
  clefOf,
  drill,
  drillItems,
  majorKey,
  parseChord,
  shortLabel,
  staffPlace,
  type DrillId,
  type DrillKind,
} from './drills'
import type { Answer, Round } from './drill-round'

/** A round of a drill, finished or left early. Records follow the same rules as pieces:
 * client id, timestamps, never hard-deleted, versioned. */
export interface DrillResult {
  id: string
  drill: DrillId
  /** a flash card deck (flash-cards.ts): played, but never the drill's
   * score; missing for a played round */
  mode?: 'cards'
  /** left before its last question: its misses and time count, but it has
   * no score */
  unfinished?: true
  startedAt: string
  finishedAt: string
  /** questions answered (or timed out) */
  asked: number
  correct: number
  /** every answer in order: per-item misses and time come from these */
  answers: Answer[]
  createdAt: string
  updatedAt: string
  deleted: boolean
  schemaVersion: number
}

export function newDrillResult(
  round: Round,
  startedAt: Date,
  finishedAt = new Date(),
): DrillResult {
  const at = finishedAt.toISOString()
  return {
    id: crypto.randomUUID(),
    drill: round.drill,
    ...(!round.over() && { unfinished: true as const }),
    startedAt: startedAt.toISOString(),
    finishedAt: at,
    asked: round.answers.length,
    correct: round.correct(),
    answers: [...round.answers],
    createdAt: at,
    updatedAt: at,
    deleted: false,
    schemaVersion: SCHEMA_VERSION,
  }
}

/** Share of right answers, 0–1 (0 for an empty round). */
export const accuracy = (r: Pick<DrillResult, 'asked' | 'correct'>) =>
  r.asked === 0 ? 0 : r.correct / r.asked

/** A result's score as a whole percentage. */
export const percent = (r: Pick<DrillResult, 'asked' | 'correct'>) =>
  Math.round(accuracy(r) * 100)

export const durationMs = (r: DrillResult) =>
  Date.parse(r.finishedAt) - Date.parse(r.startedAt)

/** "2 min 24 s", "48 s" */
export function durationLabel(ms: number): string {
  const s = Math.round(ms / 1000)
  return s < 60 ? `${s} s` : `${Math.floor(s / 60)} min ${s % 60} s`
}

export interface ItemTally {
  item: string
  asked: number
  right: number
}

/** How often each item was asked and answered right, in first-asked order. */
export function itemTallies(answers: readonly Answer[]): ItemTally[] {
  const tallies = new Map<string, ItemTally>()
  for (const a of answers) {
    const t = tallies.get(a.item) ?? { item: a.item, asked: 0, right: 0 }
    t.asked++
    if (a.correct) t.right++
    tallies.set(a.item, t)
  }
  return [...tallies.values()]
}

/** The items missed at least once, most missed first. */
export const missedItems = (answers: readonly Answer[]) =>
  itemTallies(answers)
    .filter((t) => t.right < t.asked)
    .sort((a, b) => b.asked - b.right - (a.asked - a.right))

/** Right answers in a row a missed item needs before it stops coming up
 * more often. */
export const REVISIT_STREAK = 3
/** How much more often a missed item comes up. */
export const MISS_WEIGHT = 3

/** Items of a drill still to revisit: missed, and not yet answered right
 * REVISIT_STREAK times in a row since, over every stored round. */
export function itemsToRevisit(results: DrillResult[], id: DrillId): string[] {
  const streaks = new Map<string, number>()
  const rounds = results
    .filter((r) => r.drill === id && r.mode !== 'cards')
    .sort((a, b) => a.finishedAt.localeCompare(b.finishedAt))
  for (const round of rounds)
    for (const a of round.answers) {
      if (!a.correct) streaks.set(a.item, 0)
      else if (streaks.has(a.item)) {
        const streak = streaks.get(a.item)! + 1
        if (streak >= REVISIT_STREAK) streaks.delete(a.item)
        else streaks.set(a.item, streak)
      }
    }
  return [...streaks.keys()]
}

/** Weights for the next round (spaced repetition): items to revisit come up
 * MISS_WEIGHT times as often, inside the full mix. */
export function missWeights(
  results: DrillResult[],
  id: DrillId,
): Record<string, number> {
  return Object.fromEntries(
    itemsToRevisit(results, id).map((item) => [item, MISS_WEIGHT]),
  )
}

/** Rounds played to the end: scores and "last time" never come from flash
 * card decks or rounds left early. */
export const scored = (results: DrillResult[]) =>
  results.filter((r) => r.mode !== 'cards' && !r.unfinished)

const newestFirst = (a: DrillResult, b: DrillResult) =>
  b.finishedAt.localeCompare(a.finishedAt)

/** The newest result of a drill. */
export const lastResult = (results: DrillResult[], id: DrillId) =>
  scored(results).filter((r) => r.drill === id).sort(newestFirst)[0]

/** The result of the same drill before this one. */
export const previousResult = (results: DrillResult[], result: DrillResult) =>
  scored(results)
    .filter((r) => r.drill === result.drill && r.finishedAt < result.finishedAt)
    .sort(newestFirst)[0]

/** Rounds and flash card decks finished in the last seven days. */
export const playedThisWeek = (results: DrillResult[], now = new Date()) =>
  results.filter(
    (r) =>
      !r.unfinished &&
      now.getTime() - Date.parse(r.finishedAt) < 7 * 86_400_000,
  ).length

/** The drill whose last result is lowest: "your weakest drill right now".
 * Undefined before the first round. */
export function weakestDrill(results: DrillResult[]): DrillResult | undefined {
  const latest = new Map<DrillId, DrillResult>()
  for (const r of scored(results).sort(newestFirst))
    if (!latest.has(r.drill)) latest.set(r.drill, r)
  return [...latest.values()].sort((a, b) => accuracy(a) - accuracy(b))[0]
}

const MONTHS = 'Jan Feb Mar Apr May Jun Jul Aug Sep Oct Nov Dec'.split(' ')
const day = (d: Date) =>
  new Date(d.getFullYear(), d.getMonth(), d.getDate()).getTime()

/** When a round was played, in the device's time zone: "Today",
 * "Yesterday", "3 days ago", "Last week", "12 Oct". */
export function playedLabel(finishedAt: string, now = new Date()): string {
  const played = new Date(finishedAt)
  const days = Math.round((day(now) - day(played)) / 86_400_000)
  if (days <= 0) return 'Today'
  if (days === 1) return 'Yesterday'
  if (days < 7) return `${days} days ago`
  if (days < 14) return 'Last week'
  const date = `${played.getDate()} ${MONTHS[played.getMonth()]}`
  return played.getFullYear() === now.getFullYear()
    ? date
    : `${date} ${played.getFullYear()}`
}

/** "E2", "E2 and F2", "E2, F2 and C4" */
export const andList = (names: string[]) =>
  names.length <= 1
    ? (names[0] ?? '')
    : `${names.slice(0, -1).join(', ')} and ${names[names.length - 1]}`

/** The line under "Ask my misses more often": which items come up more
 * often, or that none do. This round's misses (`missed`) are named first,
 * up to three, and the rest counted: "F4, G4 and 3 more". */
export function revisitLine(
  id: DrillId,
  items: string[],
  missed: string[] = [],
): string {
  const until = `until you get each right ${REVISIT_STREAK} times in a row`
  if (items.length === 0)
    return `Nothing to revisit now. Missed ${drill(id)!.noun}s come up more often ${until}`
  const now = missed.filter((item) => items.includes(item))
  const named = now.length
    ? now.slice(0, 3)
    : items.slice(0, items.length > 4 ? 3 : 4)
  const names = named.map((item) => shortLabel(id, item))
  const rest = items.length - named.length
  const shown = rest
    ? `${names.join(', ')} and ${rest} more`
    : andList(names)
  return `${shown} come up more often ${until}`
}

const COUNTS = ['', 'one', 'two', 'three', 'four', 'five', 'six', 'seven']

/** What a round's misses have in common that some of its right answers
 * don't, for the line over the results: ["All three misses had ", "4 or
 * more accidentals"]. Key signatures: 3 or more accidentals; notes: all on
 * lines, in spaces or outside the staff; chords: all minor or all major.
 * Undefined with fewer than two missed items, no item always right, or no
 * such pattern. */
export function missInsight(result: DrillResult): [string, string] | undefined {
  const tallies = itemTallies(result.answers)
  const missed = tallies.filter((t) => t.right < t.asked).map((t) => t.item)
  const right = tallies.filter((t) => t.right === t.asked).map((t) => t.item)
  if (missed.length < 2 || right.length === 0) return undefined
  const lead =
    missed.length === 2
      ? 'Both misses'
      : `All ${COUNTS[missed.length] ?? missed.length} misses`
  const id = result.drill
  const kind = drill(id)!.kind

  if (kind === 'keys') {
    const count = (item: string) => Math.abs(majorKey(item).accidentals)
    const least = Math.min(...missed.map(count))
    return least >= 3 && right.some((item) => count(item) < least)
      ? [`${lead} had `, `${least} or more accidentals`]
      : undefined
  }

  const group =
    kind === 'chords'
      ? (item: string) => `${parseChord(item).quality} chords`
      : (item: string) => {
          const place = staffPlace(item, clefOf(id, item))
          if (/ledger|the staff/.test(place)) return 'outside the staff'
          return place.endsWith('line') ? 'on lines' : 'in spaces'
        }
  const shared = group(missed[0]!)
  return missed.every((item) => group(item) === shared) &&
    right.some((item) => group(item) !== shared)
    ? [`${lead} were `, shared]
    : undefined
}

/** Every item a round asked with its tally, in the drill's own order: low
 * to high, around the circle of fifths, by root. */
export function everyItem(result: DrillResult): ItemTally[] {
  const order = drillItems(result.drill)
  return itemTallies(result.answers).sort(
    (a, b) => order.indexOf(a.item) - order.indexOf(b.item),
  )
}

/** How everyItem orders a drill's items, for its heading. */
export const ITEM_ORDER: Record<DrillKind, string> = {
  notes: 'low to high',
  keys: 'in circle-of-fifths order',
  chords: 'by root',
}
