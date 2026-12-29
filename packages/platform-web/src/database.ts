import {
  deleteDB,
  openDB,
  unwrap,
  type DBSchema,
  type IDBPDatabase,
} from 'idb'
import {
  type Collection,
  type DraftPage,
  type DrillResult,
  type KeptPhoto,
  type KeptReading,
  type Patch,
  type Piece,
  type PieceDraft,
  type PracticeRecord,
  type SyncState,
  type Transcription,
} from '@piano-staff/core'

export interface AppDb extends DBSchema {
  pieces: { key: string; value: Piece }
  files: { key: string; value: ArrayBuffer }
  /** each piece's saved patches, by piece id */
  patches: { key: string; value: Patch[] }
  /** each piece's draft of unsaved edits, by piece id */
  drafts: { key: string; value: PieceDraft }
  /** what Maestro read for each piece it transcribed, by piece id */
  transcriptions: { key: string; value: Transcription }
  /** the learner's collections of pieces */
  collections: { key: string; value: Collection }
  drillResults: { key: string; value: DrillResult }
  practice: { key: string; value: PracticeRecord }
  /** the one reading of photos kept on the device: what it is under
   * 'reading', its photos apart under 'photos'; and the import not transcribed
   * yet: its pages under 'draft', whether its window was open under
   * 'draft-open', the piece it is imported again for under 'draft-again' */
  readings:
    | { key: 'reading'; value: KeptReadingRecord }
    | { key: 'photos'; value: KeptPhoto[] }
    | { key: 'draft'; value: DraftPage[] }
    | { key: 'draft-open'; value: boolean }
    | { key: 'draft-again'; value: string }
  /** each synced record's updatedAt when it was last the same as the
   * backend's, by kind/id */
  synced: { key: string; value: string }
  syncState: { key: 'state'; value: SyncState }
}

/** A kept reading as stored, without its photos; `version` is its schema. */
export type KeptReadingRecord = Omit<KeptReading, 'photos'> & { version: 1 }

/** the stores whose records sync (patches change with their piece) */
const RECORDS = ['pieces', 'collections', 'drillResults', 'practice']
const watchers = new Map<string, Set<() => void>>()

/** Calls `listener` after this window writes a record that syncs, but not
 * when sync itself does, which notes it in `synced` in the same step. */
export function watchRecords(name: string, listener: () => void) {
  const all = watchers.get(name) ?? new Set()
  watchers.set(name, all.add(listener))
  return () => void all.delete(listener)
}

const opened = new Map<string, Promise<IDBPDatabase<AppDb>>>()

/** The app's IndexedDB database, opened once per name, and again after it
 * failed to open or the browser dropped the connection.
 * Asks the browser to keep the data even when storage runs
 * low, since it exists only on the device. A tab that holds an older
 * version closes it when a newer tab needs to upgrade, and reloads into the
 * new version; so does every tab when one deletes the database. */
export function openAppDb(name: string): Promise<IDBPDatabase<AppDb>> {
  const known = opened.get(name)
  if (known) return known
  const forget = () => {
    if (opened.get(name) === db) opened.delete(name)
  }
  const db = openDB<AppDb>(name, 1, {
    upgrade(db) {
      db.createObjectStore('pieces', { keyPath: 'id' })
      db.createObjectStore('files')
      db.createObjectStore('patches')
      db.createObjectStore('drafts')
      db.createObjectStore('transcriptions')
      db.createObjectStore('collections', { keyPath: 'id' })
      db.createObjectStore('drillResults', { keyPath: 'id' })
      db.createObjectStore('practice', { keyPath: 'pieceId' })
      db.createObjectStore('readings')
      db.createObjectStore('synced')
      db.createObjectStore('syncState')
    },
    blocking() {
      void leave(name)
      globalThis.location?.reload()
    },
    terminated: forget,
  }).then((opened) => {
    void navigator.storage?.persist?.()
    followTransactions(unwrap(opened), name)
    return opened
  })
  db.catch(forget)
  opened.set(name, db)
  return db
}

/** Tells `watchers` of records written, and ends what the page still reads
 * and writes when it goes away, as browsers should. WebKitGTK (the
 * desktop app on Linux) leaves it running with nobody to finish it, and the
 * next page then waits on the database for good. */
function followTransactions(db: IDBDatabase, name: string) {
  const running = new Set<IDBTransaction>()
  const start = db.transaction.bind(db)
  db.transaction = (...args: Parameters<typeof start>) => {
    const tx = start(...args)
    running.add(tx)
    const ended = () => running.delete(tx)
    tx.addEventListener('complete', () => {
      ended()
      const stores = tx.objectStoreNames
      if (
        tx.mode === 'readwrite' &&
        !stores.contains('synced') &&
        RECORDS.some((s) => stores.contains(s))
      )
        watchers.get(name)?.forEach((listener) => listener())
    })
    tx.addEventListener('abort', ended)
    return tx
  }
  globalThis.addEventListener?.('pagehide', () => {
    for (const tx of running) {
      try {
        tx.abort()
      } catch {
        // it ended just now
      }
    }
  })
}

/** Closes the database for the rest of this page: what the page still does
 * before it reloads waits for good, and writes nothing old into the
 * database the next page opens. */
async function leave(name: string) {
  const db = opened.get(name)
  opened.set(name, new Promise<never>(() => {}))
  // one that failed to open has nothing to close
  ;(await db?.catch(() => undefined))?.close()
}

/** Deletes the database, once this page has left it and every other tab has
 * left it to reload (`blocking`). */
export async function deleteAppDb(name: string) {
  await leave(name)
  try {
    await deleteDB(name)
  } catch (error) {
    opened.delete(name)
    throw error
  }
}
