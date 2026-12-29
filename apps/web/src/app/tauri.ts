import {
  browserScoreExporter,
  httpSharedScores,
  indexedDbCollectionStore,
  indexedDbDeviceData,
  indexedDbDrillResults,
  indexedDbPracticeRecords,
  indexedDbImportDraft,
  indexedDbReadingStore,
  indexedDbScoreStore,
  localStoragePreferences,
  pdfjsPdfRenderer,
  smplrNoteSound,
  smplrPlayer,
  wakeLockKeepAwake,
  workerNotationRenderer,
} from '@piano-staff/platform-web'
import { tauriAccount, tauriAppUpdates, tauriChoosePlace, tauriMidiInput, tauriOpenedFiles, tauriSaveFile, tauriSendReports, tauriSoundOutputs, tauriSystemParts } from '@piano-staff/platform-tauri'
import type { Adapters } from '@/shared/adapters'
import { switchedAccount } from './fake-account'
import { switchedAppUpdates } from './fake-app-updates'
import { switchedPhotoReader } from './fake-photo-reader'
import { switchedScoreExporter } from './fake-score-exporter'
import { accountSync, maestro } from './signed-in'
import { countUsage } from './telemetry'

// Composition root for the desktop app (built with --mode tauri): the sign-in
// is kept, MIDI comes and saved files go through the Rust side, every other
// port uses the web adapters.
const notation = workerNotationRenderer()
const preferences = localStoragePreferences()

// the backend; in development through the dev server
const api = `${import.meta.env.DEV ? '' : 'https://piano.akash.fi'}/api`
const fakeAccount = switchedAccount()
const account = fakeAccount ?? tauriAccount()

export const adapters: Adapters = {
  scores: indexedDbScoreStore(),
  collections: indexedDbCollectionStore(),
  drillResults: indexedDbDrillResults(),
  practice: indexedDbPracticeRecords(),
  readings: indexedDbReadingStore(),
  importDraft: indexedDbImportDraft(),
  data: indexedDbDeviceData(),
  shared: httpSharedScores(`${api}/v1/shared`),
  notation,
  player: smplrPlayer('/piano/splendid-grand-piano'),
  noteSound: smplrNoteSound('/piano/splendid-grand-piano'),
  midi: tauriMidiInput(),
  preferences,
  keepAwake: wakeLockKeepAwake(),
  soundOutputs: tauriSoundOutputs(),
  countUsage,
  sendReports: tauriSendReports(),
  photoReader: switchedPhotoReader() ?? maestro(api, account),
  pdfRenderer: pdfjsPdfRenderer(),
  exporter: switchedScoreExporter({
    ...browserScoreExporter(notation),
    save: tauriSaveFile(),
    choosePlace: tauriChoosePlace(),
  }),
  openedFiles: tauriOpenedFiles,
  updates: switchedAppUpdates() ?? tauriAppUpdates(),
  systemParts: tauriSystemParts(),
  account,
  sync: fakeAccount ? undefined : accountSync(api, account, preferences),
}
