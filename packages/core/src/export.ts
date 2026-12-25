// Exporting pieces as files (DESIGN.md, Export): the formats, which ones the
// learner chose, what the download is called, and the export itself.
import type { Piece } from './piece'
import type { ScoreExporter } from './ports/score-exporter'

/** The formats a piece can be exported as, in the order the dialog lists
 * them. `images` is one file per page, PNG or SVG. */
export const EXPORT_FORMATS = [
  'pdf',
  'musicxml',
  'mxl',
  'midi',
  'mei',
  'images',
] as const
export type ExportFormat = (typeof EXPORT_FORMATS)[number]
export type PageImageType = 'png' | 'svg'

/** The format names used in progress lines and failures. */
export const FORMAT_NAMES: Record<ExportFormat, string> = {
  pdf: 'PDF',
  musicxml: 'MusicXML',
  mxl: 'Compressed MusicXML',
  midi: 'MIDI',
  mei: 'MEI',
  images: 'Page images',
}

/** A file made for the learner to save. */
export interface ExportFile {
  /** the file's name, or its path inside a .zip ("Clair de lune/Clair de lune.pdf") */
  name: string
  data: Uint8Array
  /** its media type */
  type: string
}

/** A file to save or share; a large one in parts, in order. */
export type SavedFile = Omit<ExportFile, 'data'> & {
  data: Uint8Array | Uint8Array[]
}

/** The formats ticked, from their stored form ("pdf,musicxml"), in list
 * order; unknown names are dropped. */
export function readExportFormats(stored: string): ExportFormat[] {
  const names = stored.split(',')
  return EXPORT_FORMATS.filter((f) => names.includes(f))
}

/** A piece's title as a file name: without the characters file systems
 * refuse, and "Untitled" when nothing is left. */
export function fileTitle(title: string): string {
  const name = [...title]
    .map((c) => (c < ' ' ? ' ' : c))
    .join('')
    .replace(/[<>:"/\\|?*]+/g, ' ')
    .replace(/\s+/g, ' ')
    .trim()
  return name.replace(/^\.+/, '').trim() || 'Untitled'
}

/** Names that are unique among each other: a repeated one gets " (2)",
 * " (3)" (two pieces with the same title get their own folders). */
export function uniqueNames(names: string[]): string[] {
  const seen = new Map<string, number>()
  return names.map((name) => {
    const n = (seen.get(name.toLowerCase()) ?? 0) + 1
    seen.set(name.toLowerCase(), n)
    return n === 1 ? name : `${name} (${n})`
  })
}

/** The name of a .zip (several formats or several pieces), never a
 * piece's: "Music export 2026-10-27.zip", by the local date. */
export function exportZipName(date: Date): string {
  const pad = (n: number) => String(n).padStart(2, '0')
  return `Music export ${date.getFullYear()}-${pad(date.getMonth() + 1)}-${pad(date.getDate())}.zip`
}

/** What the export will download, named before it starts (the dialog's
 * footer): one piece in one format is that file, anything more one .zip,
 * with its file count when it is known (page images have a file per page,
 * counted only once the pages are drawn). */
export function exportSummary(
  titles: string[],
  formats: ExportFormat[],
  image: PageImageType,
  date: Date,
): string {
  const [only] = formats
  if (titles.length === 1 && formats.length === 1 && only !== 'images')
    return `${fileTitle(titles[0]!)}.${extension(only!, image)}`
  const zip = exportZipName(date)
  if (formats.includes('images')) return zip
  return `${zip} · ${titles.length * formats.length} files`
}

/** The file extension of a format. */
export function extension(format: ExportFormat, image: PageImageType): string {
  return format === 'images' ? image : format === 'midi' ? 'mid' : format
}

/** "4.8 MB", "320 KB" */
export function sizeLabel(bytes: number): string {
  if (bytes >= 1e6) return `${(bytes / 1e6).toFixed(1)} MB`
  return `${Math.max(1, Math.round(bytes / 1e3))} KB`
}

export interface ExportFailure {
  piece: Piece
  format: ExportFormat
}

export interface ExportJob {
  pieces: Piece[]
  formats: ExportFormat[]
  image: PageImageType
  /** the file it downloads: the one file, or the .zip */
  fileName: string
  status: 'exporting' | 'done' | 'stopped'
  /** the 1-based piece and the format being made */
  current?: { piece: number; title: string; format: ExportFormat }
  /** the share of piece-formats made, 0–1 */
  share: number
  failures: ExportFailure[]
  /** what was downloaded, or handed to the share panel (`shared`) */
  saved?: { name: string; files: number; bytes: number; shared?: boolean }
  /** made, waiting for a fresh tap to share it: the export outlived the
   * tap that started it, and the share panel opens only shortly after one */
  ready?: { file: ExportFile; files: number }
}

/** Where the app keeps the export under way or last finished; an export
 * whose job was replaced (stopped, or another one started) stops. */
export interface ExportJobSlot {
  get(): ExportJob | undefined
  set(job: ExportJob | undefined): void
}

/**
 * Exports pieces in the formats: one piece in one format downloads as that
 * file, anything more as one .zip (a folder per piece when there are
 * several). `file` gives a piece's file as it is played (without the empty
 * measures at its end). A format that fails never stops the others, and
 * what was made still downloads. With `share` the file goes to the system
 * share panel instead; when the tap that started the export is too long
 * ago, the file waits as `ready` for `shareReady`, and where the system
 * won't take it for another reason, it downloads.
 */
export async function exportPieces(
  {
    exporter,
    file: fileOf,
    job,
  }: {
    exporter: ScoreExporter
    file: (piece: Piece) => Promise<ArrayBuffer | undefined>
    job: ExportJobSlot
  },
  pieces: Piece[],
  formats: ExportFormat[],
  image: PageImageType,
  { today = new Date(), share = false }: { today?: Date; share?: boolean } = {},
): Promise<ExportJob> {
  const several = pieces.length > 1
  const titles = uniqueNames(pieces.map((p) => fileTitle(p.title)))
  let state: ExportJob = {
    pieces,
    formats,
    image,
    fileName: exportZipName(today),
    status: 'exporting',
    share: 0,
    failures: [],
  }
  // a stopped (or replaced) export no longer updates the job
  const update = (next: Partial<ExportJob>) => {
    if (job.get() !== state) return
    state = { ...state, ...next }
    job.set(state)
  }
  job.set(state)

  const files: ExportFile[] = []
  const steps = pieces.length * formats.length
  for (const [i, piece] of pieces.entries()) {
    // the piece is named while its score is read, before its first format
    update({
      current: { piece: i + 1, title: piece.title, format: formats[0]! },
      share: i / pieces.length,
    })
    const file = await fileOf(piece).catch(() => undefined)
    for (const [j, format] of formats.entries()) {
      if (job.get() !== state) return { ...state, status: 'stopped' }
      update({
        current: { piece: i + 1, title: piece.title, format },
        share: (i * formats.length + j) / steps,
      })
      try {
        if (!file) throw new Error('The score file is missing')
        const made = await exporter.export(file, format, {
          name: titles[i]!,
          image,
        })
        files.push(
          ...made.map((f) =>
            several ? { ...f, name: `${titles[i]}/${f.name}` } : f,
          ),
        )
      } catch (error) {
        console.warn(
          `Could not export ${piece.title} as ${FORMAT_NAMES[format]}`,
          error,
        )
        update({ failures: [...state.failures, { piece, format }] })
      }
    }
  }
  if (job.get() !== state) return { ...state, status: 'stopped' }
  update({ share: 1, current: undefined })

  if (files.length) {
    const download =
      files.length === 1 && !several
        ? files[0]!
        : await exporter.zip(state.fileName, files)
    const shared = share ? await shareFile(exporter, download) : 'refused'
    if (shared === 'expired')
      update({ ready: { file: download, files: files.length } })
    else
      try {
        update({
          saved: await saveFile(exporter, download, files.length, shared),
        })
      } catch (error) {
        // nothing was saved, so all of it is to be made again
        console.warn(`Could not save ${download.name}`, error)
        update({
          failures: pieces.flatMap((piece) =>
            formats.map((format) => ({ piece, format })),
          ),
        })
      }
  }
  update({ status: 'done' })
  return state
}

/** Shares the `ready` file on a fresh tap (downloading it where the system
 * won't take it), or downloads it with `download`; the job then says what
 * was saved. */
export async function shareReady(
  exporter: ScoreExporter,
  job: ExportJobSlot,
  { download = false }: { download?: boolean } = {},
) {
  const j = job.get()
  if (!j?.ready) return
  const { file, files } = j.ready
  const shared = download ? 'refused' : await shareFile(exporter, file)
  let saved: ExportJob['saved']
  try {
    saved = await saveFile(exporter, file, files, shared)
  } catch (error) {
    // it stays ready for another try
    console.warn(`Could not save ${file.name}`, error)
    return
  }
  if (job.get() === j) job.set({ ...j, ready: undefined, saved })
}

/** Downloads the file unless the share panel took it. */
async function saveFile(
  exporter: ScoreExporter,
  file: ExportFile,
  files: number,
  shared: 'shared' | 'expired' | 'refused',
): Promise<NonNullable<ExportJob['saved']>> {
  if (shared !== 'shared') await exporter.save(file)
  return {
    name: file.name,
    files,
    bytes: file.data.byteLength,
    ...(shared === 'shared' && { shared: true }),
  }
}

/** Hands the file to the share panel: `shared` when it went there (closing
 * the panel counts; the learner chose not to send it), `expired` when the
 * tap that allows it is too long ago, `refused` otherwise. Errors are told
 * apart by name, since not every platform has DOMException. */
async function shareFile(exporter: ScoreExporter, file: ExportFile) {
  try {
    await exporter.share(file)
    return 'shared'
  } catch (error) {
    const name = (error as { name?: unknown } | null)?.name
    if (name === 'AbortError') return 'shared'
    if (name === 'NotAllowedError') return 'expired'
    console.warn('The share panel did not take the file; downloading it', error)
    return 'refused'
  }
}
