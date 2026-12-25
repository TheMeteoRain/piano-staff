import initSqlJs from 'sql.js'
import type { SqlDatabase } from '../src/score-store'

const SQL = await initSqlJs()

/** sql.js runs the same SQLite as the device, in memory. */
export function sqlJsDatabase(): SqlDatabase {
  const db = new SQL.Database()
  return {
    async execute(sql, params) {
      db.run(sql, params as never)
    },
    async select(sql, params) {
      const statement = db.prepare(sql, params as never)
      const rows: Record<string, unknown>[] = []
      while (statement.step()) rows.push(statement.getAsObject())
      statement.free()
      return rows
    },
    async transaction(action) {
      db.run('BEGIN')
      try {
        await action()
        db.run('COMMIT')
      } catch (error) {
        db.run('ROLLBACK')
        throw error
      }
    },
  }
}
