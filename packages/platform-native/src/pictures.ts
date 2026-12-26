/// <reference types="@nativescript/types-android" />
import { File, getFileAccess, knownFolders, path, Utils } from '@nativescript/core'
import {
  CantOpenPdf,
  type PdfPage,
  type PdfRenderer,
} from '@piano-staff/core'

interface PicturesListener {
  onPage(page: number, pages: number): void
  onEnd(error: string | null): void
}
declare const fi: {
  akash: {
    piano: {
      mobile: {
        Pictures: {
          new (listener: PicturesListener): {
            cancel(): void
            jpeg(
              context: android.content.Context,
              from: string,
              to: string,
              maxWidth: number,
            ): void
            pages(pdf: string, folder: string, width: number): void
          }
          Listener: new (listener: PicturesListener) => PicturesListener
        }
      }
    }
  }
}

/** Where the import's photos and pages are, for their thumbnails and until
 * they are transcribed. */
export const importFolder = () => knownFolders.temp().getFolder('import-photos')
let named = 0
/** A path in it nothing has used. */
export const freshPath = (ext = '') =>
  path.join(importFolder().path, `${Date.now()}-${++named}${ext}`)

/** The bytes of a file or a content:// document. */
export async function bytesOf(location: string): Promise<ArrayBuffer> {
  const data: unknown = await getFileAccess().readBufferAsync(location)
  const bytes =
    data instanceof ArrayBuffer
      ? data
      : (ArrayBuffer as unknown as { from(b: unknown): ArrayBuffer }).from(data)
  // the copy drops the native buffer, which sits at its end
  return bytes.slice(0)
}

/** Writes bytes to a file. */
export function writeBytes(to: string, bytes: ArrayBuffer) {
  const out = new java.io.FileOutputStream(to)
  try {
    // the runtime passes an ArrayBuffer to Java as a ByteBuffer
    out.getChannel().write(bytes.slice(0) as never)
  } finally {
    out.close()
  }
}

/** The app's own bytes of a Blob: NativeScript's gives a Uint8Array. */
export async function bufferOf(blob: Blob): Promise<ArrayBuffer> {
  const data = (await blob.arrayBuffer()) as ArrayBuffer | Uint8Array
  return data instanceof ArrayBuffer
    ? data
    : (data.buffer.slice(
        data.byteOffset,
        data.byteOffset + data.byteLength,
      ) as ArrayBuffer)
}

function pictures(
  begin: (work: InstanceType<typeof fi.akash.piano.mobile.Pictures>) => void,
  onPage: (page: number, pages: number) => void = () => {},
  signal?: AbortSignal,
): Promise<void> {
  return new Promise((resolve, reject) => {
    const { Pictures } = fi.akash.piano.mobile
    const work = new Pictures(
      new Pictures.Listener({
        onPage,
        onEnd: (error) => (error ? reject(new Error(error)) : resolve()),
      }),
    )
    signal?.addEventListener('abort', () => work.cancel())
    begin(work)
  })
}

/** The picture at a file:// or content:// address, upright, as a JPEG file at
 * most this wide. */
export const jpegOf = (from: string, to: string, maxWidth: number) =>
  pictures((work) =>
    work.jpeg(Utils.android.getApplicationContext(), from, to, maxWidth),
  )

/** The same of a Blob. */
export async function jpegBlob(picture: Blob, maxWidth: number): Promise<Blob> {
  const from = freshPath()
  const to = freshPath('.jpg')
  try {
    writeBytes(from, await bufferOf(picture))
    await jpegOf(`file://${from}`, to, maxWidth)
    return new Blob([await bytesOf(to)], { type: 'image/jpeg' })
  } finally {
    for (const file of [from, to])
      if (File.exists(file)) File.fromPath(file).removeSync()
  }
}

/** as wide as the web draws them */
const PAGE_WIDTH = 2000

/** PdfRenderer with Android's own; each page is also a file, for its
 * thumbnail. It has no text of the page, so Maestro reads the title there. */
export function androidPdfRenderer(): {
  open(
    ...args: Parameters<PdfRenderer['open']>
  ): Promise<(PdfPage & { path: string })[]>
} {
  return {
    async open(pdf, onPage, signal) {
      const bytes = await bufferOf(pdf)
      const head = String.fromCharCode(...new Uint8Array(bytes.slice(0, 1024)))
      if (!head.includes('%PDF-')) throw new CantOpenPdf('not-pdf')
      const file = freshPath('.pdf')
      const folder = freshPath()
      new java.io.File(folder).mkdirs()
      let count = 0
      try {
        writeBytes(file, bytes)
        await pictures(
          (work) => work.pages(file, folder, PAGE_WIDTH),
          (page, pages) => {
            count = pages
            if (!signal?.aborted) onPage(page, pages)
          },
          signal,
        )
      } catch (error) {
        if (signal?.aborted) throw error
        throw new CantOpenPdf(
          (error as Error).message === 'locked' ? 'locked' : 'damaged',
          { cause: error },
        )
      } finally {
        File.fromPath(file).removeSync()
      }
      const drawn: (PdfPage & { path: string })[] = []
      for (let page = 1; page <= count; page++) {
        const at = path.join(folder, `${page}.png`)
        const png = await bytesOf(at)
        // a PNG says its size at its start
        const size = new DataView(png)
        drawn.push({
          image: new Blob([png], { type: 'image/png' }),
          width: size.getUint32(16),
          height: size.getUint32(20),
          path: at,
        })
      }
      return drawn
    },
  }
}
