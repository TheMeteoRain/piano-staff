import {
  browserScoreExporter,
  httpAccount,
  httpPhotoReader,
  httpSharedScores,
  httpSyncServer,
  indexedDbCollectionStore,
  indexedDbDeviceData,
  indexedDbDrillResults,
  indexedDbPracticeRecords,
  indexedDbImportDraft,
  indexedDbReadingStore,
  indexedDbScoreStore,
  indexedDbSyncStore,
  localStoragePreferences,
  pdfjsPdfRenderer,
  smplrNoteSound,
  smplrPlayer,
  wakeLockKeepAwake,
  webMidiInput,
  workerNotationRenderer,
} from '@piano-staff/platform-web'
import type { Adapters } from '@/shared/adapters'
import { developmentTools, keptUser } from '@/shared/lib/development-tools'
import { rememberPage } from '@/shared/lib/sign-in-return'
import { switchedAccount } from './fake-account'
import { switchedAppUpdates } from './fake-app-updates'
import { switchedPhotoReader } from './fake-photo-reader'
import { switchedScoreExporter } from './fake-score-exporter'
import { warmPiano } from './warm-piano'

// Composition root for the browser (PWA): the web adapter for every port.
const notation = workerNotationRenderer()
const piano = '/piano/splendid-grand-piano'
const preferences = localStoragePreferences()

// Sign-in isn't offered to everyone yet (docs/backend.md): a release build has
// it for whoever opens /profile?sign-in, and for those signed in
const accountApi = import.meta.env.VITE_ACCOUNT_API ?? ''
const signingIn =
  import.meta.env.DEV ||
  developmentTools ||
  !!keptUser() ||
  /^\?sign(ed)?-in\b/.test(location.search)
const fakeAccount = switchedAccount()
const account =
  fakeAccount ??
  (signingIn && accountApi
    ? httpAccount({ api: accountApi })
    : undefined)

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
  // Maestro runs on the backend, for signed-in people
  photoReader:
    switchedPhotoReader() ??
    (account &&
      httpPhotoReader({
        api: accountApi,
        account,
        // Profile signs in and comes back to the page left; this
        // one is gone by then, so nothing waits for the answer
        signIn() {
          rememberPage()
          location.assign('/profile?sign-in')
          return new Promise<void>(() => {})
        },
      })),
  pdfRenderer: pdfjsPdfRenderer(),
  exporter: switchedScoreExporter(browserScoreExporter(notation)),
  updates: switchedAppUpdates(),
  account,
  sync:
    account && !fakeAccount
      ? {
          store: indexedDbSyncStore(preferences),
          server: httpSyncServer(accountApi, account),
        }
      : undefined,
}

// every piano layer, cached in the background for offline sound
void warmPiano(piano)
