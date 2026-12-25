import {
  CantOpenPdf,
  type PdfPage,
  type PdfRenderer,
  type PdfText,
} from '@piano-staff/core'
// PDF.js's worker and its image decoders for scanned pages (JBIG2, JPEG
// 2000, colour profiles), served from the app's own origin; only their URLs
// are bundled here, the files load when a PDF is opened
import workerUrl from 'pdfjs-dist/legacy/build/pdf.worker.min.mjs?url'
import jbig2Url from 'pdfjs-dist/wasm/jbig2.wasm?url'
import openjpegUrl from 'pdfjs-dist/wasm/openjpeg.wasm?url'
import qcmsUrl from 'pdfjs-dist/wasm/qcms_bg.wasm?url'

/** Pages are drawn this many pixels wide, enough for the photo reader. */
export const PAGE_WIDTH = 2000

const WASM: Record<string, string> = {
  'jbig2.wasm': jbig2Url,
  'openjpeg.wasm': openjpegUrl,
  'qcms_bg.wasm': qcmsUrl,
}

/** Hands PDF.js its decoders by file name. Fonts the PDF doesn't embed are
 * not served: PDF.js draws their text in a fallback font (its text layer,
 * read for the title and composer, doesn't need them).
 * shortcut: no character maps either, so text in CJK fonts that aren't
 * embedded may not draw; serve pdfjs-dist/cmaps if a title page ever
 * matters. */
class OwnFiles {
  async fetch({
    filename,
  }: {
    kind: string
    filename: string
  }): Promise<Uint8Array> {
    const url = WASM[filename]
    if (!url) throw new Error(`Not served: ${filename}`)
    const res = await fetch(url)
    if (!res.ok) throw new Error(`Couldn't load ${filename}: ${res.status}`)
    return new Uint8Array(await res.arrayBuffer())
  }
}

type Pdfjs = typeof import('pdfjs-dist/legacy/build/pdf.mjs')
let pdfjs: Promise<Pdfjs> | undefined
/** PDF.js loads on the first PDF, so the app's first screen doesn't carry
 * it. The legacy build: the modern one needs this year's browsers. With
 * `workerPort` it talks to the worker that starts instead of starting its
 * own from the worker's file. */
function load(workerPort?: () => Worker): Promise<Pdfjs> {
  pdfjs ??= import('pdfjs-dist/legacy/build/pdf.mjs').then((lib) => {
    if (workerPort) lib.GlobalWorkerOptions.workerPort = workerPort()
    else lib.GlobalWorkerOptions.workerSrc = workerUrl
    return lib
  })
  return pdfjs
}

type PdfjsPage = Awaited<
  ReturnType<Awaited<ReturnType<Pdfjs['getDocument']>['promise']>['getPage']>
>

/** A page's text layer in the drawn page's pixels; none for a scan (or when
 * it can't be read: the text is only a help, never a reason to fail). */
async function textOf(
  lib: Pdfjs,
  page: PdfjsPage,
  viewport: ReturnType<PdfjsPage['getViewport']>,
  scale: number,
): Promise<PdfText[] | undefined> {
  try {
    const { items } = await page.getTextContent()
    const texts = items.flatMap((item): PdfText[] => {
      if (!('str' in item) || !item.str.trim()) return []
      const [, , c, d, x, y] = lib.Util.transform(
        viewport.transform,
        item.transform,
      ) as number[]
      return [
        {
          text: item.str,
          x: x!,
          right: x! + item.width * scale,
          y: y!,
          size: Math.hypot(c!, d!),
        },
      ]
    })
    return texts.length ? texts : undefined
  } catch {
    return undefined
  }
}

/** A PDF's header is within its first 1024 bytes. */
const looksLikePdf = (bytes: Uint8Array) =>
  new TextDecoder('latin1').decode(bytes.subarray(0, 1024)).includes('%PDF-')

/** PdfRenderer on PDF.js: each page drawn PAGE_WIDTH wide on white, as a
 * PNG (lossless, so thin staff lines stay as printed). */
export function pdfjsPdfRenderer({
  workerPort,
}: { workerPort?: () => Worker } = {}): PdfRenderer {
  return {
    async open(pdf, onPage, signal) {
      signal?.throwIfAborted()
      const bytes = new Uint8Array(await pdf.arrayBuffer())
      if (!looksLikePdf(bytes)) throw new CantOpenPdf('not-pdf')
      const lib = await load(workerPort)
      signal?.throwIfAborted()
      const task = lib.getDocument({
        data: bytes,
        BinaryDataFactory: OwnFiles,
      })
      const stop = () => void task.destroy()
      signal?.addEventListener('abort', stop, { once: true })
      try {
        let doc
        try {
          doc = await task.promise
        } catch (error) {
          signal?.throwIfAborted()
          const locked =
            error instanceof Error && error.name === 'PasswordException'
          throw new CantOpenPdf(locked ? 'locked' : 'damaged', { cause: error })
        }
        const pages: PdfPage[] = []
        for (let p = 1; p <= doc.numPages; p++) {
          signal?.throwIfAborted()
          onPage(p, doc.numPages)
          try {
            const page = await doc.getPage(p)
            const scale = PAGE_WIDTH / page.getViewport({ scale: 1 }).width
            const viewport = page.getViewport({ scale })
            const canvas = new OffscreenCanvas(
              Math.round(viewport.width),
              Math.round(viewport.height),
            )
            await page.render({
              canvas: canvas as unknown as HTMLCanvasElement,
              viewport,
              background: '#ffffff',
            }).promise
            // the first page's text, for the title and composer printed on it
            const text =
              p === 1 ? await textOf(lib, page, viewport, scale) : undefined
            page.cleanup()
            const image = await canvas.convertToBlob({ type: 'image/png' })
            pages.push({
              image,
              width: canvas.width,
              height: canvas.height,
              ...(text ? { text } : {}),
            })
          } catch (error) {
            signal?.throwIfAborted()
            throw new CantOpenPdf('damaged', { cause: error })
          }
        }
        return pages
      } finally {
        signal?.removeEventListener('abort', stop)
        void task.destroy()
      }
    },
  }
}
