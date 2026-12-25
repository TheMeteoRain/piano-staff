import type { PdfText } from '../piece-details'

/** One page of a PDF, drawn as an image on the device. */
export interface PdfPage {
  /** the page as a picture of white paper (PNG) */
  image: Blob
  /** its size in pixels */
  width: number
  height: number
  /** the first page's printed text, when the PDF has a text layer */
  text?: PdfText[]
}

/** Why a PDF can't be opened: it isn't one, it's broken, or it needs a
 * password. */
export type CantOpenReason = 'not-pdf' | 'damaged' | 'locked'

export class CantOpenPdf extends Error {
  override name = 'CantOpenPdf'
  constructor(
    readonly reason: CantOpenReason,
    options?: ErrorOptions,
  ) {
    super(`The PDF can't be opened (${reason})`, options)
  }
}

/** Draws the pages of a PDF as images, on the device, so the photo reader
 * can read them like photos. */
export interface PdfRenderer {
  /** Draws every page, in order. `onPage` is called before each page is
   * drawn (1-based, of all pages). Rejects with `CantOpenPdf`, or with the
   * signal's reason when aborted. */
  open(
    pdf: Blob,
    onPage: (page: number, pages: number) => void,
    signal?: AbortSignal,
  ): Promise<PdfPage[]>
}
