// Checks the records of a backup before any is written: the file may be
// damaged, made by hand, or from a newer version of the app. What the app
// itself reads from a record is checked; fields it doesn't know are kept.
import { COLLECTION_SCHEMA_VERSION, type Collection } from './collection'
import type { DrillResult } from './drill-result'
import { drill } from './drills'
import { SCHEMA_VERSION, type Piece } from './piece'
import type { PieceDraft } from './ports/score-store'
import type { PracticeRecord } from './practice-record'
import type { Patch } from './score-edit/patch'
import type { Transcription } from './transcription'

/** A transcription in a backup: each line's crop by the SHA-256 it is kept
 * under. */
export type PackedTranscription = Omit<Transcription, 'lines'> & {
  lines: (Omit<Transcription['lines'][number], 'crop'> & {
    crop: string
    type: string
  })[]
}

/** A piece in a backup, with all that is kept for it. */
export interface PackedPiece {
  piece: Piece
  patches: Patch[]
  draft?: PieceDraft
  transcription?: PackedTranscription
}

/** A record that can't be used: not what the app writes, or from a newer
 * version of it. */
export class BadRecord extends Error {
  override name = 'BadRecord'
  constructor(readonly kind: 'damaged' | 'newer' = 'damaged') {
    super(`Record: ${kind}`)
  }
}

type Fields = Record<string, unknown>
function check(ok: boolean): asserts ok {
  if (!ok) throw new BadRecord()
}
const fields = (value: unknown): Fields => {
  check(typeof value === 'object' && value !== null && !Array.isArray(value))
  return value as Fields
}
export const listOf = (value: unknown): unknown[] => {
  check(Array.isArray(value))
  return value
}

const LONGEST_TEXT = 100_000
const isText = (v: unknown): v is string =>
  typeof v === 'string' && v.length <= LONGEST_TEXT
const isXml = (v: unknown) => typeof v === 'string'
const isNumber = (v: unknown): v is number =>
  typeof v === 'number' && Number.isFinite(v) && v >= 0
const isCount = (v: unknown) => isNumber(v) && Number.isSafeInteger(v)
const orNone = (v: unknown, is: (v: unknown) => boolean) =>
  v === undefined || is(v)
const every = (v: unknown, is: (v: unknown) => boolean) =>
  Array.isArray(v) && v.every(is)
const isId = (v: unknown) =>
  typeof v === 'string' &&
  /^[\da-f]{8}-[\da-f]{4}-[\da-f]{4}-[\da-f]{4}-[\da-f]{12}$/.test(v)
export const isHash = (v: unknown): v is string =>
  typeof v === 'string' && /^[\da-f]{64}$/.test(v)
/** A time as Date.toISOString writes it: these are compared as text. */
export const isTime = (v: unknown): v is string =>
  typeof v === 'string' &&
  /^\d{4}-\d\d-\d\dT\d\d:\d\d:\d\d\.\d{3}Z$/.test(v) &&
  !Number.isNaN(Date.parse(v))

/** What every record has. */
function checkRecord(r: Fields, version: number) {
  check(isCount(r.schemaVersion))
  if ((r.schemaVersion as number) > version) throw new BadRecord('newer')
  check(r.schemaVersion === version)
  check(isId(r.id) && isTime(r.createdAt) && isTime(r.updatedAt))
  check(r.deleted === false)
}

function checkPatch(value: unknown): Patch {
  for (const change of listOf(value)) {
    const c = fields(change)
    const measures = isText(c.part) && isCount(c.at) && every(c.measures, isXml)
    check(
      c.op === 'replace'
        ? isText(c.part) && isText(c.id) && isXml(c.from) && isXml(c.to)
        : c.op === 'insert' || c.op === 'delete'
          ? measures
          : c.op === 'header' && every(c.from, isXml) && every(c.to, isXml),
    )
  }
  return value as Patch
}

export function checkDraft(value: unknown): PieceDraft {
  const d = fields(value)
  check(isCount(d.base) && isText(d.updatedAt))
  checkPatch(d.patch)
  if (d.start !== undefined) {
    const s = fields(d.start)
    check(isXml(s.xml) && isText(s.title) && isText(s.composer))
  }
  return value as PieceDraft
}

function checkTranscription(value: unknown): PackedTranscription {
  const t = fields(value)
  check(isCount(t.maestro))
  const lines = listOf(t.lines)
  for (const line of lines) {
    const l = fields(line)
    check(isCount(l.photo) && isCount(l.line) && isText(l.name))
    check(every(l.measures, isText) && orNone(l.confidence, isNumber))
    check(isHash(l.crop) && isText(l.type))
    check(/^(image\/[\w.+-]+)?$/.test(l.type as string))
  }
  for (const issue of listOf(t.issues)) {
    const i = fields(issue)
    check(
      i.kind === 'off'
        ? isText(i.measure) && isNumber(i.beats) && isNumber(i.of)
        : i.kind === 'unsure' &&
            isCount(i.line) &&
            (i.line as number) < lines.length &&
            every(i.measures, isText) &&
            orNone(i.checked, (v) => typeof v === 'boolean'),
    )
  }
  return value as PackedTranscription
}

const isSource = (v: unknown) =>
  v === 'file' ||
  v === 'new' ||
  isCount(fields(v).maestro) ||
  (isText(fields(v).shared) && isCount(fields(v).level) && isText(fields(v).style) && isTime(fields(v).updated))

function checkFacts(value: unknown) {
  const f = fields(value)
  check([f.arranger, f.key, f.time].every((v) => orNone(v, isText)))
  check(every(f.keys, isText))
  check(orNone(f.level, isNumber))
  if (f.tempo === undefined) return
  const tempo = fields(f.tempo)
  check(isNumber(tempo.bpm) && isNumber(tempo.quarters))
}

export function checkPiece(value: unknown): PackedPiece {
  const { piece: record, patches, draft, transcription } = fields(value)
  checkRecord(fields(record), SCHEMA_VERSION)
  const saved = listOf(patches).map(checkPatch)
  const piece = {
    ...(record as Piece),
    // counts the edits the piece comes with
    edits: saved.length,
  }
  check(isText(piece.title) && isText(piece.composer))
  check(orNone(piece.arranger, isText) && isText(piece.bars))
  check(isHash(piece.scoreHash))
  check(['learning', 'backlog', 'done'].includes(piece.stage))
  // below zero for a piece above the ones placed by their date
  check(piece.place === undefined || Number.isFinite(piece.place))
  check(isSource(piece.source))
  if (piece.facts !== undefined) checkFacts(piece.facts)
  return {
    piece,
    patches: saved,
    ...(draft !== undefined && { draft: checkDraft(draft) }),
    ...(transcription !== undefined && {
      transcription: checkTranscription(transcription),
    }),
  }
}

export function checkCollection(value: unknown): Collection {
  checkRecord(fields(value), COLLECTION_SCHEMA_VERSION)
  const c = value as Collection
  check(isText(c.name) && c.name.trim() !== '')
  check(every(c.pieceIds, isId))
  const added = fields(c.addedAt)
  check(c.pieceIds.every((id) => isTime(added[id])))
  check(c.starredAt === null || isTime(c.starredAt))
  return c
}

export function checkDrillResult(value: unknown): DrillResult {
  const r = fields(value)
  checkRecord(r, SCHEMA_VERSION)
  check(isText(r.drill))
  // a drill this version doesn't have
  if (!drill(r.drill as string)) throw new BadRecord('newer')
  check(r.mode === undefined || r.mode === 'cards')
  check(r.unfinished === undefined || r.unfinished === true)
  check(isTime(r.startedAt) && isTime(r.finishedAt))
  check(isCount(r.asked) && isCount(r.correct))
  for (const answer of listOf(r.answers)) {
    const a = fields(answer)
    check(isText(a.item) && (a.given === null || isText(a.given)))
    check(typeof a.correct === 'boolean' && isNumber(a.ms))
  }
  return value as DrillResult
}

export function checkPractice(value: unknown): PracticeRecord {
  const r = fields(value)
  checkRecord(r, SCHEMA_VERSION)
  check(isId(r.pieceId) && isTime(r.practisedAt))
  // the count-in before the first bar is before 0
  check(Number.isFinite(r.positionMs) && Number.isFinite(r.progress))
  check(isText(r.bar) && isText(r.lastBar))
  if (r.loop !== null) {
    const loop = fields(r.loop)
    check(isCount(loop.from) && isCount(loop.to) && isText(loop.label))
  }
  check(r.tempo === undefined || isNumber(r.tempo))
  check(r.hands === undefined || ['both', 'rh', 'lh'].includes(r.hands as string))
  for (const days of [r.playedMs, ...Object.values(fields(r.playedIn))])
    for (const [day, ms] of Object.entries(fields(days)))
      check(/^\d{4}-\d\d-\d\d( [\w-]+)?$/.test(day) && isNumber(ms))
  return value as PracticeRecord
}
