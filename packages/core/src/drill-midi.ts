import { heldChord, midiAnswer, type DrillKind } from './drills'
import type { MidiNoteEvent } from './ports/midi-input'

/**
 * Answers from a MIDI keyboard, for MidiInput.start. Note drills: each key
 * pressed answers with its own key ("E3"), which must be the note asked
 * (`exact`). Chord drills: the held keys answer once they make a major or
 * minor triad (any inversion or octave); fewer or other keys wait. Key
 * signatures take no MIDI answers. The game's grace windows drop a burst.
 */
export function midiAnswers(
  kind: DrillKind,
  onAnswer: (given: string, exact: boolean) => void,
): (event: MidiNoteEvent) => void {
  const held = new Set<number>()
  return (event) => {
    if (event.type === 'off') return void held.delete(event.pitch)
    held.add(event.pitch)
    if (kind === 'notes') onAnswer(midiAnswer(event.pitch), true)
    else if (kind === 'chords') {
      const chord = heldChord(held)
      if (chord) onAnswer(chord, false)
    }
  }
}
