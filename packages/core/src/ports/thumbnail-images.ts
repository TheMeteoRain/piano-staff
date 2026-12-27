import type { Piece } from '../piece'
import type { NoteLook } from '../staff-notes'

/** Notation as images, for views that cannot draw the notation's SVG
 * themselves (the native apps). */
export interface ThumbnailImages {
  /** A local image source (file path) for a piece as saved, its edits
   * applied: the first bars of its piano staves, engraved once and kept
   * on the device. Notation is in the White Paper colours, or with `dark` in the
   * dark theme's (Match theme in dark mode). */
  image(
    piece: Pick<Piece, 'id' | 'scoreHash' | 'edits'>,
    options?: { dark?: boolean },
  ): Promise<string>
  /** The same for the score's first page as printed, without its title. */
  page(
    piece: Pick<Piece, 'id' | 'scoreHash' | 'edits'>,
    options?: { dark?: boolean },
  ): Promise<string>
  /** Page `at` (from 0; the last one when there are fewer) of a score as
   * printed, as a data URI, and how many pages it has; not kept. The first call engraves the whole score. */
  sheet(
    piece: Pick<Piece, 'id' | 'scoreHash' | 'edits'>,
    at: number,
    options?: { dark?: boolean },
  ): Promise<{ src: string; pages: number }>
  /** Forgets the images of a score no longer on the device. */
  remove(scoreHash: string): Promise<void>
  /** The same image of a score file not in the library yet (the import
   * preview), as a data URI; not kept. */
  preview(file: ArrayBuffer, options?: { dark?: boolean }): Promise<string>
  /** A drill staff (an MEI snippet, drill-staff.ts), `width` points wide,
   * coloured as `image` is, saying where each note sits. `crop` trims it to
   * the music (thumbnails); otherwise it keeps the room a game staff has.
   * `heads` are drawn in place of the engraving's own noteheads (the Notes on
   * the staff sheet). */
  snippet(
    mei: string,
    width: number,
    options?: { crop?: boolean; dark?: boolean; heads?: SnippetHead[] },
  ): Promise<SnippetImage>
}

/** A notehead drawn over an engraved note. */
export interface SnippetHead {
  /** the note's xml:id */
  id: string
  /** a quarter's filled head on a stem, or a whole note's open one */
  look: NoteLook
  /** the stem goes up */
  up: boolean
  landmark: boolean
  /** written in the head */
  letter?: string
  /** written under the staff, "C4" */
  name?: string
}

export interface SnippetImage {
  /** an image source (a data URI) */
  src: string
  /** height ÷ width */
  ratio: number
  /** where each note with an id sits, as fractions of the image */
  positions: Record<string, { x: number; y: number }>
}
