import {
  mergePractice,
  type Collection,
  type DrillResult,
  type Piece,
  type Preferences,
  type PracticeRecord,
  type SyncedPiece,
  type SyncKind,
  type SyncRecord,
  type SyncStore,
} from '@piano-staff/core'
import { openAppDb, watchRecords } from './database'

const STORES = {
  piece: 'pieces',
  collection: 'collections',
  drill: 'drillResults',
  practice: 'practice',
} as const satisfies Record<Exclude<SyncKind, 'profile'>, string>

const PROFILE = { kind: 'profile', id: 'profile' } as const
interface Profile {
  name: string
  updatedAt: string
}

const keyOf = (r: Pick<SyncRecord, 'kind' | 'id'>) => `${r.kind}/${r.id}`

/** SyncStore over the app's IndexedDB database, beside the stores the
 * features use, and the profile's name in `preferences`. */
// shortcut: finding what changed reads every record; keep a list of changed
// ones when libraries reach thousands of records.
export function indexedDbSyncStore(
  preferences: Preferences,
  name = 'musical-sight',
): SyncStore {
  const open = () => openAppDb(name)

  async function applyProfile(record: SyncRecord) {
    const db = await open()
    const key = keyOf(PROFILE)
    const synced = await db.get('synced', key)
    const incoming = record.body as Profile
    const at = preferences.get('profileNameAt')
    if (at !== incoming.updatedAt) {
      if (at !== synced && at > record.updatedAt) return false
      preferences.set('profileName', incoming.name)
      preferences.set('profileNameAt', incoming.updatedAt)
    }
    await db.put('synced', incoming.updatedAt, key)
    return at !== incoming.updatedAt
  }

  return {
    state: async () => (await open()).get('syncState', 'state'),
    async saveState(state) {
      const tx = (await open()).transaction(
        ['syncState', 'synced'],
        'readwrite',
      )
      const before = await tx.objectStore('syncState').get('state')
      if (before?.user !== state.user) await tx.objectStore('synced').clear()
      await tx.objectStore('syncState').put(state, 'state')
      await tx.done
    },
    watch(listener) {
      const stops = [
        watchRecords(name, listener),
        preferences.watch('profileNameAt', listener),
      ]
      return () => stops.forEach((stop) => stop())
    },
    async changed() {
      const tx = (await open()).transaction([
        'pieces',
        'patches',
        'collections',
        'drillResults',
        'practice',
        'synced',
      ])
      const synced = tx.objectStore('synced')
      const [keys, versions] = await Promise.all([
        synced.getAllKeys(),
        synced.getAll(),
      ])
      const last = new Map(keys.map((key, i) => [key, versions[i]]))
      const changed: SyncRecord[] = []
      const add = (kind: SyncKind, id: string, body: { updatedAt: string }) => {
        const { updatedAt } = body
        if (last.get(keyOf({ kind, id })) !== updatedAt)
          changed.push({ kind, id, updatedAt, body })
      }
      for (const p of await tx.objectStore('pieces').getAll())
        add('piece', p.id, p)
      for (const c of await tx.objectStore('collections').getAll())
        add('collection', c.id, c)
      for (const r of await tx.objectStore('drillResults').getAll())
        add('drill', r.id, r)
      // one per piece, so two devices' records of a piece are the same one
      for (const r of await tx.objectStore('practice').getAll())
        add('practice', r.pieceId, r)
      const updatedAt = preferences.get('profileNameAt')
      if (updatedAt) {
        const profile: Profile = {
          name: preferences.get('profileName'),
          updatedAt,
        }
        add(PROFILE.kind, PROFILE.id, profile)
      }
      for (const record of changed)
        if (record.kind === 'piece')
          record.body = {
            piece: record.body,
            patches: (await tx.objectStore('patches').get(record.id)) ?? [],
          }
      return changed
    },
    async markSynced(record) {
      await (await open()).put('synced', record.updatedAt, keyOf(record))
    },
    async apply(record, file) {
      const { kind, id, body } = record
      if (kind === 'profile') return applyProfile(record)
      // a kind from a newer version of the app
      if (!(kind in STORES)) return false
      const tx = (await open()).transaction(
        [STORES[kind], 'files', 'patches', 'drafts', 'synced'],
        'readwrite',
      )
      const synced = tx.objectStore('synced')
      const key = keyOf(record)
      const local = await tx.objectStore(STORES[kind]).get(id)
      const incoming =
        kind === 'piece'
          ? (body as SyncedPiece).piece
          : (body as Collection | DrillResult | PracticeRecord)
      if (local?.updatedAt === incoming.updatedAt) {
        await synced.put(incoming.updatedAt, key)
        await tx.done
        return false
      }
      if (kind === 'practice' && local) {
        // both devices' time counts; one that has more than the account's is
        // sent at the next sync
        const both = mergePractice(local as PracticeRecord, incoming as PracticeRecord)
        if (both) await tx.objectStore('practice').put(both)
        await synced.put(incoming.updatedAt, key)
        await tx.done
        return !!both
      }
      if (
        local &&
        local.updatedAt !== (await synced.get(key)) &&
        local.updatedAt > record.updatedAt
      ) {
        await tx.done
        return false
      }
      if (kind === 'piece') {
        const { patches, piece } = body as SyncedPiece
        if (file) await tx.objectStore('files').put(file, piece.scoreHash)
        const before = (await tx.objectStore('patches').get(id)) ?? []
        if (
          (local as Piece | undefined)?.scoreHash !== piece.scoreHash ||
          JSON.stringify(before) !== JSON.stringify(patches)
        ) {
          await tx.objectStore('patches').put(patches, id)
          // unsaved edits were made on the score this one replaces
          await tx.objectStore('drafts').delete(id)
        }
      }
      await tx.objectStore(STORES[kind]).put(incoming)
      await synced.put(incoming.updatedAt, key)
      await tx.done
      return true
    },
    file: async (hash) => (await open()).get('files', hash),
  }
}
