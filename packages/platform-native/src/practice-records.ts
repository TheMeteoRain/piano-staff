import type { PracticeRecord, PracticeRecords } from '@piano-staff/core'
import type { SqlDatabase } from './score-store'
import { tables } from './schema'

/** PracticeRecords in SQL, one JSON row per piece so a record has the same
 * shape as on web. */
export function sqlPracticeRecords(db: SqlDatabase): PracticeRecords {
  const open = tables(db, 'practice')
  const parse = (row: Record<string, unknown>) =>
    JSON.parse(row.record as string) as PracticeRecord
  return {
    async get(pieceId) {
      await open()
      const [row] = await db.select(
        'SELECT record FROM practice WHERE piece_id = ?',
        [pieceId],
      )
      const record = row && parse(row)
      return record && !record.deleted ? record : undefined
    },
    async save(record) {
      await open()
      await db.execute(
        'INSERT OR REPLACE INTO practice (piece_id, practised_at, record) VALUES (?, ?, ?)',
        [record.pieceId, record.practisedAt, JSON.stringify(record)],
      )
    },
    async list() {
      await open()
      const rows = await db.select(
        'SELECT record FROM practice ORDER BY practised_at DESC',
      )
      return rows.map(parse).filter((r) => !r.deleted)
    },
  }
}
