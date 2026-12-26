// Exercises: its sections and their cards, the modes a topic offers in the
// order a card lists them, and the texts the phone app's deck shows.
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

/** "Tap to select mode", or "Tap to play" when playing is the only mode. */
export function tapHint(id: DrillId) {
  return topicModes(id).length === 1 ? 'Tap to play' : 'Tap to select mode'
}

/** The Settings a card's texts follow. */
export interface RoundSettings {
  roundLength: number
  noteAnswerSeconds: number
  ownPace: boolean
}

const paced = (d: Drill, s: RoundSettings) => d.kind === 'notes' && s.ownPace

// what each cheat sheet shows and does
const SHEET_HOW: Record<string, string> = {
  'circle-of-fifths':
    'Majors round the outside, their relative minors inside. Tap a key to see its signature and hear its chord, or play a ring in turn.',
  'chords-and-scales':
    "Pick a chord, a scale or a key's degrees, then the key and type. It shows on the piano or the staff with its fingering; tap it to hear it.",
}

/** What a drill asks and how it is answered; key signatures have no Play,
 * so their text is about Look up and Flash cards. A cheat sheet says what
 * it shows and does. */
export function howItWorks(item: DeckItem, s: RoundSettings): string {
  const d = item.drill
  if (!d) return SHEET_HOW[item.id] ?? ''
  const when = paced(d, s) ? 'at your own pace' : 'before time runs out'
  if (d.kind === 'keys')
    return 'Look up shows every key with its signature. Flash cards show the signatures one at a time: name the key, then turn the card to check.'
  if (d.kind === 'chords')
    return `A major or minor triad appears on the staff. Name it ${when}: tap one of four chord names, or play it on a MIDI keyboard.`
  const staff =
    d.id === 'notes-mixed' ? 'the treble or the bass staff' : 'the staff'
  return `A note appears on ${staff}. Name it ${when}: tap its letter or its piano key, or play it on a MIDI keyboard.`
}

/** "20 notes a round · 5 s each · both set in Settings"; none without Play. */
export function roundLine(
  item: DeckItem,
  s: RoundSettings,
): string | undefined {
  const d = item.drill
  if (!d || d.kind === 'keys') return undefined
  const each = paced(d, s) ? 'at your own pace' : `${s.noteAnswerSeconds} s each`
  return `${s.roundLength} ${d.noun}s a round · ${each} · both set in Settings`
}
