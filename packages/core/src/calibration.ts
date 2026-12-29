// Finding a sound output's delay by tapping along: first to a click that is
// heard, then to a playhead that is seen. A learner taps a little early or
// late and the key or screen takes a moment too, the same in both rounds, so
// the difference between them is the sound's own delay.
import { PREFERENCE_RANGES } from './preferences'

export const CALIBRATION_BEAT_MS = 800
/** the taps in a row that have to agree */
export const CALIBRATION_TAPS = 8
// how far the middle one of them may be from their median
const STEADY_MS = 30
// a tap this much before a beat belongs to it, a later one to the beat before
const EARLY_MS = 200

const median = (values: number[]) => {
  const sorted = [...values].sort((a, b) => a - b)
  const half = sorted.length >> 1
  return sorted.length % 2 ? sorted[half]! : (sorted[half - 1]! + sorted[half]!) / 2
}

/** How long after its beat a tap came, `sinceMs` after the first beat. */
export const tapOffset = (sinceMs: number, beatMs = CALIBRATION_BEAT_MS) =>
  ((((sinceMs + EARLY_MS) % beatMs) + beatMs) % beatMs) - EARLY_MS

/** What the latest taps agree on, or undefined while they are too few or too
 * uneven. A stray one among them doesn't count. */
export function steadyOffset(offsets: number[]): number | undefined {
  if (offsets.length < CALIBRATION_TAPS) return undefined
  const latest = offsets.slice(-CALIBRATION_TAPS)
  const middle = median(latest)
  return median(latest.map((o) => Math.abs(o - middle))) <= STEADY_MS
    ? middle
    : undefined
}

/** The sound delay to set, from what the taps agreed on in both rounds. */
export function soundDelayFrom(heard: number, seen: number): number {
  const { min, max } = PREFERENCE_RANGES.soundDelayMs
  return Math.min(max, Math.max(min, Math.round((heard - seen) / 10) * 10))
}

/** A sound output as far as it can be told: by its name, where the learner
 * allowed that, else by the delay the system reports for it, which tells most
 * of them apart. */
export interface HeardOutput {
  name?: string
  reportedMs?: number
}
interface SoundOutput extends HeardOutput {
  delayMs: number
}
// reported delays this close are the same output: a reading varies a little
const SAME_MS = 40
const REMEMBERED = 8

function readOutputs(stored: string): SoundOutput[] {
  try {
    const outputs: unknown = JSON.parse(stored || '[]')
    return Array.isArray(outputs) ? (outputs as SoundOutput[]) : []
  } catch {
    return []
  }
}

const same = (a: HeardOutput) => (b: HeardOutput) =>
  a.name && b.name
    ? a.name === b.name
    : a.reportedMs !== undefined &&
      b.reportedMs !== undefined &&
      Math.abs(a.reportedMs - b.reportedMs) <= SAME_MS

/** The remembered outputs with this one, now in use, and its delay. */
export function rememberOutput(
  stored: string,
  { name, reportedMs }: HeardOutput,
  delayMs: number,
): string {
  const now: SoundOutput = {
    ...(name && { name }),
    ...(reportedMs !== undefined && { reportedMs: Math.round(reportedMs) }),
    delayMs,
  }
  return JSON.stringify(
    [...readOutputs(stored).filter((o) => !same(now)(o)), now].slice(-REMEMBERED),
  )
}

/** What to do about the output in use: suggest calibrating to a learner who
 * never set a delay; remember the output as the one in use; use the delay of
 * one known by name; or say that it changed, with the delay remembered for
 * one that reports the same. */
export function soundAdvice(
  stored: string,
  now: HeardOutput,
  delayMs: number,
):
  | 'calibrate'
  | 'remember'
  | { use: number }
  | { changed: true; delayMs?: number }
  | undefined {
  if (!now.name && now.reportedMs === undefined) return undefined
  const outputs = readOutputs(stored)
  const current = outputs.at(-1)
  if (!current) return delayMs === 0 ? 'calibrate' : 'remember'
  if (same(now)(current))
    return now.name && !current.name ? 'remember' : undefined
  const known = outputs.find(same(now))
  if (known?.delayMs === delayMs) return 'remember'
  if (known?.name && known.name === now.name) return { use: known.delayMs }
  return { changed: true, ...(known && { delayMs: known.delayMs }) }
}
