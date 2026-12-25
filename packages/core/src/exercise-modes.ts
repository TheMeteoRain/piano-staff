// Exercise modes: the topics that have more than one way in, and which ways
// each has. Look up opens the topic's cheat sheet, Flash cards a deck of its
// items, Play the drill. Key signature topics have no Play for now.
import { DRILLS, type Drill, type DrillId } from './drills'

export type ExerciseMode = 'look' | 'cards' | 'play'

export const EXERCISE_MODES: { value: ExerciseMode; label: string }[] = [
  { value: 'look', label: 'Look up' },
  { value: 'cards', label: 'Flash cards' },
  { value: 'play', label: 'Play' },
]

/** The staff topics, then the key signature topics. */
export const TOPICS: Drill[] = DRILLS.filter(
  (d) => d.kind === 'notes' || d.kind === 'keys',
)

export const isTopic = (id: string) => TOPICS.some((d) => d.id === id)

/** The modes a drill offers; Theory's chords only play. */
export const topicModes = (id: DrillId): ExerciseMode[] =>
  id.startsWith('keys')
    ? ['look', 'cards']
    : id.startsWith('chords')
      ? ['play']
      : ['look', 'cards', 'play']

/** A topic's name in the switcher and on its Exercises card: "Grand staff",
 * "Key signatures: sharps". */
export const topicName = (d: Drill) =>
  d.id === 'notes-mixed' ? 'Grand staff' : d.name

/** The cheat sheet a topic's Look up opens. */
export const topicSheet = (id: DrillId) =>
  id.startsWith('keys') ? 'key-signatures' : 'notes-on-the-staff'
