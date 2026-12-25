import type { FileVault } from '../src/score-store'

/** A vault in memory, for the stores' tests. */
export function memoryVault(): FileVault {
  const files = new Map<string, ArrayBuffer>()
  return {
    async write(hash, data) {
      files.set(hash, data.slice(0))
    },
    async read(hash) {
      return files.get(hash)
    },
    async exists(hash) {
      return files.has(hash)
    },
    async remove(hash) {
      files.delete(hash)
    },
    async clear() {
      files.clear()
    },
  }
}
