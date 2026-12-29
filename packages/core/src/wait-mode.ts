import { midiAnswer, spell } from './drills'
import type { Onset, Part, PlaybackNote } from './score'

/** A stop in wait mode: the keys the learner plays at one moment of the
 * piece (one note or a chord), and those already played. */
export interface WaitStop {
  timeMs: number
  pitches: number[]
  /** the keys' names as the score writes them ("A♭4"), low to high */
  names: string[]
  played: number[]
  /** a rolled chord: its keys may go down and up one after another */
  rolled?: boolean
}

type Muted = Record<Exclude<Part, 'other'>, boolean>

/** The Hands tool's choice, worded by what the learner does: with wait
 * mode off the hands they hear, with it on the hands they play. */
export type Hands = 'both' | 'rh' | 'lh'

/** The hands the app leaves silent. Wait mode off: the hand not chosen
 * (Right = only the right hand sounds). Wait mode on: the learner's own
 * hands, so the app plays the other one and nothing for Both. */
export const handsMuted = (hands: Hands, wait: boolean): Muted =>
  wait
    ? { rh: hands !== 'lh', lh: hands !== 'rh' }
    : { rh: hands === 'lh', lh: hands === 'rh' }

/** The hand that is not the learner's to play, drawn faded (30%) and never
 * lighting keys, whether it is muted or the app plays it. */
export const handsFaded = (hands: Hands): Muted => ({
  rh: hands === 'lh',
  lh: hands === 'rh',
})

/** Why the Hands tool has nothing to choose in a score of `staves` staves. */
export const noHandsLine = (staves: number) =>
  staves > 1
    ? 'The hands can’t be told apart in this score'
    : 'This score has one staff, so there are no hands to choose'

// notes starting this close together are one chord
export const CHORD_MS = 20

/** Whether the learner plays a hand: the muted hand is left to the learner,
 * and with neither (or both) muted the learner plays both. */
export const learnerPlays = (part: Part, muted: Muted) =>
  part !== 'other' && (muted[part] || muted.rh === muted.lh)

/** The notes in the order the learner is asked for them: those of a rolled
 * chord together, when the chord begins. */
export const askedTogether = (notes: PlaybackNote[]): PlaybackNote[] =>
  notes.some((n) => n.chordMs !== undefined)
    ? notes
        .map((n) => ({ ...n, timeMs: n.chordMs ?? n.timeMs }))
        .sort((a, b) => a.timeMs - b.timeMs)
    : notes

/** The engraved notes, by id, of the stop at `timeMs`. */
export const notesOfStop = (onsets: Onset[], timeMs: number): string[] =>
  onsets.flatMap((o) =>
    o.notes.filter(
      (id) => Math.abs((o.rolled?.[id] ?? o.timeMs) - timeMs) < CHORD_MS,
    ),
  )

/** The first stop at or after `fromMs`: the earliest note the learner plays,
 * with every key the learner strikes within CHORD_MS of it. `notes` are in
 * time order, as askedTogether gives them. In a score without hands (one
 * staff, or hands that can't be told apart) the learner plays every note. */
export function nextStop(
  notes: PlaybackNote[],
  fromMs: number,
  muted: Muted,
  hasHands = true,
): WaitStop | undefined {
  let lo = 0
  let hi = notes.length
  while (lo < hi) {
    const mid = (lo + hi) >> 1
    if (notes[mid]!.timeMs < fromMs) lo = mid + 1
    else hi = mid
  }
  let first: number | undefined
  // each key with its written name
  const pitches = new Map<number, string>()
  let rolled = false
  for (let i = lo; i < notes.length; i++) {
    const n = notes[i]!
    if (first !== undefined && n.timeMs >= first + CHORD_MS) break
    if (hasHands && !learnerPlays(n.part, muted)) continue
    first ??= n.timeMs
    rolled ||= n.chordMs !== undefined
    if (!pitches.has(n.pitch))
      pitches.set(n.pitch, n.name ?? spell(midiAnswer(n.pitch)))
  }
  const keys = [...pitches.keys()].sort((a, b) => a - b)
  return first === undefined
    ? undefined
    : {
        timeMs: first,
        pitches: keys,
        names: keys.map((p) => pitches.get(p)!),
        played: [],
        ...(rolled && { rolled }),
      }
}

/** What the wait mode pill asks for: "Play C4 to go on", "Play A♭4, C5 and
 * F5 together to go on"; a rolled chord's keys needn't go down together. */
export function waitLabel({
  names,
  rolled,
}: Pick<WaitStop, 'names' | 'rolled'>): string {
  const before = [...names]
  const last = before.pop()
  return before.length
    ? `Play ${before.join(', ')} and ${last} ${rolled ? '' : 'together '}to go on`
    : `Play ${last} to go on`
}
