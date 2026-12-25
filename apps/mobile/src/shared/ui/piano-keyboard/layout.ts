// Key layout of the on-screen piano, as plain data the view draws on a grid
// (the web keyboard's layout, in grid columns instead of percentages). Every
// white key spans UNITS columns; each black key spans 60% of a white key,
// centred over the boundary after the white key a semitone below it.

export const UNITS = 10
export const BLACK_SPAN = 6
const CHROMA = ['C', 'C#', 'D', 'D#', 'E', 'F', 'F#', 'G', 'G#', 'A', 'A#', 'B']

export interface PianoKey {
  /** name and octave, e.g. "C4", "F#3" */
  id: string
  /** name without octave, e.g. "C", "F#" */
  name: string
  /** first grid column */
  col: number
}

export interface KeyboardLayout {
  whites: PianoKey[]
  blacks: PianoKey[]
  /** grid columns in total */
  columns: number
}

/** MIDI-style number of a key name like "C4" or "F#3" (only the order
 * matters). Throws on anything else. */
export function toMidi(note: string): number {
  const m = note.match(/^([A-G]#?)(-?\d+)$/)
  if (!m) throw new Error(`Not a key name: ${note}`)
  return parseInt(m[2]!, 10) * 12 + CHROMA.indexOf(m[1]!)
}

/** The keys from `from` to `to` inclusive. A black key at either end of the
 * range is left out, since it would hang off the keyboard. */
export function keyboardLayout(from: string, to: string): KeyboardLayout {
  const lo = toMidi(from)
  const hi = toMidi(to)
  const whites: PianoKey[] = []
  const blacks: PianoKey[] = []
  for (let mi = lo; mi <= hi; mi++) {
    const name = CHROMA[((mi % 12) + 12) % 12]!
    const id = `${name}${Math.floor(mi / 12)}`
    if (!name.includes('#'))
      whites.push({ id, name, col: whites.length * UNITS })
    else if (whites.length && mi < hi)
      blacks.push({
        id,
        name,
        col: whites.length * UNITS - BLACK_SPAN / 2,
      })
  }
  return { whites, blacks, columns: whites.length * UNITS }
}
