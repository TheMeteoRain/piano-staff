// A palette tile dropped onto a note (DESIGN.md, Score editor › Palettes).
import { withStarts, type Caret, type EditScore } from '@piano-staff/core/score-edit'

/** What a dragged tile carries: its symbol's id. */
export const SYMBOL_DRAG = 'application/x-piano-staff-symbol'

/** The caret on the note (chord) with an id, selected; undefined when no
 * note of the first or second voice of a staff has it. */
export function noteCaret(score: EditScore, id: string): Caret | undefined {
  for (const [part, p] of score.parts.entries())
    for (const [measure, m] of p.measures.entries()) {
      const seen = new Map<number, number>()
      for (const v of m.voices) {
        const voice = (seen.get(v.staff) ?? 0) + 1
        seen.set(v.staff, voice)
        if (voice > 2) continue
        for (const { event, start } of withStarts(v.events))
          if (!event.grace && event.notes.some((n) => n.id === id && n.pitch))
            return {
              part,
              measure,
              staff: v.staff,
              voice: voice as 1 | 2,
              tick: start,
              selected: { measure, tick: start },
            }
      }
    }
  return undefined
}
