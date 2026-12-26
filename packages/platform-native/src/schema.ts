import type { SqlDatabase } from './score-store'

const TABLES = {
  pieces: 'id TEXT PRIMARY KEY, record TEXT NOT NULL',
  patches:
    'piece TEXT NOT NULL, n INTEGER NOT NULL, patch TEXT NOT NULL, PRIMARY KEY (piece, n)',
  drafts: 'piece TEXT PRIMARY KEY, draft TEXT NOT NULL',
  transcriptions: 'piece TEXT PRIMARY KEY, record TEXT NOT NULL',
  collections:
    'id TEXT PRIMARY KEY, created_at TEXT NOT NULL, record TEXT NOT NULL',
  drill_results:
    'id TEXT PRIMARY KEY, finished_at TEXT NOT NULL, record TEXT NOT NULL',
  practice:
    'piece_id TEXT PRIMARY KEY, practised_at TEXT NOT NULL, record TEXT NOT NULL',
  // each record's version when it was last the same as the backend's
  synced: 'record TEXT PRIMARY KEY, version TEXT NOT NULL',
  sync_state: 'id TEXT PRIMARY KEY, record TEXT NOT NULL',
}

/** Makes the tables that aren't there yet, the first time it is called. */
export function tables(db: SqlDatabase, ...names: (keyof typeof TABLES)[]) {
  let ready: Promise<unknown> | undefined
  return () =>
    (ready ??= (async () => {
      for (const name of names)
        await db.execute(`CREATE TABLE IF NOT EXISTS ${name} (${TABLES[name]})`)
    })())
}
