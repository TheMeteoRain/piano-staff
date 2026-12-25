// The To check tab's rows (DESIGN.md, Score editor › To check): what each
// issue Maestro left is and where, worked out from the score now.

import type { Transcription } from '@piano-staff/core'
import { checks, type Check, type EditScore } from '@piano-staff/core/score-edit'
import { beatsText } from './caret-view'

export interface CheckRow extends Check {
  /** "Measure 7 doesn’t add up", "Measure 4 fixed" */
  what: string
  /** "4 of 3 beats · photo 2, line 2", "You changed 2 notes" */
  where: string
}

const plural = (n: number, word: string) => `${n} ${word}${n === 1 ? '' : 's'}`

/** "4 of 3 beats" */
export const offText = ({ beats, of }: { beats: number; of: number }) =>
  `${beatsText(beats)} of ${beatsText(of)} beat${of === 1 ? '' : 's'}`

/** "one beat too long", "1½ beats short" */
export function offBy({ beats, of }: { beats: number; of: number }): string {
  const by = Math.abs(beats - of)
  const amount = by === 1 ? 'one beat' : `${beatsText(by)} beats`
  return `${amount} ${beats > of ? 'too long' : 'short'}`
}

/** The rows of the To check tab, open ones first. */
export function checkRows(
  score: EditScore,
  imported: EditScore,
  transcription: Transcription,
): CheckRow[] {
  const measures = score.parts[0]!.measures
  const number = (i: number) => measures[i]?.attrs.number ?? String(i + 1)
  const span = (at: number[]) => {
    const first = number(at[0]!)
    const last = number(at.at(-1)!)
    return at.length > 1 ? `Measures ${first}–${last}` : `Measure ${first}`
  }
  const place = (c: Check) => {
    const line = c.line === undefined ? undefined : transcription.lines[c.line]
    return line ? `${line.name.toLowerCase()}, line ${line.line}` : ''
  }
  const joined = (...parts: string[]) => parts.filter(Boolean).join(' · ')
  return checks(score, imported, transcription).map((c): CheckRow => {
    if (c.kind === 'unsure') {
      const at = c.measures.length ? span(c.measures) : ''
      return c.open
        ? { ...c, what: `Maestro ${transcription.maestro} was less confident`, where: joined(at, place(c)) }
        : {
            ...c,
            what: `${at || 'Line'} checked`,
            where: c.measures.length > 1 ? 'You marked them as right' : 'You marked it as right',
          }
    }
    const name = c.measures.length ? number(c.measures[0]!) : (c.number ?? '')
    if (c.open)
      return { ...c, what: `Measure ${name} doesn’t add up`, where: joined(offText(c.off!), place(c)) }
    return {
      ...c,
      what: `Measure ${name} fixed`,
      where:
        c.changed === undefined
          ? 'You deleted it'
          : c.changed
            ? `You changed ${plural(c.changed, 'note')}`
            : 'It adds up now',
    }
  })
}

/** The open row Alt ↓ goes to from the caret's measure: the next one after
 * it, else the first. */
export function nextRow(rows: CheckRow[], measure: number): CheckRow | undefined {
  const open = rows.filter((r) => r.open && r.measures.length)
  return open.find((r) => r.measures[0]! > measure) ?? open[0]
}

/** The row the caret is in: an open one first. */
export const rowAt = (rows: CheckRow[], measure: number) =>
  rows.find((r) => r.open && r.measures.includes(measure)) ??
  rows.find((r) => r.measures.includes(measure))
