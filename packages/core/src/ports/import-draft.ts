import type { PdfText } from '../piece-details'

/** An image waiting in the import: a photo, or a page of a PDF. */
export interface DraftPage {
  blob: Blob
  /** a pasted screenshot's name: "Pasted screenshot 2" */
  pasted?: string
  /** a page's PDF, one object for all its pages, and its 1-based number */
  pdf?: {
    id: number
    name: string
    file: Blob
    pages: number
    width: number
    height: number
    opened: [number, number]
    text?: PdfText[]
  }
  page?: number
  /** the learner put a page left out back in */
  included?: boolean
}

/** Keeps the photos and pages of an import not transcribed yet on the
 * device, so they are still there after a reload. One import is kept. */
export interface ImportDraft {
  /** `open`: the import window was open; undefined when none is kept, or
   * its images can't be read back. `again`: the piece whose score is
   * imported again. */
  load(): Promise<{ pages: DraftPage[]; open: boolean; again?: string } | undefined>
  /** Keeps the pages in place of any kept before. */
  keep(pages: DraftPage[], again?: string): Promise<void>
  setOpen(open: boolean): Promise<void>
  remove(): Promise<void>
}
