import { strFromU8, strToU8, unzipSync, zipSync, type Zippable } from 'fflate/browser'
import {
  PAPER_VIEW,
  type ExportFile,
  type NotationRenderer,
  type PrintedScore,
  type SavedFile,
  type ScoreExporter,
} from '@piano-staff/core'

const TYPES = {
  pdf: 'application/pdf',
  musicxml: 'application/vnd.recordare.musicxml+xml',
  mxl: 'application/vnd.recordare.musicxml',
  mid: 'audio/midi',
  mei: 'application/mei+xml',
  png: 'image/png',
  svg: 'image/svg+xml',
  zip: 'application/zip',
}

/** An A4 sheet at 96 dpi and the 12 mm margin Print leaves around the
 * music (PrintScore), in CSS pixels; the music is PAPER_VIEW wide. */
const A4 = { width: 794, height: 1123, margin: 45 }
/** A4 at 150 dpi */
const PNG_SIZE = { width: 1240, height: 1754 }

const partsOf = ({ data }: SavedFile) =>
  (Array.isArray(data) ? data : [data]) as Uint8Array<ArrayBuffer>[]

const isZip = (b: Uint8Array) => b[0] === 0x50 && b[1] === 0x4b // "PK"

/** The MusicXML inside a compressed .mxl, or the file itself. */
function musicXml(bytes: Uint8Array): Uint8Array {
  if (!isZip(bytes)) return bytes
  const files = unzipSync(bytes)
  const container = files['META-INF/container.xml']
  const root =
    container && strFromU8(container).match(/full-path="([^"]+)"/)?.[1]
  const xml = root
    ? files[root]
    : Object.entries(files).find(
        ([name]) =>
          !name.startsWith('META-INF/') && /\.(musicxml|xml)$/i.test(name),
      )?.[1]
  if (!xml) throw new Error('The compressed MusicXML holds no score')
  return xml
}

/** A compressed .mxl: the stored one as it is, or MusicXML packed with the
 * container that points to it. */
function mxl(bytes: Uint8Array): Uint8Array {
  if (isZip(bytes)) return bytes
  return zipSync({
    mimetype: [strToU8(TYPES.mxl), { level: 0 }],
    'META-INF/container.xml': strToU8(
      '<?xml version="1.0" encoding="UTF-8"?>\n<container><rootfiles><rootfile full-path="score.musicxml" media-type="application/vnd.recordare.musicxml+xml"/></rootfiles></container>\n',
    ),
    'score.musicxml': bytes,
  })
}

const viewBox = (svg: string) => {
  const m = svg.match(/viewBox="0 0 ([\d.]+) ([\d.]+)"/)
  return m ? { width: Number(m[1]), height: Number(m[2]) } : PAPER_VIEW
}

/** An engraved page whose inner drawing has its size stated: browsers
 * take the missing size as 100%, svg2pdf does not. */
function sized(page: string): string {
  const { width, height } = viewBox(page)
  return page.replace(
    'class="definition-scale"',
    `class="definition-scale" width="${width}" height="${height}"`,
  )
}

/** An engraved page as a standalone A4 SVG: black music on white inside
 * the print margins. */
function a4Svg(page: string): string {
  const box = viewBox(page)
  const height = (PAPER_VIEW.width * box.height) / box.width
  return `<?xml version="1.0" encoding="UTF-8"?>
<svg xmlns="http://www.w3.org/2000/svg" xmlns:xlink="http://www.w3.org/1999/xlink" width="210mm" height="297mm" viewBox="0 0 ${A4.width} ${A4.height}" color="#000"><rect width="${A4.width}" height="${A4.height}" fill="#fff"/>${page.replace(
    /^<svg /,
    `<svg x="${A4.margin}" y="${A4.margin}" width="${PAPER_VIEW.width}" height="${height.toFixed(1)}" `,
  )}</svg>\n`
}

/** An A4 SVG drawn to PNG at 150 dpi. */
async function png(svg: string): Promise<Uint8Array> {
  const url = URL.createObjectURL(new Blob([svg], { type: TYPES.svg }))
  try {
    const image = new Image()
    image.src = url
    await image.decode()
    const canvas = document.createElement('canvas')
    canvas.width = PNG_SIZE.width
    canvas.height = PNG_SIZE.height
    canvas
      .getContext('2d')!
      .drawImage(image, 0, 0, PNG_SIZE.width, PNG_SIZE.height)
    const blob = await new Promise<Blob | null>((done) =>
      canvas.toBlob(done, TYPES.png),
    )
    if (!blob) throw new Error('The page could not be drawn')
    return new Uint8Array(await blob.arrayBuffer())
  } finally {
    URL.revokeObjectURL(url)
  }
}

/** The pages as an A4 PDF with the print margins, drawn as vectors.
 * jsPDF and svg2pdf.js load on the first PDF. */
async function pdf(pages: string[]): Promise<Uint8Array> {
  const [{ jsPDF }, { svg2pdf }] = await Promise.all([
    import('jspdf'),
    import('svg2pdf.js'),
  ])
  const doc = new jsPDF({ unit: 'mm', format: 'a4', compress: true })
  // svg2pdf reads styles from the page, so each one is on it while drawn
  const host = document.createElement('div')
  host.setAttribute('aria-hidden', 'true')
  host.style.cssText = `position:fixed;left:-${A4.width * 2}px;top:0;width:${PAPER_VIEW.width}px`
  document.body.append(host)
  const mm = (px: number) => (px * 25.4) / 96
  try {
    for (const [i, page] of pages.entries()) {
      if (i) doc.addPage()
      host.innerHTML = sized(page)
      const svg = host.firstElementChild as SVGSVGElement
      svg.setAttribute('color', '#000')
      const box = viewBox(page)
      await svg2pdf(svg, doc, {
        x: mm(A4.margin),
        y: mm(A4.margin),
        width: mm(PAPER_VIEW.width),
        height: mm((PAPER_VIEW.width * box.height) / box.width),
      })
    }
    return new Uint8Array(doc.output('arraybuffer'))
  } finally {
    host.remove()
  }
}

interface SavePicker {
  showSaveFilePicker(o: { suggestedName: string }): Promise<FileSystemFileHandle>
}

/** ScoreExporter in the browser (web and Tauri): MusicXML from the stored
 * file, MIDI, MEI and the printed pages from the notation renderer, PDF and
 * PNG drawn here, files saved as downloads. */
export function browserScoreExporter(
  notation: NotationRenderer,
): ScoreExporter {
  // a piece's formats come one after another; it is engraved once for them
  let last: { file: ArrayBuffer; printed: Promise<PrintedScore> } | undefined
  const printed = (file: ArrayBuffer) => {
    if (last?.file !== file) last = { file, printed: notation.printed(file) }
    return last.printed
  }

  return {
    async export(file, format, { name, image }) {
      const bytes = new Uint8Array(file)
      const one = (ext: keyof typeof TYPES, data: Uint8Array): ExportFile[] => [
        { name: `${name}.${ext}`, data, type: TYPES[ext] },
      ]
      switch (format) {
        case 'musicxml':
          return one('musicxml', musicXml(bytes))
        case 'mxl':
          return one('mxl', mxl(bytes))
        case 'midi':
          return one('mid', (await printed(file)).midi)
        case 'mei':
          return one('mei', strToU8((await printed(file)).mei))
        case 'pdf':
          return one('pdf', await pdf((await printed(file)).pages))
        case 'images': {
          const pages = (await printed(file)).pages.map((p) => a4Svg(sized(p)))
          const files: ExportFile[] = []
          for (const [i, svg] of pages.entries())
            files.push({
              name: `${name} page ${i + 1}.${image}`,
              data: image === 'svg' ? strToU8(svg) : await png(svg),
              type: TYPES[image],
            })
          return files
        }
      }
    },

    async zip(name, files) {
      const entries: Zippable = {}
      for (const f of files)
        // text compresses well; PDF and PNG are compressed already
        entries[f.name] = [
          f.data,
          { level: /xml|mei|svg/.test(f.type) ? 6 : 0 },
        ]
      return { name, data: zipSync(entries), type: TYPES.zip }
    },

    async save(file) {
      const url = URL.createObjectURL(
        new Blob(partsOf(file), { type: file.type }),
      )
      const link = document.createElement('a')
      link.href = url
      link.download = file.name
      link.click()
      // the download has its own copy once it starts
      setTimeout(() => URL.revokeObjectURL(url), 60_000)
    },

    // Chromium has it; Safari and Firefox only download
    choosePlace:
      'showSaveFilePicker' in globalThis
        ? async (name) => {
            let handle: FileSystemFileHandle
            try {
              handle = await (globalThis as unknown as SavePicker)
                .showSaveFilePicker({ suggestedName: name })
            } catch (error) {
              if ((error as Error).name === 'AbortError') return undefined
              throw error
            }
            return {
              name: handle.name,
              // the browser puts the file in place once it closes whole
              async save(file) {
                const to = await handle.createWritable()
                try {
                  for (const part of partsOf(file)) await to.write(part)
                  await to.close()
                } catch (error) {
                  await to.abort().catch(() => undefined)
                  throw error
                }
              },
            }
          }
        : undefined,

    canShare(name) {
      const ext = name.split('.').pop()!.toLowerCase() as keyof typeof TYPES
      const type = TYPES[ext] ?? 'application/octet-stream'
      try {
        return !!navigator.canShare?.({ files: [new File([], name, { type })] })
      } catch {
        return false
      }
    },

    async share(file) {
      await navigator.share({
        files: [
          new File(partsOf(file), file.name, { type: file.type }),
        ],
      })
    },
  }
}
