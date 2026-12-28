import type { DetailValues, ReadDetails } from '../piece-details'
import type { ReadSource } from '../photo-import'
import type { FinishedLine, PhotoReading, ReadingProgress } from './photo-reader'

/** An image of a kept reading, in reading order. */
export interface KeptPhoto {
  image: Blob
  /** a pasted screenshot's name: "Pasted screenshot 2" */
  pasted?: string
  /** a page of a PDF: the file's name, its page count and the page (1-based) */
  pdf?: { name: string; pages: number; page: number }
}

/** A reading of photos kept on the device, so it is picked up after a
 * refresh or a restart (DESIGN.md, Import from photos › Kept across a
 * refresh or a restart). One is kept at a time. */
export interface KeptReading {
  /** the images read, in reading order */
  photos: KeptPhoto[]
  /** the Maestro reading them */
  maestro: number
  source: ReadSource
  /** the Piece details: as typed, and as read */
  typed: DetailValues
  details: ReadDetails
  /** the last progress kept: the steps done, the lines found, their measures */
  progress: ReadingProgress
  /** each line transcribed to its end */
  lines: FinishedLine[]
  /** the piece whose score it is imported again for */
  again?: string
  /** milliseconds spent reading before now, for "Done in about a minute" */
  elapsed: number
  /** the finished reading, waiting to be previewed */
  reading?: PhotoReading
}

/** A kept reading as it is loaded back: `photos` is undefined when they
 * were cleared from the device or can't be read back. */
export type LoadedReading = Omit<KeptReading, 'photos'> & { photos: KeptPhoto[] | undefined }

/** What changes as a kept reading goes on. */
export type ReadingChanges = Partial<
  Pick<KeptReading, 'typed' | 'details' | 'progress' | 'lines' | 'elapsed' | 'reading'>
>

/** Keeps the one reading of photos on the device. */
export interface ReadingStore {
  /** the kept reading, if there is one */
  load(): Promise<LoadedReading | undefined>
  /** Keeps a reading in place of any kept before; rejects with NoRoom when
   * the device has no room for it (nothing is kept then). */
  keep(reading: KeptReading): Promise<void>
  /** Updates the kept reading; does nothing when none is kept. */
  update(changes: ReadingChanges): Promise<void>
  /** Forgets the kept reading and its photos. */
  remove(): Promise<void>
}

/** The device has no room to keep a reading. */
export class NoRoom extends Error {
  override name = 'NoRoom'
}
