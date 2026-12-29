// NativeScript adapters for the core ports.
/// <reference types="@nativescript/types-android" />
import {
  ApplicationSettings,
  knownFolders,
  path,
  Utils,
} from '@nativescript/core'
import { openOrCreate } from '@nativescript-community/sqlite'
import type { DeviceData, Preferences } from '@piano-staff/core'
import { sqlDeviceData } from './device-data'
import { documentsVault, folderVault, gate } from './file-vault'
import { sqlCollectionStore } from './collection-store'
import { sqlDrillResults } from './drill-results'
import { sqlPracticeRecords } from './practice-records'
import { sqlReadingStore } from './reading-store'
import { sqlScoreStore, turns, type SqlDatabase } from './score-store'
import { settingsPreferences } from './preferences'
import { sqlSyncStore, watchedDatabase } from './sync-store'

export { sqlScoreStore, type SqlDatabase, type FileVault } from './score-store'
export { sqlCollectionStore } from './collection-store'
export { sqlDrillResults } from './drill-results'
export { sqlPracticeRecords } from './practice-records'
export {
  sqlReadingStore,
  type KeptPhotoFile,
  type PhotoFileReadingStore,
} from './reading-store'
export { documentsVault } from './file-vault'
export { sqlDeviceData, storageGate } from './device-data'
export {
  scoreWebView,
  base64,
  type ScoreWebView,
  type ScriptRunner,
} from './score-webview-host'
export {
  nativeAccount,
  type NativeAccount,
  type VendorReturn,
} from './account'
export { nativePhotoReader } from './photo-reader'
export { nativePhotoDraft } from './photo-draft'
export { androidPdfRenderer } from './pictures'
export { nativeSyncServer } from './sync-server'
export { webViewNotationRenderer } from './notation'
export { webViewScoreSurface } from './score-surface'
export { insomniaKeepAwake } from './keep-awake'
export { webViewClicks, type ClickTrack } from './clicks'
export { androidSoundOutputs } from './sound-outputs'
export { nativeMidiInput } from './midi-input'
export { webViewNoteSound } from './note-sound'
export { webViewSteadyFrames } from './steady-frames'
export { webViewListening } from './listening'
export { webViewThumbnailImages } from './thumbnail-images'
// Shared is read with fetch, which the app has too
export { httpSharedScores } from '@piano-staff/platform-web/shared-scores'
export { androidOpenedFiles, documentFilePicker } from './file-picker'
export { androidPrinter, type Printer } from './printer'
export { webViewScoreExporter } from './score-exporter'
export {
  androidPhotoPicker,
  type PhotoPicker,
  type PickedPhoto,
  type PickedPdf,
} from './photo-picker'
export { settingsPreferences, type SettingsStore } from './preferences'

// one connection to the app's database for every store
let opened: SqlDatabase | undefined
const connection = () => (opened ??= openOrCreate('library.db'))
let database: SqlDatabase | undefined
const guarded = () => (database ??= gate.guard(connection()))
// what the features write there is the learner's change, which sync hears of
let watched: ReturnType<typeof watchedDatabase> | undefined
const watching = () => (watched ??= watchedDatabase(guarded()))
const library = () => watching().db
// the score store and sync take turns
const inTurn = turns()

/** The library on the device: records in SQLite, score files in the
 * documents folder. */
export const nativeScoreStore = () => sqlScoreStore(library(), documentsVault(), inTurn)

/** The records and files above, as sync sees them. */
export const nativeSyncStore = (preferences: Preferences) =>
  sqlSyncStore(
    guarded(),
    documentsVault(),
    preferences,
    inTurn,
    watching().watch,
  )

/** Drill results on the device, in the same SQLite database. */
export const nativeDrillResults = () => sqlDrillResults(library())

/** Small settings in the app's ApplicationSettings. */
export const nativePreferences = () => settingsPreferences(ApplicationSettings)

/** Where the learner left each piece, in the same SQLite database. */
export const nativePracticeRecords = () => sqlPracticeRecords(library())

/** The learner's collections, in the same SQLite database. */
export const nativeCollectionStore = () => sqlCollectionStore(library())

/** The reading of photos kept on the device: its record in the same SQLite
 * database, its photos as files in the documents folder. */
export const nativeReadingStore = () => {
  const folder = 'reading'
  const at = knownFolders.documents().getFolder(folder).path
  return sqlReadingStore(library(), documentsVault(folder), (name) =>
    path.join(at, name),
  )
}

/** Everything the stores keep on the phone: the database, the score files,
 * the thumbnails, a kept reading's photos, and the copies of photos, pages
 * and exports in the cache. The Maestro models are in the reader's WebView. */
export const nativeDeviceData = (): DeviceData =>
  sqlDeviceData(
    gate,
    connection(),
    [
      ...['scores', 'thumbnails', 'reading'].map((name) => folderVault(name)),
      ...['import-photos', 'export', 'thumbnails'].map((name) => ({
        clear: async () =>
          void (await knownFolders.temp().getFolder(name).clear()),
      })),
    ],
    restartApp,
  )

/** Starts the app's process again, so nothing it holds in memory is left. */
// shortcut: Android only, as iOS has no way to restart an app; on iOS empty
// the pages in place before the app ships there
function restartApp() {
  if (!__ANDROID__) return
  // settings are written in the background, and the process ends here
  ApplicationSettings.flush()
  const context = Utils.android.getApplicationContext()
  const launch = context
    .getPackageManager()
    .getLaunchIntentForPackage(context.getPackageName())
  context.startActivity(
    android.content.Intent.makeRestartActivityTask(launch.getComponent()),
  )
  java.lang.System.exit(0)
}
