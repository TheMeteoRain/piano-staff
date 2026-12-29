// Backup and restore: the whole library as one .zip the learner keeps, the
// same on web, desktop and phone. `backup.json` holds the records, `files/`
// the score files and line crops by their SHA-256. Restoring adds and never
// deletes: record by record the newer version stays, and everything in the
// file is checked before the first record is written.
import { strFromU8, strToU8 } from 'fflate/browser'
import {
  BadRecord,
  checkCollection,
  checkDraft,
  checkDrillResult,
  checkPiece,
  checkPractice,
  isTime,
  listOf,
  type PackedPiece,
} from './backup-check'
import {
  BadZip,
  LARGEST_FILE,
  LARGEST_RECORDS,
  openZip,
  zipWriter,
} from './backup-zip'
import { freeName, type Collection } from './collection'
import type { DrillResult } from './drill-result'
import type { SavedFile } from './export'
import type { CollectionStore } from './ports/collection-store'
import type { DrillResults } from './ports/drill-results'
import type { PracticeRecords } from './ports/practice-records'
import type { PreferenceKey, Preferences } from './ports/preferences'
import type {
  BroughtIn,
  PieceDraft,
  ScoreStore,
  WholePiece,
} from './ports/score-store'
import type { Piece } from './piece'
import { longDate } from './library'
import { dayKey, type PracticeRecord } from './practice-record'
import { DEFAULT_PREFERENCES, readPreference } from './preferences'

/** Version of the backup file; the records in it carry their own. */
const FORMAT_VERSION = 1
const FORMAT = 'musical-sight-backup'
const RECORDS = 'backup.json'
/** the id a new piece not saved yet keeps its draft under */
const NEW_PIECE = 'new'

/** Where the learner's data is kept. */
export interface LearnerData {
  scores: ScoreStore
  collections: CollectionStore
  drillResults: DrillResults
  practice: PracticeRecords
  preferences: Preferences
}

/** The SHA-256 of a file, as score files are named by. */
export async function sha256(data: ArrayBuffer): Promise<string> {
  const digest = new Uint8Array(await crypto.subtle.digest('SHA-256', data))
  return Array.from(digest, (b) => b.toString(16).padStart(2, '0')).join('')
}

/** "Musical Sight backup 2026-12-23.zip", by the local date. */
export const backupName = (date: Date) =>
  `Musical Sight backup ${dayKey(date)}.zip`

// ---- making a backup ----

export interface MadeBackup {
  file: SavedFile
  pieces: number
  /** what couldn't go in: titles of pieces whose file is missing or can't
   * be read, and the like */
  leftOut: string[]
}

/** A piece and all kept for it, as it was at one moment: read again when it
 * changed in between. */
async function wholePiece(scores: ScoreStore, id: string) {
  for (;;) {
    const piece = await scores.get(id)
    if (!piece) return undefined
    const patches = await scores.patches(id)
    const draft = await scores.draft(id)
    const transcription = await scores.transcription(id)
    if ((await scores.get(id))?.updatedAt === piece.updatedAt)
      return { piece, patches, draft, transcription }
  }
}

/** Makes the backup. Each record is checked as a restore checks it, so what
 * goes in can come out; one that can't is left out and named. */
export async function makeBackup(
  { scores, collections, drillResults, practice, preferences }: LearnerData,
  { appVersion = '', now = new Date() } = {},
): Promise<MadeBackup> {
  const zip = zipWriter()
  const leftOut: string[] = []
  const files = new Set<string>()
  function addFile(hash: string, data: ArrayBuffer, packed: boolean) {
    if (files.has(hash)) return
    files.add(hash)
    zip.add(`files/${hash}`, [new Uint8Array(data)], packed)
  }
  // a record as text, once it reads back as one
  const written = (record: unknown, read: (value: unknown) => unknown) => {
    const text = JSON.stringify(record)
    read(JSON.parse(text))
    return text
  }
  function writeAll<T>(
    records: T[],
    read: (value: unknown) => unknown,
    name: (record: T) => string,
  ) {
    return records.flatMap((record) => {
      try {
        return [written(record, read)]
      } catch (error) {
        console.warn('Left out of the backup', record, error)
        leftOut.push(name(record))
        return []
      }
    })
  }

  const pieces: string[] = []
  for (const { id, title } of await scores.list()) {
    try {
      const whole = await wholePiece(scores, id)
      // deleted since the list was read
      if (!whole) continue
      const { piece, patches, draft, transcription } = whole
      const file = await scores.file(piece.scoreHash)
      if (
        !file ||
        file.byteLength > LARGEST_FILE ||
        (await sha256(file)) !== piece.scoreHash
      )
        throw new Error('The score file is missing or damaged')
      const crops = await Promise.all(
        (transcription?.lines ?? []).map(async (line) => {
          const data = await line.crop.arrayBuffer()
          return { data, hash: await sha256(data) }
        }),
      )
      const packed: PackedPiece = {
        piece,
        patches,
        draft,
        transcription: transcription && {
          ...transcription,
          lines: transcription.lines.map(({ crop, ...line }, i) => ({
            ...line,
            crop: crops[i]!.hash,
            type: crop.type,
          })),
        },
      }
      const text = written(packed, checkPiece)
      // .mxl files and crops are compressed already
      const head = new Uint8Array(file, 0, Math.min(2, file.byteLength))
      addFile(piece.scoreHash, file, head[0] === 0x50 && head[1] === 0x4b)
      for (const { hash, data } of crops) addFile(hash, data, true)
      pieces.push(text)
    } catch (error) {
      if (error instanceof BadZip) throw error
      console.warn(`Left out of the backup: ${title}`, error)
      leftOut.push(title)
    }
  }
  const newDraft = await scores.draft(NEW_PIECE)
  const settings = Object.fromEntries(
    preferenceKeys.map((key) => [key, preferences.get(key)]),
  )

  // the records go in one at a time, never as one long text
  const list = (name: string, texts: string[]) => [
    `,\n"${name}":[`,
    ...texts.map((text, i) => (i ? `,\n${text}` : text)),
    ']',
  ]
  const records = [
    `{"format":"${FORMAT}","version":${FORMAT_VERSION},"appVersion":${JSON.stringify(appVersion)},"createdAt":"${now.toISOString()}"`,
    ...list('pieces', pieces),
    ...list(
      'newPiece',
      writeAll(newDraft ? [newDraft] : [], checkDraft, () => 'An unsaved new score'),
    ),
    ...list(
      'collections',
      writeAll(await collections.list(), checkCollection, (c) => c.name),
    ),
    ...list(
      'drillResults',
      writeAll(await drillResults.list(), checkDrillResult, () => 'A drill result'),
    ),
    ...list(
      'practice',
      writeAll(await practice.list(), checkPractice, () => 'A practice record'),
    ),
    `,\n"settings":${JSON.stringify(settings)}}\n`,
  ].map((text) => strToU8(text))
  if (records.reduce((sum, r) => sum + r.length, 0) > LARGEST_RECORDS)
    throw new BadZip('too-large')
  zip.add(RECORDS, records)

  return {
    file: { name: backupName(now), data: zip.end(), type: 'application/zip' },
    pieces: pieces.length,
    leftOut,
  }
}

// ---- opening one ----

export type BackupProblem =
  | 'not-backup'
  | 'damaged'
  | 'missing-file'
  | 'changed-file'
  | 'newer'
  | 'too-large'

/** Why a file can't be restored, as `message` tells the learner. Nothing on
 * the device has changed. */
export class BadBackup extends Error {
  override name = 'BadBackup'
  constructor(
    readonly problem: BackupProblem,
    title = '',
  ) {
    super(
      {
        'not-backup':
          'This file isn’t a Musical Sight backup. Look for one named “Musical Sight backup” and a date.',
        damaged:
          'This backup is damaged, so nothing was restored. Try another copy of it.',
        'missing-file': `The score of “${title}” is missing from this backup, so nothing was restored. Try another copy of it.`,
        'changed-file': `The score of “${title}” is damaged in this backup, so nothing was restored. Try another copy of it.`,
        newer:
          'This backup was made by a newer version of the app. Update the app, then choose the file again.',
        'too-large':
          'This file is larger than a backup can be, so nothing was restored.',
      }[problem],
    )
  }
}

/** A backup whose every record and file was checked, ready to restore. */
export interface Backup {
  createdAt: string
  pieces: PackedPiece[]
  newPiece?: PieceDraft
  collections: Collection[]
  drillResults: DrillResult[]
  practice: PracticeRecord[]
  /** the settings this version of the app has, with values it takes */
  settings: Map<PreferenceKey, string>
  file(hash: string): ArrayBuffer
}

const preferenceKeys = (Object.keys(DEFAULT_PREFERENCES) as PreferenceKey[]).filter(
  (key) => !['sendReports', 'soundDelayMs', 'soundOutputs', 'soundOutputNames', 'practiceDevice'].includes(key),
)

const noRepeats = <T>(records: T[], key: (record: T) => string) => {
  if (new Set(records.map(key)).size !== records.length) throw new BadRecord()
  return records
}

/** Opens a backup and checks all of it. Rejects with BadBackup. */
export async function openBackup(data: ArrayBuffer): Promise<Backup> {
  let checking: Piece | undefined
  try {
    const zip = openZip(new Uint8Array(data))
    const text = zip.read(RECORDS, LARGEST_RECORDS)
    if (!text) throw new BadBackup('not-backup')
    let all: Record<string, unknown>
    try {
      all = JSON.parse(strFromU8(text))
    } catch {
      throw new BadRecord()
    }
    if (all?.format !== FORMAT) throw new BadBackup('not-backup')
    if (!Number.isSafeInteger(all.version) || (all.version as number) < 1)
      throw new BadRecord()
    if ((all.version as number) > FORMAT_VERSION) throw new BadBackup('newer')
    if (!isTime(all.createdAt)) throw new BadRecord()

    const settings = new Map<PreferenceKey, string>()
    const given = (all.settings ?? {}) as Record<string, unknown>
    for (const key of preferenceKeys) {
      const value = Object.hasOwn(given, key) ? given[key] : undefined
      if (typeof value !== typeof DEFAULT_PREFERENCES[key]) continue
      const raw = String(value)
      if (raw.length <= 1000 && readPreference(key, raw) !== undefined)
        settings.set(key, raw)
    }
    const backup: Backup = {
      createdAt: all.createdAt,
      pieces: noRepeats(listOf(all.pieces).map(checkPiece), (p) => p.piece.id),
      newPiece: listOf(all.newPiece).map(checkDraft)[0],
      collections: noRepeats(
        listOf(all.collections).map(checkCollection),
        (c) => c.id,
      ),
      drillResults: noRepeats(
        listOf(all.drillResults).map(checkDrillResult),
        (r) => r.id,
      ),
      practice: noRepeats(
        listOf(all.practice).map(checkPractice),
        (r) => r.pieceId,
      ),
      settings,
      file(hash) {
        const file = zip.read(`files/${hash}`, LARGEST_FILE)
        if (!file) throw new BadBackup('missing-file', checking?.title)
        // a copy: never a view into the whole backup
        return file.slice().buffer as ArrayBuffer
      },
    }

    const checked = new Set<string>()
    for (const { piece, transcription } of backup.pieces) {
      checking = piece
      const hashes = [
        piece.scoreHash,
        ...(transcription?.lines ?? []).map((l) => l.crop),
      ]
      for (const hash of hashes) {
        if (checked.has(hash)) continue
        checked.add(hash)
        if ((await sha256(backup.file(hash))) !== hash)
          throw new BadBackup('changed-file', piece.title)
      }
    }
    return backup
  } catch (error) {
    if (error instanceof BadBackup) throw error
    if (error instanceof BadRecord) throw new BadBackup(error.kind)
    if (error instanceof BadZip) {
      if (error.kind === 'damaged' && checking)
        throw new BadBackup('changed-file', checking.title)
      throw new BadBackup(error.kind === 'not-zip' ? 'not-backup' : error.kind)
    }
    throw error
  }
}

const counted = (n: number, one: string) => `${n} ${one}${n === 1 ? '' : 's'}`

/** "Backup from 23 December 2026 · 14 scores · 2 collections" */
export function backupLine(
  backup: Pick<Backup, 'createdAt' | 'pieces' | 'collections'>,
): string {
  return [
    `Backup from ${longDate(backup.createdAt)}`,
    counted(backup.pieces.length, 'score'),
    ...(backup.collections.length
      ? [counted(backup.collections.length, 'collection')]
      : []),
  ].join(' · ')
}

// ---- restoring ----

/** Just after another time, so the record it is given to wins over that one
 * in sync, and over nothing made later elsewhere. */
const after = (time: string) =>
  new Date((Date.parse(time) || 0) + 1).toISOString()

/** The backup's version of a record when it is to be kept, or undefined when
 * the device's stays: the newer one stays, as in sync. A deleted one comes
 * back, dated after its deletion so that sync brings it back everywhere. */
function newer<T extends { updatedAt: string; deleted: boolean }>(
  here: T | undefined,
  backup: T,
): T | undefined {
  if (here && backup.updatedAt <= here.updatedAt)
    return here.deleted
      ? { ...backup, updatedAt: after(here.updatedAt) }
      : undefined
  return backup
}

/** What a ScoreStore writes for a piece from a backup, given what it has
 * under the id: the piece, or undefined to keep its own. Unsaved edits on
 * the device stay while the score they were made on does; of two drafts of
 * the same score the later one stays. */
export function pieceToKeep(
  here: Omit<WholePiece, 'transcription'> | undefined,
  backup: WholePiece,
): { result: BroughtIn; whole?: WholePiece } {
  const piece = newer(here?.piece, backup.piece)
  if (!piece) return { result: 'kept' }
  const live = here?.piece.deleted ? undefined : here
  const drafts = [
    backup.draft,
    live?.piece.scoreHash === backup.piece.scoreHash &&
    JSON.stringify(live.patches) === JSON.stringify(backup.patches)
      ? live.draft
      : undefined,
  ].filter((d) => d !== undefined)
  const draft = drafts.sort((a, b) =>
    b.updatedAt.localeCompare(a.updatedAt),
  )[0]
  return {
    result: live ? 'updated' : 'added',
    whole: { ...backup, piece, draft },
  }
}

/** What a CollectionStore writes for a collection from a backup, given all
 * it has, deleted ones included. */
export function collectionToKeep(
  all: Collection[],
  backup: Collection,
): { result: BroughtIn; collection?: Collection } {
  const here = all.find((c) => c.id === backup.id)
  const collection = newer(here, backup)
  if (!collection) return { result: 'kept' }
  const name = freeName(
    all.filter((c) => !c.deleted),
    collection,
  )
  return {
    result: here && !here.deleted ? 'updated' : 'added',
    collection:
      name === collection.name
        ? collection
        : { ...collection, name, updatedAt: after(collection.updatedAt) },
  }
}

/** The practice record to save when another one of the piece arrives, from a
 * backup or another device, or undefined when the device's says it all: the
 * place in the piece is the newer record's, and the time played each day
 * (in all, and from each collection) is kept from both, the longer one where
 * both have the day. */
export function mergePractice(
  here: PracticeRecord | undefined,
  backup: PracticeRecord,
): PracticeRecord | undefined {
  if (!here) return backup
  const base = newer(here, backup) ?? here
  let more = false
  const longest = (all: Record<string, number>, days: Record<string, number> = {}) => {
    for (const [day, ms] of Object.entries(days))
      if (ms > (all[day] ?? 0)) {
        all[day] = ms
        more = true
      }
    return all
  }
  const playedMs = { ...base.playedMs }
  const playedIn = { ...base.playedIn }
  for (const other of [here, backup]) {
    longest(playedMs, other.playedMs)
    for (const [id, days] of Object.entries(other.playedIn ?? {}))
      playedIn[id] = longest({ ...playedIn[id] }, days)
  }
  if (more) return { ...base, playedMs, playedIn, updatedAt: after(base.updatedAt) }
  return base === here ? undefined : base
}

// what the app remembers by itself, not a choice the learner would miss
const REMEMBERED: PreferenceKey[] = [
  'profileNameAt',
  'seenGuides',
  'firstSteps',
  'firstStepsDone',
  'notesSheetStaff',
  'exportFormats',
  'exportImage',
]

// lists of what has been done or seen: a restore adds to them, so an older
// backup takes nothing away
const COLLECTED: PreferenceKey[] = ['firstStepsDone', 'seenGuides']
const listed = (...lists: string[]) =>
  [...new Set(lists.join(',').split(',').filter(Boolean))].join(',')

/** Whether a restore has to ask before replacing the settings and profile:
 * the learner has set some here, and the backup's are others. On a device
 * with the defaults the backup's come back by themselves. */
export function asksForSettings(
  preferences: Preferences,
  backup: Pick<Backup, 'settings'>,
): boolean {
  const own = preferenceKeys.filter((key) => !REMEMBERED.includes(key))
  return (
    own.some((key) => preferences.get(key) !== DEFAULT_PREFERENCES[key]) &&
    own.some(
      (key) =>
        backup.settings.has(key) &&
        backup.settings.get(key) !== String(preferences.get(key)),
    )
  )
}

export interface Restored {
  piecesAdded: number
  piecesUpdated: number
  collectionsAdded: number
  collectionsUpdated: number
  /** drill results and practice records brought in */
  progress: number
  settings: boolean
}

/** Restores an opened backup: adds what is missing and what is newer, one
 * whole record at a time, so stopped halfway the next restore carries on.
 * `replaceSettings` takes the backup's settings where the learner has set
 * their own (asksForSettings). */
export async function restoreBackup(
  backup: Backup,
  { scores, collections, drillResults, practice, preferences }: LearnerData,
  { replaceSettings = false } = {},
): Promise<Restored> {
  const done: Restored = {
    piecesAdded: 0,
    piecesUpdated: 0,
    collectionsAdded: 0,
    collectionsUpdated: 0,
    progress: 0,
    settings: false,
  }
  const takeSettings = replaceSettings || !asksForSettings(preferences, backup)

  for (const { transcription, ...packed } of backup.pieces) {
    const whole: WholePiece = {
      ...packed,
      ...(transcription && {
        transcription: {
          ...transcription,
          lines: transcription.lines.map(({ crop, type, ...line }) => ({
            ...line,
            crop: new Blob([backup.file(crop)], { type }),
          })),
        },
      }),
    }
    const result = await scores.bringIn(
      whole,
      backup.file(packed.piece.scoreHash),
    )
    if (result === 'added') done.piecesAdded++
    if (result === 'updated') done.piecesUpdated++
  }
  if (backup.newPiece && !(await scores.draft(NEW_PIECE)))
    await scores.saveDraft(NEW_PIECE, backup.newPiece)

  for (const collection of backup.collections) {
    const result = await collections.bringIn(collection)
    if (result === 'added') done.collectionsAdded++
    if (result === 'updated') done.collectionsUpdated++
  }

  const results = new Map((await drillResults.list()).map((r) => [r.id, r]))
  for (const result of backup.drillResults) {
    const keep = newer(results.get(result.id), result)
    if (!keep) continue
    await drillResults.add(keep)
    done.progress++
  }
  for (const record of backup.practice) {
    const keep = mergePractice(await practice.get(record.pieceId), record)
    if (!keep) continue
    await practice.save(keep)
    done.progress++
  }

  if (takeSettings)
    for (const [key, raw] of backup.settings) {
      const here = preferences.get(key)
      const value = COLLECTED.includes(key)
        ? listed(String(here), raw)
        : readPreference(key, raw)!
      if (here === value) continue
      preferences.set(key, value)
      done.settings = true
    }
  return done
}

/** "12 pieces added, 2 updated"; without pieces, what else came back. */
export function restoredLine(r: Restored): string {
  const changes = (added: number, updated: number, one: string) =>
    added
      ? `${counted(added, one)} added${updated ? `, ${updated} updated` : ''}`
      : updated
        ? `${counted(updated, one)} updated`
        : ''
  return (
    changes(r.piecesAdded, r.piecesUpdated, 'score') ||
    changes(r.collectionsAdded, r.collectionsUpdated, 'collection') ||
    (r.progress && 'Practice and drill results added') ||
    (r.settings && 'Your settings are back') ||
    'Everything in this backup is already here.'
  )
}

/** What a finished backup says: "Saved Musical Sight backup 2026-12-23.zip ·
 * 14 pieces", and what it had to leave out. `name` is the learner's own for
 * the file. */
export function madeLines(
  { file, pieces, leftOut }: MadeBackup,
  name = file.name,
) {
  const names = [...new Set(leftOut)]
  return {
    saved: `Saved ${name} · ${counted(pieces, 'score')}`,
    leftOut: names.length
      ? `Not in the backup, as it’s damaged on this device: ${names.join(', ')}`
      : undefined,
  }
}

/** Why no backup was made. */
export const NOT_MADE =
  'The backup couldn’t be saved. Check that this device has room for it, then try again.'
/** The backup stopped being restored partway. */
export const RESTORE_STOPPED =
  'The restore stopped before the end. Everything added so far is safe. Check that this device has room, then try again.'
/** The file could not be read at all. */
export const NOT_READ = 'The file couldn’t be read. Try choosing it again.'
/** What restoring does, before it is done. */
export const RESTORE_LINE =
  'Adds what this device doesn’t have, and the newer version where both have something. Nothing is removed.'
