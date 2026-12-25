/** What syncs: a piece with its saved edits, a collection, a drill round,
 * where the learner left a piece, and the profile (one record, its name). */
export type SyncKind = 'piece' | 'collection' | 'drill' | 'practice' | 'profile'

/** One record as it travels between devices. */
export interface SyncRecord {
  kind: SyncKind
  id: string
  /** when it last changed (ISO): the newest version wins */
  updatedAt: string
  /** the record as the app stores it; a piece as SyncedPiece */
  body: unknown
}

/** How far this device has synced, and with whose account. */
export interface SyncState {
  user: string
  /** the backend's number of the last change received */
  seq: number
}

/** This device's records as sync sees them: deleted ones included, and
 * with each one's version when it was last the same as the backend's. */
export interface SyncStore {
  state(): Promise<SyncState | undefined>
  /** Moves on to `seq`. Another user than before starts afresh: every
   * record counts as changed. */
  saveState(state: SyncState): Promise<void>
  /** The records changed since they were last synced. */
  changed(): Promise<SyncRecord[]>
  /** Remembers that the backend has this version of the record. */
  markSynced(record: SyncRecord): Promise<void>
  /** Takes the backend's version, unless the record has changed here since
   * and that change is newer. True when the device's record changed. A
   * piece comes with its score `file`, kept in the same step. */
  apply(record: SyncRecord, file?: ArrayBuffer): Promise<boolean>
  file(hash: string): Promise<ArrayBuffer | undefined>
}

/** The backend's side of sync, for whoever is signed in. Every call
 * rejects with AccountError `unavailable` when it can't be done now. */
export interface SyncServer {
  /** The records changed after `since`, oldest change first. */
  changes(
    since: number,
  ): Promise<{ records: SyncRecord[]; seq: number; more: boolean }>
  /** Sends records; resolves with the backend's version of those that were
   * not the newest. */
  push(records: SyncRecord[]): Promise<SyncRecord[]>
  hasFile(hash: string): Promise<boolean>
  file(hash: string): Promise<ArrayBuffer>
  putFile(hash: string, file: ArrayBuffer): Promise<void>
}
