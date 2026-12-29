import { spell } from './drills'
import type { Piece, PieceSource } from './piece'
import { musicXmlDetails } from './piece-details'
import type { NotationRenderer } from './ports/notation'
import type { PieceNames, ScoreStore } from './ports/score-store'
import { markedBeat } from './practice'
import type { LoadedScore } from './score'

/** The score files the library imports. */
export const SCORE_EXTENSIONS = ['.mxl', '.musicxml', '.xml']

/** A file the learner chose: its name and a way to read its bytes. */
export interface ChosenFile {
  name: string
  read(): Promise<ArrayBuffer>
}

export type ImportStep = 'reading' | 'checking' | 'saving'
/** Why an import failed: the file is not a score Verovio can read, the
 * device has no room for it, or saving failed for another reason. */
export type ImportFailure = 'unreadable' | 'storage-full' | 'not-saved'

export class ImportError extends Error {
  constructor(
    readonly reason: ImportFailure,
    options?: ErrorOptions,
  ) {
    super(`Import failed: ${reason}`, options)
    this.name = 'ImportError'
  }
}

/** A MusicXML or MEI text that ends before its last closing tag: a download
 * or copy that stopped halfway, which would open as a shorter score. */
function isCutOff(xml: string): boolean {
  const root = xml.match(/<(score-partwise|score-timewise|mei)\b/)?.[1]
  return root !== undefined && !xml.includes(`</${root}>`)
}

export const isScoreFileName = (name: string) =>
  SCORE_EXTENSIONS.some((ext) => name.toLowerCase().endsWith(ext))

/** The file name without its extension. */
export const baseName = (name: string) => name.replace(/\.[^./\\]+$/, '')

/** "48 KB", "1.2 MB" */
export const fileSize = (bytes: number) =>
  bytes < 1024 * 1024
    ? `${Math.max(1, Math.round(bytes / 1024))} KB`
    : `${(bytes / 1024 / 1024).toFixed(1)} MB`

/** "48 KB · MusicXML", "1.2 MB · compressed MusicXML": what the import
 * shows about the chosen file. */
export function fileLabel(name: string, bytes: number): string {
  const kind = name.toLowerCase().endsWith('.mxl')
    ? 'compressed MusicXML'
    : 'MusicXML'
  return `${fileSize(bytes)} · ${kind}`
}

/** Title and composer from the score; the composer's spacing is tidied
 * (runs of white space, a missing space before "("). A score without a
 * title is named after its file. */
export function pieceDetails(
  score: { title: string; composer: string },
  fileName: string,
): PieceNames {
  return {
    title: score.title.trim() || baseName(fileName),
    composer: score.composer
      .replace(/\s+/g, ' ')
      .replace(/([^\s(])\(/g, '$1 (')
      .trim(),
  }
}

/** Storage adapters report a full device in their own words: IndexedDB as a
 * QuotaExceededError, files on a phone as ENOSPC / "No space left". */
export function isStorageFull(error: unknown): boolean {
  if (!(error instanceof Error)) return false
  return (
    error.name === 'QuotaExceededError' ||
    /ENOSPC|no space left|quota/i.test(error.message)
  )
}

// key signatures from 7 flats to 7 sharps: the major key with n accidentals
// is FIFTHS[n + 7], its relative minor FIFTHS[n + 10]
const FIFTHS = 'Cb Gb Db Ab Eb Bb F C G D A E B F# C# G# D# A#'.split(' ')

/** The key a signature of n sharps (n > 0) or flats (n < 0) stands for:
 * "D major" or "B minor" when the mode is known, "D major or B minor" when
 * it isn't. */
export function keyName(accidentals: number, mode?: string): string | undefined {
  const major = FIFTHS[accidentals + 7]
  const minor = FIFTHS[accidentals + 10]
  if (!Number.isInteger(accidentals) || !major || !minor) return undefined
  if (mode === 'major') return `${spell(major)} major`
  if (mode === 'minor') return `${spell(minor)} minor`
  return `${spell(major)} major or ${spell(minor)} minor`
}

/** What the import preview shows about a score it read: the key and time
 * signature it starts in and the tempo marked at the start (each if the
 * score says it), the last bar's number and the staves. */
export interface ImportSummary {
  key?: string
  meter?: string
  bars: string
  /** beats a minute, counting the beat unit `quarters` long (1.5 is a
   * dotted quarter) */
  bpm?: number
  quarters?: number
  parts: string
}

export function importSummary(
  score: Pick<LoadedScore, 'key' | 'meter' | 'parts' | 'playback'>,
): ImportSummary {
  const beat = markedBeat(score.playback, 0)
  const piano = score.parts.includes('rh') && score.parts.includes('lh')
  const others = score.parts.filter((p) => p === 'other').length
  const staves = (n: number) => `${n} ${n === 1 ? 'staff' : 'staves'}`
  return {
    key: score.key,
    meter: score.meter,
    bars: score.playback.measures.at(-1)?.label ?? '0',
    bpm: beat && Math.round(beat.bpm),
    quarters: beat?.quarters,
    parts: piano
      ? `Piano · RH, LH${others ? ` + ${staves(others)}` : ''}`
      : staves(score.parts.length),
  }
}

/** Shows what was read before saving: resolves to the details to save
 * (the learner may have changed them), or to undefined to save nothing. */
export type ConfirmImport = (preview: {
  details: PieceNames
  bytes: ArrayBuffer
  score: LoadedScore
}) => Promise<PieceNames | undefined>

/**
 * Reads a chosen file, checks that it is a score, and adds it to the library,
 * after `confirm` (when given) accepts it. Reports each step as it starts.
 * Resolves to the new piece, or to undefined when the signal aborted or the
 * import was not confirmed (nothing is saved then). Fails with an
 * ImportError.
 */
export async function importScore(
  ports: { notation: Pick<NotationRenderer, 'load'>; scores: ScoreStore },
  file: ChosenFile,
  options: {
    onStep?: (step: ImportStep) => void
    signal?: AbortSignal
    confirm?: ConfirmImport
    /** where the file came from (a score file unless a Maestro read it) */
    source?: PieceSource
  } = {},
): Promise<Piece | undefined> {
  const { onStep, signal, confirm, source = 'file' } = options
  if (!isScoreFileName(file.name)) throw new ImportError('unreadable')

  onStep?.('reading')
  let bytes: ArrayBuffer
  try {
    bytes = await file.read()
  } catch (cause) {
    throw new ImportError('unreadable', { cause })
  }

  onStep?.('checking')
  let details: PieceNames
  let score: LoadedScore
  try {
    const zipped = file.name.toLowerCase().endsWith('.mxl')
    const xml = zipped ? '' : new TextDecoder().decode(bytes)
    if (isCutOff(xml)) throw new Error('The file is cut off')
    score = await ports.notation.load(bytes)
    if (score.playback.measures.length === 0) throw new Error('No bars')
    // the file's own title and composer where it states them; a .mxl file
    // is zipped, so its come from the engraver's header
    const own = zipped ? {} : musicXmlDetails(xml)
    details = pieceDetails({ title: own.title ?? score.title, composer: own.composer ?? score.composer }, file.name)
  } catch (cause) {
    throw new ImportError('unreadable', { cause })
  }

  if (signal?.aborted) return undefined
  if (confirm) {
    const chosen = await confirm({ details, bytes, score })
    if (!chosen || signal?.aborted) return undefined
    details = pieceDetails(chosen, file.name)
  }
  onStep?.('saving')
  try {
    return await ports.scores.add(bytes, {
      ...details,
      bars: score.playback.measures.at(-1)!.label,
      source,
    })
  } catch (cause) {
    throw new ImportError(isStorageFull(cause) ? 'storage-full' : 'not-saved', {
      cause,
    })
  }
}
