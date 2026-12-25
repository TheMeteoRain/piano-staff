import type { DeviceData } from '@piano-staff/core'
import { memoryCollectionStore } from './collection-store'
import { memoryDrillResults } from './drill-results'
import { memoryPracticeRecords } from './practice-records'
import { memoryReadingStore } from './reading-store'
import { memoryScoreStore } from './score-store'

const emptyStores = () => ({
  scores: memoryScoreStore(),
  collections: memoryCollectionStore(),
  drillResults: memoryDrillResults(),
  practice: memoryPracticeRecords(),
  readings: memoryReadingStore(),
})

/** A device in memory: its stores as the app opens them, and DeviceData
 * over them. */
export function memoryDevice() {
  let stores = emptyStores()
  let restarts = 0
  const data: DeviceData = {
    async clear() {
      stores = emptyStores()
    },
    restart: () => void restarts++,
  }
  return { data, open: () => stores, restarts: () => restarts }
}
