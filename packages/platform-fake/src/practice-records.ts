import type { PracticeRecord, PracticeRecords } from '@piano-staff/core'

/** PracticeRecords in memory. */
export function memoryPracticeRecords(): PracticeRecords {
  const records = new Map<string, PracticeRecord>()
  return {
    async get(pieceId) {
      const record = records.get(pieceId)
      return record && !record.deleted ? structuredClone(record) : undefined
    },
    async save(record) {
      records.set(record.pieceId, structuredClone(record))
    },
    async list() {
      return [...records.values()]
        .filter((r) => !r.deleted)
        .sort((a, b) => b.practisedAt.localeCompare(a.practisedAt))
        .map((r) => structuredClone(r))
    },
  }
}
