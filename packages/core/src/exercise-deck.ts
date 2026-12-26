// Exercises: its sections and their cards, the modes a topic offers in the
// order a card lists them.
import { CHEAT_SHEETS, cheatSheet, type CheatSheet } from './cheat-sheets'
import { DRILLS, type Drill, type DrillId } from './drills'
import {
  EXERCISE_MODES,
  topicModes,
  topicSheet,
  type ExerciseMode,
} from './exercise-modes'

export interface DeckItem {
  id: string
  /** the card's name */
  name: string
  line: string
  drill?: Drill
  sheet?: CheatSheet
}

export interface DeckTopic {
  name: string
  line: string
  items: DeckItem[]
}

const fromDrill = (d: Drill): DeckItem => ({
  id: d.id,
  // "Sharps" for "Key signatures · Sharps"
  name: d.kind === 'keys' ? d.title.split(' · ')[1]! : d.name,
  line: d.description,
  drill: d,
})
const fromSheet = (s: CheatSheet): DeckItem => ({
  id: s.id,
  name: s.name,
  line: s.line,
  sheet: s,
})

/** The sections of Exercises by subject; how a card is practised is its
 * modes. */
export const DECK_TOPICS: DeckTopic[] = [
  {
    name: 'Reading music',
    line: 'Name what you see on the staff',
    items: DRILLS.filter((d) => d.kind !== 'keys').map(fromDrill),
  },
  {
    name: 'Keys and scales',
    line: 'Learn the keys and what belongs to them',
    items: [
      ...DRILLS.filter((d) => d.kind === 'keys').map(fromDrill),
      // Key signatures is the key topics' Look up
      ...CHEAT_SHEETS.filter((s) => s.id !== 'key-signatures').map(fromSheet),
    ],
  },
]

const ORDER: ExerciseMode[] = ['play', 'cards', 'look']

/** Play, Flash cards, Look up: the ones the topic has. */
export const modesInOrder = (id: DrillId) =>
  ORDER.filter((m) => topicModes(id).includes(m))

export const modeLabel = (mode: ExerciseMode) =>
  EXERCISE_MODES.find((m) => m.value === mode)!.label

/** The name of the cheat sheet Look up opens: "Notes on the staff". */
export const sheetName = (id: DrillId) => cheatSheet(topicSheet(id))!.name
