import type { SyncRecord, SyncServer } from '@piano-staff/core'

/** One account's SyncServer in memory, shared by the devices of a test:
 * the newest version of a record wins, as in the backend. */
export function memorySyncServer(): SyncServer {
  const records = new Map<string, { record: SyncRecord; seq: number }>()
  const files = new Map<string, ArrayBuffer>()
  let last = 0
  return {
    async changes(since) {
      const newer = [...records.values()]
        .filter((r) => r.seq > since)
        .sort((a, b) => a.seq - b.seq)
      return {
        records: structuredClone(newer.map((r) => r.record)),
        seq: newer.at(-1)?.seq ?? since,
        more: false,
      }
    },
    async push(sent) {
      const refused: SyncRecord[] = []
      for (const record of structuredClone(sent)) {
        const key = `${record.kind}/${record.id}`
        const stored = records.get(key)?.record
        if (!stored || record.updatedAt > stored.updatedAt)
          records.set(key, { record, seq: ++last })
        else if (JSON.stringify(stored.body) !== JSON.stringify(record.body))
          refused.push(structuredClone(stored))
      }
      return refused
    },
    hasFile: async (hash) => files.has(hash),
    async file(hash) {
      const file = files.get(hash)
      if (!file) throw new Error(`No file ${hash}`)
      return file.slice(0)
    },
    putFile: async (hash, file) => void files.set(hash, file.slice(0)),
  }
}
