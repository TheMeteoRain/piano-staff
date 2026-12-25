// The mark selected in select mode (DESIGN.md, Score editor › Marks): which
// mark of the model it is, its engraved elements, what the mark bar and the
// status line call it, and the edits on it (move, lengthen, flip, swap,
// delete), each keeping it selected where it went.
import { computed, shallowRef, type ShallowRef } from 'vue'
import {
  deleteMark,
  flipMark,
  markAt,
  marksOf,
  moveMark,
  resizeMark,
  scoreStaff,
  swapMark,
  withStarts,
  type EditScore,
  type Mark,
  type MarkRef,
  type Spot,
} from '@piano-staff/core/score-edit'
import type { SheetMark, SheetMarkMove } from '@/widgets/score-sheet'
import { beatOf, measureLabel } from './caret-view'
import { drawnMarks, idsOf, matchMarks } from './mark-hits'

const ARTICULATIONS: Record<string, string> = {
  staccato: 'Staccato',
  tenuto: 'Tenuto',
  accent: 'Accent',
  'strong-accent': 'Marcato',
  staccatissimo: 'Staccatissimo',
}
const capital = (s: string) => s.charAt(0).toUpperCase() + s.slice(1)

/** What the mark bar calls a mark: "Crescendo", "mf · dynamic". */
export function markName(mark: Mark): string {
  const s = mark.symbol
  switch (mark.family) {
    case 'dynamic':
      return `${s} · dynamic`
    case 'hairpin':
      return capital(s)
    case 'octave':
      return `${s} · octave line`
    case 'articulation':
      return ARTICULATIONS[s] ?? capital(s.replace(/-/g, ' '))
    case 'ornament':
      return capital(s.replace(/-mark$/, '').replace(/-/g, ' '))
    case 'fingering':
      return `Fingering ${s}`
    case 'text':
      return `“${s}” · text`
    case 'tempo':
      return `${s} · tempo`
    case 'chord':
      return `${s} · chord symbol`
    default:
      return capital(mark.family)
  }
}

/** A spot as the status line and the drag's card say it: "measure 6 · beat 1". */
export function spotText(score: EditScore, part: number, spot: Spot): string {
  const at = { part, staff: 1, voice: 1 as const, ...spot }
  return `measure ${measureLabel(score, at)} · beat ${beatOf(score, at)}`
}

/** Where a mark is: "measures 5–6" for a line across measures, else its
 * measure and beat. */
export function markPlace(score: EditScore, mark: Mark): string {
  const n = (measure: number) => measureLabel(score, { part: mark.part, staff: 1, voice: 1, tick: 0, measure })
  if (mark.end && mark.end.measure !== mark.measure)
    return `measures ${n(mark.measure)}–${n(mark.end.measure)}`
  if (mark.end) return `measure ${n(mark.measure)}`
  return spotText(score, mark.part, mark)
}

export const sideText = (mark: Mark) =>
  mark.placement === 'below' ? 'under the staff' : 'above the staff'

/** The note or rest an id names: where it starts. */
export function spotOf(score: EditScore, part: number, id: string): Spot | undefined {
  for (const [measure, m] of score.parts[part]!.measures.entries())
    for (const v of m.voices)
      for (const { event, start } of withStarts(v.events))
        if (event.notes.some((n) => n.id === id)) return { measure, tick: start }
  return undefined
}

/** The first note or rest starting at a spot on a staff (the last of the
 * measure, past its end). */
function eventIdAt(score: EditScore, mark: Mark): string | undefined {
  const m = score.parts[mark.part]!.measures[mark.measure]!
  let last: string | undefined
  for (const v of m.voices) {
    if (v.staff !== mark.staff) continue
    for (const { event, start } of withStarts(v.events)) {
      if (!event.ticks) continue
      if (start === mark.tick) return event.notes[0]?.id
      if (start < mark.tick) last = event.notes[0]?.id
    }
  }
  return last
}

/** The mark of a family and symbol on a staff at a spot, after an edit. */
const follow = (score: EditScore, was: Mark, at: Spot) =>
  marksOf(score).find(
    (m) =>
      m.family === was.family &&
      m.symbol === was.symbol &&
      m.part === was.part &&
      m.staff === was.staff &&
      m.measure === at.measure &&
      m.tick === at.tick,
  )?.ref

export function useMarkSelection(score: ShallowRef<EditScore | undefined>) {
  /** the engraved marks, by element id */
  const drawn = shallowRef(new Map<string, Mark>())
  const selected = shallowRef<MarkRef>()
  const mark = computed(() =>
    score.value && selected.value ? markAt(score.value, selected.value) : undefined,
  )
  /** the selected mark as the sheet draws it */
  const sheet = computed<SheetMark | undefined>(() => {
    const s = score.value
    const m = mark.value
    if (!s || !m) return undefined
    const ids = idsOf(drawn.value, m.ref)
    if (!ids.length) return undefined
    return {
      ids,
      staff: scoreStaff(s, m.part, m.staff),
      anchor: m.note ?? eventIdAt(s, m),
      line: !!m.end,
    }
  })

  return {
    mark,
    sheet,
    /** reads the engraved marks again, once the pages are drawn */
    read(root: Element | null | undefined) {
      const s = score.value
      drawn.value = root && s ? matchMarks(s, drawnMarks(root)) : new Map()
    },
    /** selects the mark drawn by an element; false when it is none */
    pick(id: string) {
      selected.value = drawn.value.get(id)?.ref
      return !!selected.value
    },
    clear: () => (selected.value = undefined),
    /** where a move would put the mark (or its end), as a spot */
    spotOf: (move: SheetMarkMove) => {
      const s = score.value
      const m = mark.value
      return s && m ? spotOf(s, m.part, move.event) : undefined
    },
    /** the score with the mark (or one end of a line) moved to a spot; the
     * mark stays selected */
    moved(s: EditScore, to: Spot, end?: 'start' | 'stop') {
      const m = mark.value
      if (!m) return s
      const next = end ? resizeMark(s, m, end, to) : moveMark(s, m, to)
      if (next !== s) selected.value = follow(next, m, end === 'stop' ? m : to) ?? m.ref
      return next
    },
    flipped: (s: EditScore) => (mark.value ? flipMark(s, mark.value) : s),
    swapped(s: EditScore, symbol: string) {
      const m = mark.value
      if (!m) return s
      const next = swapMark(s, m, symbol)
      if (m.ref.at === 'note')
        selected.value = follow(next, { ...m, symbol }, m) ?? m.ref
      return next
    },
    deleted(s: EditScore) {
      const m = mark.value
      selected.value = undefined
      return m ? deleteMark(s, m) : s
    },
  }
}
