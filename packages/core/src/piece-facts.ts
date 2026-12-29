// Everything known of a piece, as the rows its page lists: what its score
// states, where it is from and how far the learner is with it. Every piece has
// the same rows in the same order.
import { LEVELS } from './browse'
import { addedLabel, longDate, stageLabel } from './library'
import { maestroName } from './photo-import'
import { pieceArranger, type ScoreCredits } from './piece-details'
import { durationLabel } from './drill-result'
import type { Piece, PieceFacts, PieceSource } from './piece'
import { practisedLabel, type PracticeRecord } from './practice-record'
import { playedDaysLabel, practiceTimeLabel, PROGRESS_DAYS, recentPlayedMs } from './progress'
import { SHARED_SOURCES, type SharedPiece, type SharedVersion } from './shared'

export interface Fact {
  term: string
  value: string
}

/** What is read from the score itself while its page is open. */
export interface ReadScore extends Partial<PieceFacts>, ScoreCredits {
  /** how long it plays as written, repeats included; null while that is
   * worked out */
  durationMs?: number | null
}

const duration = ({ durationMs }: ReadScore) =>
  durationMs === null ? '…' : durationMs && durationLabel(durationMs)
const tempo = (facts: Pick<PieceFacts, 'tempo'> | undefined) => facts?.tempo && `${facts.tempo.bpm} bpm`

/** Every row, in the order they are always listed. */
const TERMS = [
  'Title', 'Composer', 'Arranger',
  'Words', 'Instruments', 'Duration',
  'Measures', 'Key', 'Time',
  'Tempo', 'Level', 'Style',
  'Stage', 'Reached', 'Last practised',
  'Time practised', 'By day', 'Last loop', 'Collections',
  'From', 'Updated', 'Added',
  'Saved edits', 'Rights',
] as const

/** All the rows, with "–" for what isn't known, so each is always in the
 * same place. */
const listed = (
  values: Partial<Record<(typeof TERMS)[number], string | number | false | null>>,
): Fact[] => TERMS.map((term) => ({ term, value: String(values[term] || '–') }))

const words = ({ words, translation }: ReadScore) =>
  [words, translation && `transl. ${translation}`].filter(Boolean).join(', ')

function fromLabel(source: PieceSource) {
  if (source === 'file') return 'A score file'
  if (source === 'new') return 'Written in the editor'
  return 'maestro' in source ? `Transcribed by ${maestroName(source.maestro)}` : 'Shared'
}

export function pieceFacts(
  piece: Piece,
  { record, collections = [], read = {}, now = new Date() }: {
    record?: PracticeRecord
    read?: ReadScore
    collections?: string[]
    now?: Date
  } = {},
): Fact[] {
  const shared =
    typeof piece.source === 'object' && 'shared' in piece.source ? piece.source : undefined
  const added = addedLabel(piece.createdAt, now).replace('Added ', '')
  const played = record ? recentPlayedMs(record, now) : 0
  return listed({
    Title: piece.title,
    Composer: piece.composer,
    Arranger: pieceArranger(piece),
    Words: words(read),
    Instruments: read.instruments,
    Duration: duration(read),
    Measures: piece.bars,
    Key: piece.facts?.keys.join(', '),
    Time: piece.facts?.time,
    Tempo: tempo(piece.facts),
    Level: LEVELS[shared?.level ?? piece.facts?.level ?? -1],
    Style: shared?.style,
    Stage: stageLabel(piece.stage),
    Reached: record && `Measure ${record.bar} of ${record.lastBar}`,
    'Last practised': record && practisedLabel(record.practisedAt, now),
    'Time practised': played > 0 && `${practiceTimeLabel(played)} in the last ${PROGRESS_DAYS} days`,
    'By day': record && playedDaysLabel(record, now),
    'Last loop': record?.loop && `Measures ${record.loop.label}`,
    Collections: collections.join(', '),
    From: fromLabel(piece.source),
    Updated: shared && longDate(shared.updated),
    Added: added.charAt(0).toUpperCase() + added.slice(1),
    'Saved edits': piece.edits,
    Rights: read.rights,
  })
}

export function sharedFacts(
  piece: SharedPiece,
  version: SharedVersion,
  read: ReadScore = {},
): Fact[] {
  const from = SHARED_SOURCES[version.from]
  return listed({
    Title: piece.title,
    Composer: piece.composer,
    Arranger: read.arranger,
    Words: words(read),
    Instruments: read.instruments,
    Duration: duration(read),
    Measures: version.bars,
    // the picked score's own: an easy version is often in another key
    Key: (read.keys?.length ? read.keys : piece.keys)?.join(', '),
    Time: piece.time,
    Tempo: tempo(read),
    Level: LEVELS[version.level],
    Style: piece.style,
    From: from?.name,
    Updated: longDate(version.updated),
    Rights: from?.licence,
  })
}
