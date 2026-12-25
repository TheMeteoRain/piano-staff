import { topicSheet, type DrillId, type ExerciseMode } from '@piano-staff/core'
import { openPage } from '@/shared/lib/navigation'

/** Opens a topic's mode over Exercises: its cheat sheet (told the topic),
 * its flash cards or its game. The game leaves the stack once its results
 * open, so back from them goes to Exercises. */
export function openTopic(id: DrillId, mode: ExerciseMode) {
  if (mode === 'look')
    openPage('cheat-sheet', 'exercises', {
      props: { sheet: topicSheet(id), topic: id },
    })
  else if (mode === 'cards')
    openPage('flash-cards', 'exercises', { props: { drill: id } })
  else openPage('game', 'exercises', { props: { drill: id }, passing: true })
}
