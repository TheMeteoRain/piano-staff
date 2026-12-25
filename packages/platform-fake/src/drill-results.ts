import type { DrillResult, DrillResults } from '@piano-staff/core'

/** DrillResults in memory. */
export function memoryDrillResults(): DrillResults {
  const results = new Map<string, DrillResult>()
  return {
    async add(result) {
      results.set(result.id, structuredClone(result))
    },
    async list() {
      return [...results.values()]
        .filter((r) => !r.deleted)
        .sort((a, b) => a.finishedAt.localeCompare(b.finishedAt))
        .map((r) => structuredClone(r))
    },
  }
}
