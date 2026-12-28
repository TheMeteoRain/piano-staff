// Importing a score again in place of a piece's own: what is known of both
// is compared, and the new one is only taken when it isn't worse. A wrong
// note in a measure that adds up is not seen: there is nothing to compare
// it with.
import { barsOff, maestroName } from '../photo-import'
import { maestroOf, type Piece, type PieceSource } from '../piece'
import type { ScoreExporter } from '../ports/score-exporter'
import type { ScoreStore } from '../ports/score-store'
import type { Transcription } from '../transcription'
import { writeMusicXml } from './musicxml-write'
import { trimmedMusicXml } from './new-score'
import { musicXml, savedScore } from './played-file'

/** What can be told about how well a score was read. */
export interface ScoreState {
  measures: number
  /** measures that don't add up */
  off: number
  /** lines Maestro was less sure of, when one read the score */
  unsure?: number
  maestro?: number
}

/** A score imported again, not taken yet. */
export interface NewScoreFile {
  file: ArrayBuffer
  /** the written number of its last measure */
  bars: string
  source: PieceSource
  transcription?: Transcription
}

export interface ScoreComparison {
  now: ScoreState
  next: ScoreState
  /** what is worse in the new score, first what counts most */
  worse?: 'off' | 'measures' | 'unsure'
  /** saved edits, and a draft of unsaved ones, that would be lost */
  edits: number
}

type Stores = {
  scores: Pick<ScoreStore, 'file' | 'patches' | 'draft' | 'transcription'>
  exporter: ScoreExporter
}

const measuresIn = (xml: string) =>
  (xml.match(/<part\b[\s\S]*?<\/part>/)?.[0] ?? '').match(/<measure\b/g)?.length ?? 0

function stateOf(xml: string, source: PieceSource, transcription?: Transcription): ScoreState {
  // the empty measures at its end don't count
  const played = trimmedMusicXml(xml) ?? xml
  const maestro = maestroOf({ source })
  return {
    measures: measuresIn(played),
    off: barsOff(played).length,
    ...(maestro !== undefined && { maestro }),
    ...(maestro !== undefined &&
      transcription && {
        unsure: transcription.issues.filter((i) => i.kind === 'unsure' && !i.checked).length,
      }),
  }
}

/** Compares a piece's score, as saved, with one imported again. */
export async function compareScores(
  piece: Piece,
  next: NewScoreFile,
  stores: Stores,
): Promise<ScoreComparison> {
  const { scores, exporter } = stores
  const own = await savedScore(piece, stores)
  if (!own) throw new Error('The score file is missing')
  const now = stateOf(writeMusicXml(own), piece.source, await scores.transcription(piece.id))
  const then = stateOf(await musicXml(next.file, exporter), next.source, next.transcription)
  const worse =
    then.off > now.off
      ? 'off'
      : then.measures < now.measures
        ? 'measures'
        : then.off === now.off && (then.unsure ?? 0) > (now.unsure ?? Infinity)
          ? 'unsure'
          : undefined
  const draft = (await scores.draft(piece.id))?.base === piece.edits
  return {
    now,
    next: then,
    ...(worse && { worse }),
    edits: piece.edits + (draft ? 1 : 0),
  }
}

/** Gives the piece the score imported again; everything else about it
 * stays. `undo` puts the old one back, with its edits. */
export async function importAgain(
  id: string,
  { file, bars, source, transcription }: NewScoreFile,
  scores: Pick<ScoreStore, 'replaceScore' | 'transcription' | 'saveTranscription'>,
): Promise<{ piece: Piece; undo: () => Promise<Piece> }> {
  const read = await scores.transcription(id)
  const { piece, was } = await scores.replaceScore(id, { file, patches: [], bars, source })
  if (transcription)
    try {
      await scores.saveTranscription(id, transcription)
    } catch (error) {
      await scores.replaceScore(id, was)
      throw error
    }
  return {
    piece,
    async undo() {
      const back = await scores.replaceScore(id, was)
      if (read) await scores.saveTranscription(id, read)
      return back.piece
    },
  }
}

const WORSE = {
  off: 'The new one has more measures that don’t add up, so yours was kept.',
  measures: 'The new one has fewer measures, so yours was kept.',
  unsure: 'Maestro was less sure of the new one, so yours was kept.',
}
/** What the comparison comes to, in a sentence. */
export function comparisonLine({ worse, now, next }: ScoreComparison): string {
  if (worse) return WORSE[worse]
  if (next.off < now.off) return 'The new one has fewer measures to check.'
  if (now.unsure !== undefined && next.unsure !== undefined && next.unsure < now.unsure)
    return 'Maestro was surer of the new one.'
  if (next.measures > now.measures) return 'The new one has more measures.'
  return 'Neither is better by these numbers.'
}

export interface ComparisonRow {
  label: string
  now: string
  next: string
  /** whether the new number is better; undefined when neither is */
  better?: boolean
}
/** The two scores side by side, a row for each thing compared. */
export function comparisonRows({ now, next }: ScoreComparison): ComparisonRow[] {
  const by = (s: ScoreState) => (s.maestro === undefined ? '–' : maestroName(s.maestro))
  const row = (label: string, a: number, b: number, more = false): ComparisonRow => ({
    label,
    now: String(a),
    next: String(b),
    ...(a !== b && { better: b > a === more }),
  })
  return [
    ...(now.maestro !== undefined || next.maestro !== undefined
      ? [{ label: 'Transcribed by', now: by(now), next: by(next) }]
      : []),
    row('Measures', now.measures, next.measures, true),
    row('Don’t add up', now.off, next.off),
    ...(now.unsure !== undefined && next.unsure !== undefined
      ? [row('Less sure lines', now.unsure, next.unsure)]
      : []),
  ]
}
