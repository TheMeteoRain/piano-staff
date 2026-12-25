import type { DrillResult, DrillResults } from '@piano-staff/core'
import type { SqlDatabase } from './score-store'

/** DrillResults in SQL, each result as a JSON row so it has the same shape
 * as on web. */
export function sqlDrillResults(db: SqlDatabase): DrillResults {
  let ready: Promise<unknown> | undefined
  const open = () =>
    (ready ??= db.execute(
      'CREATE TABLE IF NOT EXISTS drill_results (id TEXT PRIMARY KEY, finished_at TEXT NOT NULL, record TEXT NOT NULL)',
    ))
  return {
    async add(result) {
      await open()
      await db.execute(
        'INSERT OR REPLACE INTO drill_results (id, finished_at, record) VALUES (?, ?, ?)',
        [result.id, result.finishedAt, JSON.stringify(result)],
      )
    },
    async list() {
      await open()
      const rows = await db.select(
        'SELECT record FROM drill_results ORDER BY finished_at',
      )
      return rows
        .map((row) => JSON.parse(row.record as string) as DrillResult)
        .filter((r) => !r.deleted)
    },
  }
}
