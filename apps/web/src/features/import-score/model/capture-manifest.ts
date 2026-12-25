// What a development capture of one photo import holds (README, Photo import
// captures): a manifest and the files it names, in one folder per import.
import type { BarOff, PhotoCheck, PhotoReading, ReadingStep, ReadLine } from '@piano-staff/core'

export type CaptureOutcome = 'added' | 'cancelled' | 'stopped' | 'no-music' | 'failed'

/** Everything known about one photo import once its outcome is. Times are
 * epoch ms. */
export interface CaptureSession {
  /** the capture's folder name: its start time and a short id */
  id: string
  traceId: string
  startedAt: number
  endedAt: number
  /** the images read, in order; a PDF page names its PDF (1-based in
   * `pdfs`) and page */
  photos: { name: string; blob: Blob; check?: PhotoCheck; checked?: [number, number]; pdf?: number; page?: number }[]
  /** the PDFs the pages came from, with every page, read or left out */
  pdfs: {
    name: string
    file: Blob
    /** the size the pages were drawn at, and when drawing began and ended */
    width: number
    height: number
    opened: [number, number]
    pages: { page: number; image: Blob; leftOut: boolean; included: boolean; check?: PhotoCheck }[]
  }[]
  /** the steps as the page saw them go by (used when the reading has no trace) */
  steps: { step: ReadingStep; photo?: number; start: number; end: number }[]
  reading?: PhotoReading
  outcome: CaptureOutcome
  error?: string
  /** what the preview pointed out */
  preview?: { bars: BarOff[]; unsure: Pick<ReadLine, 'photo' | 'line'>[] }
  added?: { title: string; composer: string; pieceId: string }
  device: { userAgent: string; cores?: number; memory?: number; screen: { width: number; height: number; pixelRatio: number } }
  appVersion: string
}

export interface CaptureManifest {
  capture: string
  traceId: string
  startedAt: string
  endedAt: string
  totalMs: number
  outcome: CaptureOutcome
  error?: string
  app: { version: string; reader?: string }
  device: CaptureSession['device']
  photos: {
    file: string
    name: string
    type: string
    bytes: number
    check?: PhotoCheck & { ms?: number }
    pdf?: number
    page?: number
  }[]
  pdfs?: {
    file: string
    name: string
    bytes: number
    pages: number
    render: { width: number; height: number; ms: number }
    /** every page: the photo it was read as, or its own image when left out */
    pageList: { page: number; leftOut: boolean; included: boolean; photo?: number; file?: string; check?: PhotoCheck }[]
  }[]
  steps: { step: ReadingStep; photo?: number; ms: number }[]
  pages?: NonNullable<PhotoReading['trace']>['pages']
  lines: {
    photo: number
    line: number
    repeated: boolean
    tokenCount: number
    confidence?: number
    bars?: [number, number]
    crop?: string
    tokens?: string[]
  }[]
  repeated?: number
  preview?: { barsOff: BarOff[]; unsureLines: { photo: number; line: number }[] }
  result?: { file: string; title?: string; composer?: string; pieceId?: string }
}

const EXTENSIONS: Record<string, string> = {
  'image/jpeg': 'jpg',
  'image/png': 'png',
  'image/webp': 'webp',
  'image/heic': 'heic',
  'image/heif': 'heif',
  'image/gif': 'gif',
  'image/svg+xml': 'svg',
}
const extension = (blob: Blob) => EXTENSIONS[blob.type] ?? 'bin'

/** A capture's folder name for an import that started at `time`. */
export function captureId(time: number, random = Math.random): string {
  const short = Array.from({ length: 6 }, () => '0123456789abcdefghijklmnopqrstuvwxyz'[Math.floor(random() * 36)]).join('')
  return `${new Date(time).toISOString().replace(/[:.]/g, '-')}-${short}`
}

/** The manifest and the files of one capture, by their path in its folder. */
export function captureManifest(s: CaptureSession): { manifest: CaptureManifest; files: { path: string; blob: Blob }[] } {
  const files: { path: string; blob: Blob }[] = []
  const photos = s.photos.map((p, i) => {
    const file = `photos/photo-${i + 1}.${extension(p.blob)}`
    files.push({ path: file, blob: p.blob })
    return {
      file,
      name: p.name,
      type: p.blob.type,
      bytes: p.blob.size,
      ...(p.check ? { check: { ...p.check, ...(p.checked ? { ms: p.checked[1] - p.checked[0] } : {}) } } : {}),
      ...(p.pdf ? { pdf: p.pdf, page: p.page } : {}),
    }
  })
  const pdfs = s.pdfs.map((pdf, i) => {
    // the dev server takes plain file names only
    const file = `source/${pdf.name.replace(/\.pdf$/i, '').replace(/[^\w .-]/g, '_').replace(/^[^\w]/, '_')}.pdf`
    files.push({ path: file, blob: pdf.file })
    return {
      file,
      name: pdf.name,
      bytes: pdf.file.size,
      pages: pdf.pages.length,
      render: { width: pdf.width, height: pdf.height, ms: pdf.opened[1] - pdf.opened[0] },
      pageList: pdf.pages.map(({ page, image, leftOut, included, check }) => {
        const photo = s.photos.findIndex((p) => p.pdf === i + 1 && p.page === page) + 1
        const own = photo ? undefined : `pages/pdf-${i + 1}-page-${page}.${extension(image)}`
        if (own) files.push({ path: own, blob: image })
        return {
          page,
          leftOut,
          included,
          ...(photo ? { photo } : {}),
          ...(own ? { file: own } : {}),
          ...(check ? { check } : {}),
        }
      }),
    }
  })
  const trace = s.reading?.trace
  const steps = (trace?.steps ?? s.steps).map(({ step, photo, start, end }) => ({
    step,
    ...(photo ? { photo } : {}),
    ms: Math.round(end - start),
  }))
  // every line read: the trace has the repeated ones too; without it, the kept ones
  const kept = s.reading?.lines ?? []
  const keptLine = (photo: number, line: number) => kept.find((l) => l.photo === photo && l.line === line)
  const lines = (trace?.lines ?? kept.map((l) => ({ ...l, tokens: undefined, repeated: false }))).map((l) => {
    const read = keptLine(l.photo, l.line)
    const crop = read && !l.repeated ? `crops/p${l.photo}-l${l.line}.${extension(read.crop)}` : undefined
    if (crop) files.push({ path: crop, blob: read!.crop })
    return {
      photo: l.photo,
      line: l.line,
      repeated: l.repeated,
      tokenCount: l.tokens?.length ?? 0,
      confidence: l.confidence ?? read?.confidence,
      ...(read && !l.repeated ? { bars: read.bars } : {}),
      ...(crop ? { crop } : {}),
      ...(l.tokens ? { tokens: l.tokens } : {}),
    }
  })
  if (s.reading) files.push({ path: 'result.musicxml', blob: new Blob([s.reading.musicxml], { type: 'application/xml' }) })
  const manifest: CaptureManifest = {
    capture: s.id,
    traceId: s.traceId,
    startedAt: new Date(s.startedAt).toISOString(),
    endedAt: new Date(s.endedAt).toISOString(),
    totalMs: Math.round(s.endedAt - s.startedAt),
    outcome: s.outcome,
    ...(s.error ? { error: s.error } : {}),
    app: { version: s.appVersion, ...(trace ? { reader: trace.reader } : {}) },
    device: s.device,
    photos,
    ...(pdfs.length ? { pdfs } : {}),
    steps,
    ...(trace ? { pages: trace.pages } : {}),
    lines,
    ...(s.reading ? { repeated: s.reading.repeated } : {}),
    ...(s.preview
      ? { preview: { barsOff: s.preview.bars, unsureLines: s.preview.unsure.map(({ photo, line }) => ({ photo, line })) } }
      : {}),
    ...(s.reading ? { result: { file: 'result.musicxml', ...s.added } } : {}),
  }
  return { manifest, files }
}
