import { CantOpenPdf, type PdfRenderer } from '@piano-staff/core'

export interface FakePdfRendererOptions {
  /** how many pages every PDF has */
  pages?: number
  /** the 1-based pages drawn as blank paper (a title page) */
  blank?: number[]
  /** milliseconds each page takes to draw */
  stepMs?: number
}

const WIDTH = 2000
const HEIGHT = 2828

/** A page as a picture: white paper, with four grand staves unless blank. */
function page(blank: boolean): Blob {
  const staves = blank
    ? ''
    : [300, 900, 1500, 2100]
        .flatMap((top) => [0, 1].flatMap((s) => [0, 1, 2, 3, 4].map((l) => top + s * 220 + l * 24)))
        .map((y) => `<line x1="160" x2="1840" y1="${y}" y2="${y}" stroke="#000" stroke-width="3"/>`)
        .join('')
  return new Blob(
    [
      `<svg xmlns="http://www.w3.org/2000/svg" width="${WIDTH}" height="${HEIGHT}"><rect width="${WIDTH}" height="${HEIGHT}" fill="#fff"/>${staves}</svg>`,
    ],
    { type: 'image/svg+xml' },
  )
}

/** PdfRenderer that draws made-up pages, paced so a test can watch each
 * one. A file that doesn't start like a PDF can't be opened, and one that
 * names an /Encrypt dictionary is locked with a password. */
export function fakePdfRenderer(options: FakePdfRendererOptions = {}): PdfRenderer {
  const { pages = 2, blank = [], stepMs = 0 } = options
  const pause = (signal?: AbortSignal) =>
    new Promise<void>((resolve, reject) => {
      signal?.throwIfAborted()
      const timer = setTimeout(resolve, stepMs)
      signal?.addEventListener(
        'abort',
        () => {
          clearTimeout(timer)
          reject(signal.reason)
        },
        { once: true },
      )
    })

  return {
    async open(pdf, onPage, signal) {
      signal?.throwIfAborted()
      const text = await pdf.text()
      if (!text.startsWith('%PDF-')) throw new CantOpenPdf('not-pdf')
      if (text.includes('/Encrypt')) throw new CantOpenPdf('locked')
      const drawn = []
      for (let p = 1; p <= pages; p++) {
        onPage(p, pages)
        await pause(signal)
        drawn.push({ image: page(blank.includes(p)), width: WIDTH, height: HEIGHT })
      }
      return drawn
    },
  }
}
