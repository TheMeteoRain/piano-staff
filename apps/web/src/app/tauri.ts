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
import { tauriAppUpdates, tauriChoosePlace, tauriMidiInput, tauriOpenedFiles, tauriSaveFile, tauriSystemParts } from '@piano-staff/platform-tauri'
import type { Adapters } from '@/shared/adapters'
import { switchedAppUpdates } from './fake-app-updates'
import { switchedPhotoReader } from './fake-photo-reader'
import { switchedScoreExporter } from './fake-score-exporter'

// Composition root for the desktop app (built with --mode tauri): MIDI comes
// and saved files go through the Rust side, every other port uses the web
// adapters.
const notation = workerNotationRenderer()

export const adapters: Adapters = {
  scores: indexedDbScoreStore(),
  collections: indexedDbCollectionStore(),
  drillResults: indexedDbDrillResults(),
  practice: indexedDbPracticeRecords(),
  readings: indexedDbReadingStore(),
  importDraft: indexedDbImportDraft(),
  data: indexedDbDeviceData(),
  // the backend; in development through the dev server
  shared: httpSharedScores(
    `${import.meta.env.DEV ? '' : 'https://piano.akash.fi'}/api/v1/shared`,
  ),
  notation,
  player: smplrPlayer('/piano/splendid-grand-piano'),
  noteSound: smplrNoteSound('/piano/splendid-grand-piano'),
  midi: tauriMidiInput(),
  preferences: localStoragePreferences(),
  keepAwake: wakeLockKeepAwake(),
  photoReader: switchedPhotoReader(),
  pdfRenderer: pdfjsPdfRenderer(),
  exporter: switchedScoreExporter({
    ...browserScoreExporter(notation),
    save: tauriSaveFile(),
    choosePlace: tauriChoosePlace(),
  }),
  openedFiles: tauriOpenedFiles,
  updates: switchedAppUpdates() ?? tauriAppUpdates(),
  systemParts: tauriSystemParts(),
}
