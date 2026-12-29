import {
  browserScoreExporter,
  httpAccount,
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
  mediaSoundOutputs,
  webMidiInput,
  workerNotationRenderer,
} from '@piano-staff/platform-web'
import type { Adapters } from '@/shared/adapters'
import { switchedAccount } from './fake-account'
import { switchedAppUpdates } from './fake-app-updates'
import { switchedPhotoReader } from './fake-photo-reader'
import { switchedScoreExporter } from './fake-score-exporter'
import { webAppUpdates } from './pwa'
import { accountSync, maestro } from './signed-in'
import { countUsage } from './telemetry'
import { warmPiano } from './warm-piano'

// Composition root for the browser (PWA): the web adapter for every port.
const notation = workerNotationRenderer()
const piano = '/piano/splendid-grand-piano'
const preferences = localStoragePreferences()

// builds without a backend have no accounts
const accountApi = import.meta.env.VITE_ACCOUNT_API ?? ''
const fakeAccount = switchedAccount()
const account =
  fakeAccount ?? (accountApi ? httpAccount({ api: accountApi }) : undefined)

export const adapters: Adapters = {
  scores: indexedDbScoreStore(),
  collections: indexedDbCollectionStore(),
  drillResults: indexedDbDrillResults(),
  practice: indexedDbPracticeRecords(),
  readings: indexedDbReadingStore(),
  importDraft: indexedDbImportDraft(),
  data: indexedDbDeviceData(),
  shared: httpSharedScores('/api/v1/shared'),
  notation,
  player: smplrPlayer(piano),
  noteSound: smplrNoteSound(piano),
  midi: webMidiInput(),
  preferences,
  keepAwake: wakeLockKeepAwake(),
  soundOutputs: mediaSoundOutputs(),
  countUsage,
  // Maestro runs on the backend, for signed-in people
  photoReader:
    switchedPhotoReader() ??
    (account && maestro(accountApi, account)),
  pdfRenderer: pdfjsPdfRenderer(),
  exporter: switchedScoreExporter(browserScoreExporter(notation)),
  updates: switchedAppUpdates() ?? webAppUpdates,
  account,
  sync:
    account && !fakeAccount
      ? accountSync(accountApi, account, preferences)
      : undefined,
}

// every piano layer, cached in the background for offline sound
void warmPiano(piano)
