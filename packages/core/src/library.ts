import { fold, surname } from './browse'
import { fileSize } from './import-score'
import { pieceArranger } from './piece-details'
import { placeOf } from './own-order'
import type { Piece, PieceFacts, PieceStage } from './piece'
import { practisedLabel, type PracticeRecord } from './practice-record'

/** The Library's stage switch: one stage, or every piece. */
export type LibraryStage = PieceStage | 'all'
/** `order` is the learner's own. */
export type LibrarySort = 'order' | 'practised' | 'added' | 'title' | 'composer'

export interface LibraryQuery {
  search: string
  stage: LibraryStage
  sort: LibrarySort
}

/** The stages in the switch's order, with their names and what each means. */
export const STAGES: { value: PieceStage; label: string; hint: string }[] = [
  { value: 'learning', label: 'Learning', hint: 'on it now' },
  { value: 'backlog', label: 'Backlog', hint: 'for later' },
  { value: 'done', label: 'Done', hint: 'can play it' },
]

export const stageLabel = (stage: PieceStage) =>
  STAGES.find((s) => s.value === stage)!.label

/** Each stage's sort when the learner switches to it: Backlog shows the
 * newest first, the others the most recently practised. */
export const stageSort = (stage: LibraryStage): LibrarySort =>
  stage === 'backlog' ? 'added' : 'practised'

/** Practice records by piece id. */
export type PracticeByPiece = ReadonlyMap<string, PracticeRecord>

/** Every word of the search appears in the title or the composer. */
export function matchesSearch(piece: Piece, search: string): boolean {
  const haystack = fold(`${piece.title} ${piece.composer}`)
  return fold(search)
    .split(/\s+/)
    .every((word) => haystack.includes(word))
}

/** How many of the pieces each stage holds. */
export function stageCounts(pieces: Piece[]): Record<LibraryStage, number> {
  const counts = { all: 0, learning: 0, backlog: 0, done: 0 }
  for (const piece of pieces) {
    counts.all++
    counts[piece.stage]++
  }
  return counts
}

const byText = (a: string, b: string) =>
  a.localeCompare(b, undefined, { sensitivity: 'base', numeric: true })

// newest first
const byAdded = (a: Piece, b: Piece) => b.createdAt.localeCompare(a.createdAt)

const COMPARE: Record<
  LibrarySort,
  (a: Piece, b: Piece, practice: PracticeByPiece) => number
> = {
  order: (a, b) => placeOf(a) - placeOf(b) || byAdded(a, b),
  // most recently practised first, then the pieces never practised, newest
  // first
  practised: (a, b, practice) =>
    (practice.get(b.id)?.practisedAt ?? '').localeCompare(
      practice.get(a.id)?.practisedAt ?? '',
    ) || byAdded(a, b),
  added: byAdded,
  title: (a, b) => byText(a.title, b.title),
  composer: (a, b) =>
    byText(surname(a.composer), surname(b.composer)) || byText(a.title, b.title),
}

const MONTHS = 'Jan Feb Mar Apr May Jun Jul Aug Sep Oct Nov Dec'.split(' ')
const day = (d: Date) =>
  new Date(d.getFullYear(), d.getMonth(), d.getDate()).getTime()

const LONG_MONTHS =
  'January February March April May June July August September October November December'.split(
    ' ',
  )
/** "3 January 2027", in the device's time zone. */
export function longDate(time: string): string {
  const at = new Date(time)
  return `${at.getDate()} ${LONG_MONTHS[at.getMonth()]} ${at.getFullYear()}`
}

/** When a piece was added, in the device's time zone: "Added today",
 * "Added yesterday", "Added 12 Oct", or with the year when it differs. */
export function addedLabel(createdAt: string, now = new Date()): string {
  const added = new Date(createdAt)
  const days = Math.round((day(now) - day(added)) / 86_400_000)
  if (days === 0) return 'Added today'
  if (days === 1) return 'Added yesterday'
  const date = `${added.getDate()} ${MONTHS[added.getMonth()]}`
  return `Added ${added.getFullYear() === now.getFullYear() ? date : `${date} ${added.getFullYear()}`}`
}

/** A piece's meta line: "Claude Debussy · arr. Ann Lee · 72 measures", each
 * part only when it is known. A line never breaks between a
 * count and its unit, or after "arr.". */
export function pieceMeta(piece: Piece): string {
  const arranger = pieceArranger(piece)
  return [
    piece.composer,
    arranger && `arr.\u00a0${arranger}`,
    `${piece.bars}\u00a0${piece.bars === '1' ? 'measure' : 'measures'}`,
  ]
    .filter(Boolean)
    .join(' · ')
}

/** A piece's key, time and tempo as one line, "E♭ major · 3/4 · 72 bpm",
 * each only when its score states it; empty when it states none or hasn't
 * been read. `tempo: false` leaves the tempo out, for the web, which draws
 * it with its beat unit ("♩ = 72"). */
export function factsLine(facts: PieceFacts | undefined, { tempo = true } = {}): string {
  return [facts?.keys[0], facts?.time, tempo && facts?.tempo && `${facts.tempo.bpm} bpm`]
    .filter(Boolean)
    .join(' · ')
}

const WEEKDAYS = 'Sun Mon Tue Wed Thu Fri Sat'.split(' ')

/** A piece row's fact after "Measure n of N", short so both fit on a phone:
 * the last loop ("loop 9–12"), or the day the piece was last practised, never
 * the time: "today", "yesterday", the weekday within a week ("Mon"), then the
 * date ("12 Oct"). */
export function rowFact(record: PracticeRecord, now = new Date()): string {
  if (record.loop) return `loop ${record.loop.label}`
  const at = new Date(record.practisedAt)
  const days = Math.round((day(now) - day(at)) / 86_400_000)
  if (days <= 0) return 'today'
  if (days === 1) return 'yesterday'
  if (days < 7) return WEEKDAYS[at.getDay()]!
  return practisedLabel(record.practisedAt, now)
}

/** The Continue panel's line after "Continue": where the learner is and
 * when they were last there ("measure 16 of 78 · today", "· 3 days ago"),
 * and the time on a piece practised today (", 19:10"), shown where there's
 * room. */
export function continueLine(
  record: PracticeRecord,
  now = new Date(),
): { detail: string; time: string } {
  const [when, time] = practisedLabel(record.practisedAt, now).split(', ')
  return {
    detail: `measure ${record.bar} of ${record.lastBar} · ${when!.charAt(0).toLowerCase()}${when!.slice(1)}`,
    time: time ? `, ${time}` : '',
  }
}

/** The pieces the library shows for a search, a stage and a sort order.
 * `listed`: they come in their own order already (a collection's). */
export function libraryView(
  pieces: Piece[],
  query: LibraryQuery,
  practice?: PracticeByPiece,
  listed = false,
): Piece[] {
  const shown = pieces.filter(
    (p) =>
      (query.stage === 'all' || p.stage === query.stage) &&
      matchesSearch(p, query.search),
  )
  return listed && query.sort === 'order'
    ? shown
    : shown.sort((a, b) => COMPARE[query.sort](a, b, practice ?? new Map()))
}

const scores = (n: number) => `${n} ${n === 1 ? 'score' : 'scores'}`

/** The line under the Library title: how many scores, how many are being
 * learned, and whether any was practised today (in the device's time
 * zone); in Backlog, how many wait there instead ("14 scores · 4 in
 * backlog"). Parts the data doesn't support are left out. */
export function librarySummary(
  pieces: Piece[],
  practice: PracticeByPiece = new Map(),
  now = new Date(),
  stage: LibraryStage = 'learning',
): string {
  const counts = stageCounts(pieces)
  const parts = [scores(counts.all)]
  if (stage === 'backlog') {
    if (counts.backlog > 0) parts.push(`${counts.backlog} in backlog`)
    return parts.join(' · ')
  }
  const today = day(now)
  if (counts.learning > 0) parts.push(`${counts.learning} learning`)
  if (
    pieces.some((p) => {
      const at = practice.get(p.id)?.practisedAt
      return at !== undefined && day(new Date(at)) === today
    })
  )
    parts.push('practised today')
  return parts.join(' · ')
}

/** What the library keeps on the device: "14 pieces · 3.4 MB", or "0
 * pieces". */
export const libraryStorageLabel = (pieces: number, bytes: number) =>
  pieces === 0
    ? '0 pieces'
    : `${pieces} ${pieces === 1 ? 'piece' : 'pieces'} · ${fileSize(bytes)}`
