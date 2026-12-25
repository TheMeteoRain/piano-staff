import {
  backupContract,
  memoryCollectionStore,
  memoryDrillResults,
  memoryPracticeRecords,
  memoryPreferences,
  memoryScoreStore,
} from '../src'

backupContract('the fake stores', () => ({
  scores: memoryScoreStore(),
  collections: memoryCollectionStore(),
  drillResults: memoryDrillResults(),
  practice: memoryPracticeRecords(),
  preferences: memoryPreferences(),
}))
