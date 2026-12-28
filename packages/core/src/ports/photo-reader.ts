import type { ReadDetails } from '../piece-details'

/** A whole line of music (a system) found in a photo, in the photo's own
 * pixels: the corners of its straightened box, top-left clockwise. */
export interface FoundLine {
  corners: [[number, number], [number, number], [number, number], [number, number]]
}

/** What the reader sees in one photo before reading it (Arrange's quality
 * hint, the camera's outlines). A photo with a warning can still be read. */
export interface PhotoCheck {
  /** the whole lines in view; a line cut by the frame is left out */
  lines: FoundLine[]
  /** null when the photo looks fine */
  warning: 'blurry' | 'cut-off' | 'no-music' | null
}

/** The reading steps, in order (DESIGN.md, Import from photos · reading). */
export type ReadingStep =
  | 'photos'
  | 'lines'
  | 'straighten'
  | 'notes'
  | 'checking'
  | 'ready'

export interface ReadingProgress {
  step: ReadingStep
  /** the photo a per-photo step is on, 1-based */
  photo?: number
  /** how far the whole reading is, 0–1 */
  share: number
  /** whole lines found so far, across the photos */
  lines: number
  /** the piece's details read so far (title, composer, key, time, tempo):
   * each as soon as it is read, before the notes; absent for what this
   * reader doesn't read */
  details?: ReadDetails
  /** what the reader has found so far, photo by photo (the reading view
   * counts only this); a photo not looked at yet is absent */
  seen?: SeenPhoto[]
  /** while transcribing: the line being read, 1-based through every
   * photo's lines (SeenPhoto.lines, in order) */
  line?: number
  /** the line just transcribed to its end, on the report that finishes it,
   * so it can be kept and not read again when the reading is picked up */
  finished?: FinishedLine
  /** it stands still: until the readings ahead of it are done, or until
   * the device is online again */
  waiting?: { ahead: number } | 'connection'
}

/** A line transcribed to its end, as the reader can take it back. */
export interface FinishedLine {
  /** 1-based through every photo's lines, as ReadingProgress.line */
  line: number
  /** what the reader read, in its own notation */
  tokens: string[]
  /** the reader's confidence, 0–1 */
  confidence: number
}

/** One photo as the reading has found it so far. */
export interface SeenPhoto {
  /** its pages: 1, or 2 when the photo shows a book open at two */
  pages: number
  /** its whole lines, in reading order, each as soon as it is found */
  lines: SeenLine[]
}

export interface SeenLine {
  /** the measures transcribed so far; a line's total is known only once
   * `done` */
  measures: number
  /** the line is transcribed to its end */
  done?: boolean
  /** once verified: its measures (0-based) whose notes don't add up */
  off?: number[]
  /** left out as a line the photo before already held */
  repeated?: boolean
}

/** One line of the read piece, as it came from its photo. */
export interface ReadLine {
  /** 1-based, in reading order */
  photo: number
  line: number
  /** the playing-order indexes (Measure.index) of its first and last bar */
  bars: [number, number]
  /** the straightened crop the notes were read from (white paper) */
  crop: Blob
  /** the reader's confidence, 0–1, when the model reports one */
  confidence?: number
}

export interface PhotoReading {
  /** the piece as MusicXML; title and composer are left empty */
  musicxml: string
  /** the lines kept, in reading order */
  lines: ReadLine[]
  /** lines left out because the photo before already held them */
  repeated: number
  /** what the reader saw, for the development captures of photo imports;
   * only when the adapter is made with tracing on (development builds),
   * absent in production */
  trace?: ReadingTrace
}

/** The reader's own record of one reading (development only). */
export interface ReadingTrace {
  /** the Maestro that read, with its release: "Maestro 3 · omr-v3" */
  reader: string
  /** each step's start and end (epoch ms), with its photo on per-photo steps */
  steps: { step: ReadingStep; photo?: number; start: number; end: number }[]
  /** each page of each photo as the reader found it */
  pages: {
    photo: number
    page: number
    /** degrees, and whether the page was turned straight */
    tilt: number
    straightened: boolean
    staves: number
    /** staves per line, whole lines only */
    systems: number[]
  }[]
  /** every line read, kept or left out as repeated */
  lines: {
    photo: number
    line: number
    tokens: string[]
    confidence: number
    repeated: boolean
  }[]
}

/** A reader model the app offers, named by its release ("Maestro 3"). */
export interface Maestro {
  /** the release number learners see: Maestro 3 */
  readonly number: number
  /** what it reads best, one line ("Best for phone photos of piano music") */
  readonly bestFor: string
  /** the one read with unless the learner picks another */
  readonly isDefault: boolean
}

/** Reads photos of printed music into one MusicXML piece with one of the
 * offered Maestros, for signed-in people. */
export interface PhotoReader {
  /** the Maestros offered, in order */
  readonly maestros: readonly Maestro[]
  /** whether someone is signed in, so it can check and read */
  signedIn(): boolean
  /** Signs in; where that has a page of its own, the app leaves for it.
   * Rejects when the page can't be reached. */
  signIn(): Promise<void>
  /** Finds the whole lines in one photo. */
  check(image: Blob): Promise<PhotoCheck>
  /** Reads the photos, in order, into one piece with the Maestro given;
   * rejects with `NoMusicFound` when no photo holds a whole line, and with
   * `TooLarge` when they can't be sent together. The lines
   * in `finished` (from an earlier reading of the same photos with the same
   * Maestro) are taken as they are, not read again; given, even empty, it
   * picks that reading up where the reader has it. */
  read(
    maestro: number,
    photos: Blob[],
    onProgress: (progress: ReadingProgress) => void,
    signal?: AbortSignal,
    finished?: FinishedLine[],
  ): Promise<PhotoReading>
}

/** Photos and pages one reading takes: the backend's limit (apps/api). */
export const MOST_PHOTOS = 200

/** The photos are too large to send together, even made smaller. */
export class TooLarge extends Error {
  override name = 'TooLarge'
}

/** No photo held a whole line of music. */
export class NoMusicFound extends Error {
  override name = 'NoMusicFound'
}
