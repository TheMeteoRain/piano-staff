import type { PracticeRecords } from '@piano-staff/core'
import { openAppDb } from './database'

/** PracticeRecords in the app's IndexedDB database, one per piece. */
export function indexedDbPracticeRecords(
  name = 'musical-sight',
): PracticeRecords {
  return {
    async get(pieceId) {
      const record = await (await openAppDb(name)).get('practice', pieceId)
      return record && !record.deleted ? record : undefined
    },
    async save(record) {
      await (await openAppDb(name)).put('practice', record)
    },
    async list() {
      return (await (await openAppDb(name)).getAll('practice'))
        .filter((r) => !r.deleted)
        .sort((a, b) => b.practisedAt.localeCompare(a.practisedAt))
    },
  }
}
