// The icon each mode has in a topic's menu (TopicMenu) and sheet
// (TopicSheet); the modes and their order come from core (exercise-deck.ts).
import type { ExerciseMode } from '@piano-staff/core'
import type { IconName } from '@/shared/ui/icon'

export const MODE_ICON: Record<ExerciseMode, IconName> = {
  look: 'book-open',
  cards: 'cards',
  play: 'play',
}
