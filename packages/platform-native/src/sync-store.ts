import {
  mergePractice,
  type Collection,
  type DrillResult,
  type Piece,
  type PracticeRecord,
  type Preferences,
  type SyncedPiece,
  type SyncKind,
  type SyncRecord,
  type SyncState,
  type SyncStore,
} from '@piano-staff/core'
import { tables } from './schema'
import type { FileVault, SqlDatabase, turns } from './score-store'

const PROFILE = { kind: 'profile', id: 'profile' } as const
interface Profile {
  name: string
  updatedAt: string
}
type Stored = Piece | Collection | DrillResult | PracticeRecord

/** Each kind's table, its id column, and the column its rows sort by. */
const STORES = {
  piece: { table: 'pieces', id: 'id' },
  collection: { table: 'collections', id: 'id', sort: 'created_at' },
  drill: { table: 'drill_results', id: 'id', sort: 'finished_at' },
  // one per piece, so two devices' records of a piece are the same one
  practice: { table: 'practice', id: 'piece_id', sort: 'practised_at' },
} as const satisfies Record<
  Exclude<SyncKind, 'profile'>,
  { table: string; id: string; sort?: string }
>
const sortedBy = {
  piece: () => '',
  collection: (r: Stored) => (r as Collection).createdAt,
  drill: (r: Stored) => (r as DrillResult).finishedAt,
  practice: (r: Stored) => (r as PracticeRecord).practisedAt,
}
const RECORDS = /^INSERT .*INTO (pieces|collections|drill_results|practice) /

/** The database as the features' stores use it, and a way to hear of the
 * records they write. */
export function watchedDatabase(db: SqlDatabase) {
  const listeners = new Set<() => void>()
  return {
    db: {
      select: (sql, params) => db.select(sql, params),
      transaction: (action) => db.transaction(action),
      async execute(sql, params) {
        const done = await db.execute(sql, params)
        if (RECORDS.test(sql)) for (const listener of listeners) listener()
        return done
      },
    } satisfies SqlDatabase as SqlDatabase,
    watch(listener: () => void) {
      listeners.add(listener)
      return () => void listeners.delete(listener)
    },
  }
}

const keyOf = (r: Pick<SyncRecord, 'kind' | 'id'>) => `${r.kind}/${r.id}`

/** SyncStore over the app's SQLite database and score files, beside the
 * stores the features use, and the profile's name in `preferences`. `db` is
 * the database itself: what sync brings is no change of the learner's.
 * `inTurn` is the score store's. */
// shortcut: finding what changed reads every record; keep a list of changed
// ones when libraries reach thousands of records.
export function sqlSyncStore(
  db: SqlDatabase,
  vault: FileVault,
  preferences: Preferences,
  inTurn: ReturnType<typeof turns>,
  watchDatabase: (listener: () => void) => () => void,
): SyncStore {
  const open = tables(
    db,
    'pieces',
    'patches',
    'drafts',
    'collections',
    'drill_results',
    'practice',
    'synced',
    'sync_state',
  )
  const readState = async (): Promise<SyncState | undefined> => {
    const [row] = await db.select('SELECT record FROM sync_state')
    return row && (JSON.parse(row.record as string) as SyncState)
  }
  const syncedAt = async (key: string) => {
    const [row] = await db.select(
      'SELECT version FROM synced WHERE record = ?',
      [key],
    )
    return row?.version as string | undefined
  }
  const setSynced = (key: string, version: string) =>
    db.execute('INSERT OR REPLACE INTO synced (record, version) VALUES (?, ?)', [
      key,
      version,
    ])
  const patchesOf = async (id: string, edits: number) => {
    const rows = await db.select(
      'SELECT patch FROM patches WHERE piece = ? ORDER BY n',
      [id],
    )
    // a patch written by an update whose record was not saved is not one
    return rows
      .slice(0, edits)
      .map((row) => JSON.parse(row.patch as string) as SyncedPiece['patches'][0])
  }

  async function applyProfile(record: SyncRecord) {
    const key = keyOf(PROFILE)
    const incoming = record.body as Profile
    const at = preferences.get('profileNameAt')
    if (at !== incoming.updatedAt) {
      if (at !== (await syncedAt(key)) && at > record.updatedAt) return false
      preferences.set('profileName', incoming.name)
      preferences.set('profileNameAt', incoming.updatedAt)
    }
    await setSynced(key, incoming.updatedAt)
    return at !== incoming.updatedAt
  }

  return {
    async state() {
      await open()
      return readState()
    },
    async saveState(state) {
      await open()
      await inTurn(async () => {
        const before = await readState()
        await db.transaction(async () => {
          if (before?.user !== state.user) await db.execute('DELETE FROM synced')
          await db.execute(
            "INSERT OR REPLACE INTO sync_state (id, record) VALUES ('state', ?)",
            [JSON.stringify(state)],
          )
        })
      })
    },
    watch(listener) {
      const stops = [
        watchDatabase(listener),
        preferences.watch('profileNameAt', listener),
      ]
      return () => stops.forEach((stop) => stop())
    },
    async changed() {
      await open()
      // no piece changes between reading it and its edits
      return inTurn(async () => {
        const last = new Map(
          (await db.select('SELECT record, version FROM synced')).map((row) => [
            row.record as string,
            row.version as string,
          ]),
        )
        const changed: SyncRecord[] = []
        const add = (
          kind: SyncKind,
          id: string,
          body: { updatedAt: string },
        ) => {
          const { updatedAt } = body
          if (last.get(keyOf({ kind, id })) !== updatedAt)
            changed.push({ kind, id, updatedAt, body })
        }
        for (const kind of ['piece', 'collection', 'drill', 'practice'] as const) {
          const { table, id } = STORES[kind]
          const rows = await db.select(
            `SELECT ${id} AS id, record FROM ${table} ORDER BY rowid`,
          )
          for (const row of rows)
            add(
              kind,
              row.id as string,
              JSON.parse(row.record as string) as Stored,
            )
        }
        const updatedAt = preferences.get('profileNameAt')
        if (updatedAt) {
          const profile: Profile = {
            name: preferences.get('profileName'),
            updatedAt,
          }
          add(PROFILE.kind, PROFILE.id, profile)
        }
        for (const record of changed)
          if (record.kind === 'piece') {
            const piece = record.body as Piece
            record.body = {
              piece,
              patches: await patchesOf(piece.id, piece.edits),
            } satisfies SyncedPiece
          }
        return changed
      })
    },
    async markSynced(record) {
      await open()
      await inTurn(() => setSynced(keyOf(record), record.updatedAt))
    },
    async apply(record, file) {
      await open()
      const { kind, id, body } = record
      if (kind === 'profile') return inTurn(() => applyProfile(record))
      // a kind from a newer version of the app
      if (!(kind in STORES)) return false
      return inTurn(async () => {
        let incoming: Stored =
          kind === 'piece' ? (body as SyncedPiece).piece : (body as Stored)
        const at = STORES[kind]
        const key = keyOf(record)
        const [row] = await db.select(
          `SELECT record FROM ${at.table} WHERE ${at.id} = ?`,
          [id],
        )
        const local = row && (JSON.parse(row.record as string) as Stored)
        if (local?.updatedAt === incoming.updatedAt) {
          await setSynced(key, incoming.updatedAt)
          return false
        }
        const { updatedAt } = incoming
        if (kind === 'practice' && local) {
          // both devices' time counts; one that has more than the account's
          // is sent at the next sync
          const both = mergePractice(local as PracticeRecord, incoming as PracticeRecord)
          if (!both) {
            await setSynced(key, updatedAt)
            return false
          }
          incoming = both
        } else if (
          local &&
          local.updatedAt !== (await syncedAt(key)) &&
          local.updatedAt > record.updatedAt
        )
          return false
        // the file goes first, so a record never points to a missing one
        if (kind === 'piece' && file) {
          const { scoreHash } = incoming as Piece
          if (!(await vault.exists(scoreHash))) await vault.write(scoreHash, file)
        }
        await db.transaction(async () => {
          if (kind === 'piece') {
            const { patches, piece } = body as SyncedPiece
            const before = local as Piece | undefined
            const had = before ? await patchesOf(id, before.edits) : []
            if (
              before?.scoreHash !== piece.scoreHash ||
              JSON.stringify(had) !== JSON.stringify(patches)
            ) {
              await db.execute('DELETE FROM patches WHERE piece = ?', [id])
              for (const [n, patch] of patches.entries())
                await db.execute(
                  'INSERT INTO patches (piece, n, patch) VALUES (?, ?, ?)',
                  [id, String(n), JSON.stringify(patch)],
                )
              // unsaved edits were made on the score this one replaces
              await db.execute('DELETE FROM drafts WHERE piece = ?', [id])
            }
          }
          if ('sort' in at)
            await db.execute(
              `INSERT OR REPLACE INTO ${at.table} (${at.id}, record, ${at.sort}) VALUES (?, ?, ?)`,
              [id, JSON.stringify(incoming), sortedBy[kind](incoming)],
            )
          else
            await db.execute(
              `INSERT OR REPLACE INTO ${at.table} (${at.id}, record) VALUES (?, ?)`,
              [id, JSON.stringify(incoming)],
            )
          await setSynced(key, updatedAt)
        })
        // the score this one replaces, unless another piece has it too
        const old = kind === 'piece' && (local as Piece | undefined)?.scoreHash
        if (old && old !== (incoming as Piece).scoreHash) {
          const rows = await db.select('SELECT record FROM pieces')
          if (
            !rows.some(
              (r) => (JSON.parse(r.record as string) as Piece).scoreHash === old,
            )
          )
            await vault.remove(old)
        }
        return true
      })
    },
    file: (hash) => vault.read(hash),
  }
}
