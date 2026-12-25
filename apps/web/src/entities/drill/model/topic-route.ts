import type { RouteLocationRaw } from 'vue-router'
import { topicSheet, type DrillId, type ExerciseMode } from '@piano-staff/core'

/** Where a topic's mode lives: its cheat sheet (told the topic), its flash
 * cards or its game. */
export function topicRoute(id: DrillId, mode: ExerciseMode): RouteLocationRaw {
  if (mode === 'look')
    return {
      name: 'cheat-sheet',
      params: { sheet: topicSheet(id) },
      query: { topic: id },
    }
  return {
    name: mode === 'cards' ? 'flash-cards' : 'game',
    params: { drill: id },
  }
}
