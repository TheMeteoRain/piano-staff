import { memoryPreferences, syncStoreContract } from '@piano-staff/platform-fake'
import { sqlCollectionStore } from '../src/collection-store'
import { sqlPracticeRecords } from '../src/practice-records'
import { sqlScoreStore, turns } from '../src/score-store'
import { sqlSyncStore, watchedDatabase } from '../src/sync-store'
import { memoryVault } from './memory-vault'
import { sqlJsDatabase } from './sql-js'

syncStoreContract('sqlSyncStore', () => {
  const device = sqlJsDatabase()
  const { db, watch } = watchedDatabase(device)
  const vault = memoryVault()
  const preferences = memoryPreferences()
  const inTurn = turns()
  return {
    store: sqlSyncStore(device, vault, preferences, inTurn, watch),
    preferences,
    scores: sqlScoreStore(db, vault, inTurn),
    collections: sqlCollectionStore(db),
    practice: sqlPracticeRecords(db),
  }
})
