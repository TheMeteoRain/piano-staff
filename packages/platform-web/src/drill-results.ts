import type { DrillResults } from '@piano-staff/core'
import { openAppDb } from './database'

/** DrillResults in the app's IndexedDB database. */
export function indexedDbDrillResults(name = 'musical-sight'): DrillResults {
  return {
    async add(result) {
      await (await openAppDb(name)).put('drillResults', result)
    },
    async list() {
      return (await (await openAppDb(name)).getAll('drillResults'))
        .filter((r) => !r.deleted)
        .sort((a, b) => a.finishedAt.localeCompare(b.finishedAt))
    },
  }
}
