import type { DeviceData } from '@piano-staff/core'
import type { FileVault, SqlDatabase } from './score-store'

/** What stands between the stores and the device's database and files, so
 * they can be cut off before everything is deleted: a reading, a thumbnail
 * or a save still running would write old data back. */
export function storageGate() {
  let shut = false
  const running = new Set<Promise<unknown>>()
  let transactions = 0
  return {
    /** The same database or vault; its calls wait for good while shut,
     * except those that let a transaction already running end. */
    guard<T extends object>(target: T): T {
      return new Proxy(target, {
        get(_, key) {
          const method = target[key as keyof T] as (
            ...args: unknown[]
          ) => Promise<unknown>
          return (...args: unknown[]) => {
            if (shut && !transactions) return new Promise<never>(() => {})
            const transaction = key === 'transaction'
            if (transaction) transactions++
            const call = method.apply(target, args)
            running.add(call)
            const over = () => {
              running.delete(call)
              if (transaction) transactions--
            }
            call.then(over, over)
            return call
          }
        },
      })
    },
    /** Shuts, once the calls already made are done. */
    async shut() {
      shut = true
      while (running.size) await Promise.allSettled(running)
    },
    open() {
      shut = false
    },
  }
}

/** DeviceData over the app's SQLite database and its folders of files,
 * given as they are behind the gate. */
export function sqlDeviceData(
  gate: ReturnType<typeof storageGate>,
  db: SqlDatabase,
  folders: Pick<FileVault, 'clear'>[],
  restart: () => void,
): DeviceData {
  return {
    async clear() {
      await gate.shut()
      try {
        const tables = await db.select(
          "SELECT name FROM sqlite_master WHERE type = 'table' AND name NOT LIKE 'sqlite_%' AND name != 'android_metadata'",
        )
        for (const { name } of tables)
          await db.execute(`DELETE FROM "${name as string}"`)
        for (const folder of folders) await folder.clear()
      } catch (error) {
        gate.open()
        throw error
      }
    },
    restart,
  }
}
