import { midiAnswer } from './drills'
import type { Part, PlaybackNote } from './score'

/** The keyboard under the falling notes: the piece's range rounded out to
 * whole octaves, C to C, at least two octaves and never past the 88 keys
 * (A0–C8), so every note has its key (DESIGN.md, Falling-Notes View). Past
 * `maxOctaves` (a phone held upright shows four) it keeps the octaves that
 * hold the most notes. `octaves` is the whole piece's span either way. Key
 * names as the on-screen piano takes them ("C2"). */
export function fallingRange(
  notes: PlaybackNote[],
  maxOctaves = Infinity,
): { from: string; to: string; low: number; high: number; octaves: number } {
  const pitches = notes.map((n) => n.pitch)
  let low = Math.floor(Math.min(...pitches, 60) / 12) * 12
  let high = Math.ceil((Math.max(...pitches, 60) + 1) / 12) * 12
  while (high - low < 24) {
    if (low > 24) low -= 12
    else high += 12
  }
  const octaves = Math.round((Math.min(high, C8) - Math.max(low, A0)) / 12)
  if ((high - low) / 12 > maxOctaves) {
    let most = -1
    let best = low
    for (let start = low; start + maxOctaves * 12 <= high; start += 12) {
      const held = pitches.filter(
        (p) => p >= start && p <= start + maxOctaves * 12,
      ).length
      if (held > most) [best, most] = [start, held]
    }
    low = best
    high = best + maxOctaves * 12
  }
  low = Math.max(low, A0)
  high = Math.min(high, C8)
  return { from: midiAnswer(low), to: midiAnswer(high), low, high, octaves }
}

const A0 = 21
const C8 = 108

/** The notes that fall: the piano's two hands. A score with no grand staff
 * (a single-staff melody) has no hands, so all its notes fall in the right
 * hand's colour; a song's voice never falls. */
export function fallingNotes(
  notes: PlaybackNote[],
  parts: Part[],
): PlaybackNote[] {
  if (parts.includes('rh') || parts.includes('lh'))
    return notes.filter((n) => n.part !== 'other')
  return notes.map((n) => ({ ...n, part: 'rh' }))
}

/** Where a key's column is, as shares of the keyboard's width: white keys
 * share the width equally, a black key is 60% of a white key centred over
 * the boundary after the white key below it (the on-screen piano's layout). */
export function keyColumn(pitch: number, low: number, high: number) {
  const isBlack = (p: number) => [1, 3, 6, 8, 10].includes(((p % 12) + 12) % 12)
  let whites = 0
  for (let p = low; p <= high; p++) if (!isBlack(p)) whites++
  let before = 0
  for (let p = low; p < pitch; p++) if (!isBlack(p)) before++
  const white = 1 / whites
  return isBlack(pitch)
    ? { left: before * white - white * 0.3, width: white * 0.6, black: true }
    : { left: before * white, width: white, black: false }
}

/** The notes whose keys are down at some point between two times (the
 * written length: the falling notes show keys, not the pedal's sustain), in
 * time order (`notes` is in time order, as PlaybackScore keeps them). */
export function notesBetween(
  notes: PlaybackNote[],
  fromMs: number,
  toMs: number,
  longestMs: number,
): PlaybackNote[] {
  // the first note that could still sound at fromMs
  let lo = 0
  let hi = notes.length
  while (lo < hi) {
    const mid = (lo + hi) >> 1
    if (notes[mid]!.timeMs < fromMs - longestMs) lo = mid + 1
    else hi = mid
  }
  const found: PlaybackNote[] = []
  for (let i = lo; i < notes.length && notes[i]!.timeMs < toMs; i++) {
    const n = notes[i]!
    if (n.timeMs + n.keyMs > fromMs) found.push(n)
  }
  return found
}

/** The notes to draw in a stretch of the lane. `emptyToMs`: a lead-in leaves
 * the lane empty up to there, so a note held over it is only its rest. */
export function laneNotes(
  notes: PlaybackNote[],
  fromMs: number,
  toMs: number,
  longestMs: number,
  emptyToMs = -Infinity,
): PlaybackNote[] {
  return notesBetween(
    notes,
    Math.max(fromMs, emptyToMs),
    toMs,
    longestMs,
  ).map((n) =>
    n.timeMs >= emptyToMs
      ? n
      : { ...n, timeMs: emptyToMs, keyMs: n.timeMs + n.keyMs - emptyToMs },
  )
}

/** The keys down at a time, by key name, with the hand that plays them; a
 * muted hand lights no keys. */
export function litKeys(
  notes: PlaybackNote[],
  timeMs: number,
  longestMs: number,
  muted: { rh: boolean; lh: boolean },
): Record<string, 'lit-right' | 'lit-left'> {
  const keys: Record<string, 'lit-right' | 'lit-left'> = {}
  for (const n of notesBetween(notes, timeMs, timeMs + 0.001, longestMs)) {
    const part: Part = n.part
    if (part === 'other' || muted[part]) continue
    keys[midiAnswer(n.pitch)] = part === 'rh' ? 'lit-right' : 'lit-left'
  }
  return keys
}
