import type { SharedPiece, SharedScores } from '@piano-staff/core'

/** Shared with the pieces given; every score is the same small file. */
export function fakeSharedScores(
  pieces: SharedPiece[] = [],
  file: ArrayBuffer = new ArrayBuffer(0),
): SharedScores {
  return {
    pieces: async () => pieces,
    opening: async () => file.slice(0),
    file: async () => file.slice(0),
  }
}
