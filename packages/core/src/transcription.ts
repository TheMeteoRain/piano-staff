import type { PhotoReading } from './ports/photo-reader'
import { barsOff, unsureLines } from './photo-import'
import { readMusicXml } from './score-edit/musicxml-read'

/** A line of a piece Maestro transcribed, kept with the piece. */
export interface TranscribedLine {
  /** 1-based, in reading order: the image it came from and its line there */
  photo: number
  line: number
  /** the image as the import named it: "Photo 2", "Page 3" */
  name: string
  /** the ids of its measures in the piece's first part, in written order */
  measures: string[]
  /** the straightened crop the notes were read from (white paper) */
  crop: Blob
  /** the reader's confidence, 0–1, when the model reports one */
  confidence?: number
}

/** Something Maestro's reading left to check: a measure that doesn't add
 * up (its beats as read), or a line the reader was less confident about,
 * until the learner marks it checked. Measures are named by id, so they
 * follow their measures through edits. */
export type TranscriptionIssue =
  | { kind: 'off'; measure: string; beats: number; of: number }
  | { kind: 'unsure'; line: number; measures: string[]; checked?: boolean }

/** What Maestro read, kept with a piece it transcribed (ScoreStore). */
export interface Transcription {
  /** the Maestro that read it: Maestro 3 */
  maestro: number
  lines: TranscribedLine[]
  issues: TranscriptionIssue[]
}

/** A reading as kept with its piece: its lines with their measures by id,
 * and the measures to check. `names` names each image by its place in the
 * reading (ReadSource.names). */
export function transcriptionOf(
  reading: PhotoReading,
  maestro: number,
  names: string[],
): Transcription {
  const ids = readMusicXml(reading.musicxml).parts[0]?.measures.map((m) => m.id) ?? []
  const lines = reading.lines.map(
    (l): TranscribedLine => ({
      photo: l.photo,
      line: l.line,
      name: names[l.photo - 1] ?? `Photo ${l.photo}`,
      measures: ids.slice(l.bars[0] - 1, l.bars[1]),
      crop: l.crop,
      ...(l.confidence !== undefined && { confidence: l.confidence }),
    }),
  )
  const unsure = new Set(unsureLines(reading.lines))
  return {
    maestro,
    lines,
    issues: [
      ...barsOff(reading.musicxml).flatMap((b): TranscriptionIssue[] =>
        ids[b.bar - 1]
          ? [{ kind: 'off', measure: ids[b.bar - 1]!, beats: b.beats, of: b.of }]
          : [],
      ),
      ...reading.lines.flatMap((l, k): TranscriptionIssue[] =>
        unsure.has(l) ? [{ kind: 'unsure', line: k, measures: lines[k]!.measures }] : [],
      ),
    ],
  }
}
