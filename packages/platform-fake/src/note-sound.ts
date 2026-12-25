import type { NoteSound } from '@piano-staff/core'

export interface FakeNoteSound extends NoteSound {
  /** every play, in order */
  readonly played: number[][]
}

export function fakeNoteSound(): FakeNoteSound {
  const played: number[][] = []
  return {
    played,
    load: async () => {},
    play: (pitches) => void played.push(pitches),
  }
}
