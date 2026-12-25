// What is left to check in a piece Maestro transcribed, worked out again
// from the score after every edit: a measure that doesn't add up is fixed
// once every voice of it adds up (or it is deleted); a line Maestro was
// less confident about stays until the learner marks it checked.

import type { Transcription } from '../transcription'
import { beatTicks, capacity, timesOf, voiceTicks } from './fill'
import { withStarts } from './caret'
import type { EditMeasure, EditScore } from './model'

/** How a measure of the first part is off: its voice furthest from the
 * measure's length, in the meter's beats ("4 of 3 beats"); none when every
 * voice with notes adds up. */
export function measureOff(
  score: EditScore,
  measure: number,
): { beats: number; of: number } | undefined {
  const part = score.parts[0]!
  const m = part.measures[measure]
  if (!m) return undefined
  const time = timesOf(part)[measure]!
  const of = capacity(m, time)
  let worst: number | undefined
  for (const v of m.voices) {
    if (!v.events.some((e) => e.notes.length)) continue
    const ticks = voiceTicks(v.events)
    if (ticks !== of && (worst === undefined || Math.abs(ticks - of) > Math.abs(worst - of)))
      worst = ticks
  }
  const beat = beatTicks(time)
  return worst === undefined ? undefined : { beats: worst / beat, of: of / beat }
}

// each note of a measure as where it starts, its pitch and its length
function noteKeys(m: EditMeasure): string[] {
  return m.voices.flatMap((v) =>
    withStarts(v.events).flatMap(({ event, start }) =>
      event.notes.flatMap((n) =>
        n.pitch
          ? [`${n.staff ?? v.staff}/${start}/${n.pitch.step}${n.pitch.alter ?? 0}${n.pitch.octave}/${event.ticks}`]
          : [],
      ),
    ),
  )
}

/** How many notes differ between two versions of a measure: the larger of
 * the notes gone and the notes added, so a note changed counts once. */
export function notesChanged(before: EditMeasure, after: EditMeasure): number {
  const left = noteKeys(before)
  let added = 0
  for (const key of noteKeys(after)) {
    const i = left.indexOf(key)
    if (i < 0) added++
    else left.splice(i, 1)
  }
  return Math.max(left.length, added)
}

/** One issue of a transcription as the score stands now. */
export interface Check {
  /** its index in Transcription.issues */
  issue: number
  kind: 'off' | 'unsure'
  /** still to fix or to mark checked */
  open: boolean
  /** the first part's indexes of its measures that are left */
  measures: number[]
  /** a measure that doesn't add up: how it is off now */
  off?: { beats: number; of: number }
  /** a fixed measure: the notes changed since it was imported; none when
   * it was deleted */
  changed?: number
  /** the transcribed line it is on (index into Transcription.lines) */
  line?: number
  /** the measure's number as imported, for a measure deleted since */
  number?: string
}

/** The transcription's issues against the score now: open ones first, each
 * group in the order of their measures. `imported` is the piece as Maestro
 * read it. */
export function checks(
  score: EditScore,
  imported: EditScore,
  transcription: Transcription,
): Check[] {
  const ids = score.parts[0]!.measures.map((m) => m.id)
  const at = (id: string) => ids.indexOf(id)
  const lineOf = (id: string) =>
    transcription.lines.findIndex((l) => l.measures.includes(id))
  const list = transcription.issues.map((issue, i): Check => {
    if (issue.kind === 'unsure')
      return {
        issue: i,
        kind: 'unsure',
        open: !issue.checked,
        measures: issue.measures.map(at).filter((k) => k >= 0),
        line: issue.line,
      }
    const k = at(issue.measure)
    const off = k >= 0 ? measureOff(score, k) : undefined
    const before = imported.parts[0]!.measures.find((m) => m.id === issue.measure)
    const line = lineOf(issue.measure)
    return {
      issue: i,
      kind: 'off',
      open: !!off,
      measures: k >= 0 ? [k] : [],
      ...(off && { off }),
      ...(!off && k >= 0 && before && { changed: notesChanged(before, score.parts[0]!.measures[k]!) }),
      ...(line >= 0 && { line }),
      ...(k < 0 && before?.attrs.number && { number: before.attrs.number }),
    }
  })
  const first = (c: Check) => c.measures[0] ?? Infinity
  return list.sort((a, b) => Number(b.open) - Number(a.open) || first(a) - first(b))
}
