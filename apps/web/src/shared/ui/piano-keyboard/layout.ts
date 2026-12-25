const CHROMA = ['C', 'C#', 'D', 'D#', 'E', 'F', 'F#', 'G', 'G#', 'A', 'A#', 'B']

export interface PianoKey {
  /** name and octave, e.g. "C4", "F#3" */
  id: string
  /** name without octave, e.g. "C", "F#" */
  name: string
}

export interface BlackKey extends PianoKey {
  /** left edge and width in % of the keyboard width */
  left: number
  width: number
}

/** MIDI-style number of a key name like "C4" or "F#3" (C4 = 48 here; only
 * the order matters). Throws on anything else. */
export function toMidi(note: string): number {
  const m = note.match(/^([A-G]#?)(-?\d+)$/)
  if (!m) throw new Error(`Not a key name: ${note}`)
  return parseInt(m[2], 10) * 12 + CHROMA.indexOf(m[1])
}

/** The keys from `from` to `to` inclusive. White keys share the width
 * equally; each black key sits centred over the boundary after the white key
 * a semitone below it, 60% of a white key wide. A black key at either end of
 * the range is left out, since it would hang off the keyboard. */
export function layoutKeys(from: string, to: string) {
  const lo = toMidi(from)
  const hi = toMidi(to)
  const whites: PianoKey[] = []
  const rawBlacks: (PianoKey & { afterIndex: number })[] = []
  for (let mi = lo; mi <= hi; mi++) {
    const name = CHROMA[((mi % 12) + 12) % 12]
    const id = `${name}${Math.floor(mi / 12)}`
    if (!name.includes('#')) whites.push({ id, name })
    else if (whites.length && mi < hi)
      rawBlacks.push({ id, name, afterIndex: whites.length - 1 })
  }
  const whiteWidth = 100 / (whites.length || 1)
  const blackWidth = whiteWidth * 0.6
  const blacks: BlackKey[] = rawBlacks.map(({ id, name, afterIndex }) => ({
    id,
    name,
    left: (afterIndex + 1) * whiteWidth - blackWidth / 2,
    width: blackWidth,
  }))
  return { whites, blacks }
}
