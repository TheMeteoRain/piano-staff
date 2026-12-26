// In-memory adapters for tests.
export { memoryScoreStore } from './score-store'
export { memoryCollectionStore } from './collection-store'
export { collectionStoreContract } from './contracts/collection-store'
export { memoryDrillResults } from './drill-results'
export { fakePlayer, type FakePlayer } from './player'
export { fakeMidiInput, type FakeMidiInput } from './midi-input'
export {
  midiInputContract,
  type PlayableMidiInput,
} from './contracts/midi-input'
export { fakeNoteSound, type FakeNoteSound } from './note-sound'
export { fakeNotationRenderer } from './notation'
export { fakeSharedScores } from './shared-scores'
export { fakeFilePicker, type FakeFilePicker } from './file-picker'
export { fakeThumbnailImages } from './thumbnail-images'
export { scoreStoreContract } from './contracts/score-store'
export { drillResultsContract } from './contracts/drill-results'
export { memoryPreferences } from './preferences'
export { preferencesContract } from './contracts/preferences'
export { memoryPracticeRecords } from './practice-records'
export { practiceRecordsContract } from './contracts/practice-records'
export { fakeKeepAwake, type FakeKeepAwake } from './keep-awake'
export { fakeScoreSurface, type FakeScoreSurface } from './score-surface'
export {
  fakePhotoReader,
  fakePhotoReading,
  FAKE_READING_MUSICXML,
  type FakePhotoReader,
  type FakePhotoReaderOptions,
} from './photo-reader'
export { photoReaderContract } from './contracts/photo-reader'
export { fakePdfRenderer, type FakePdfRendererOptions } from './pdf-renderer'
export { pdfRendererContract } from './contracts/pdf-renderer'
export { fakeScoreExporter, type FakeScoreExporter } from './score-exporter'
export { memoryReadingStore, type FakeReadingStore } from './reading-store'
export { keptReading, readingStoreContract } from './contracts/reading-store'
export { fakeAccount } from './account'
export { memorySyncServer } from './sync-server'
export { syncStoreContract, type SyncedDevice } from './contracts/sync-store'
export {
  backupContract,
  everything,
  fileBytes,
  filledDevice,
} from './contracts/backup'
export { memoryDevice } from './device-data'
export { deviceDataContract, type DeviceStores } from './contracts/device-data'
