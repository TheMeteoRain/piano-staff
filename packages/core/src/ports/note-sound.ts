/** Single piano notes and chords outside a score: what a drill asked,
 * struck when it is answered. */
export interface NoteSound {
  /** Loads the piano for what the screen can strike (each entry is a note
   * or a chord), so the first note is not late; without it, any key. */
  load(sounds?: number[][]): Promise<void>
  /** Strikes MIDI pitches together and lets them ring briefly; a key not
   * loaded yet sounds as soon as its sample is in. */
  play(pitches: number[]): void
}
