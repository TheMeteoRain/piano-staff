import {
  androidSoundOutputs,
  webViewClicks,
  androidOpenedFiles,
  androidPdfRenderer,
  androidPhotoPicker,
  androidPrinter,
  documentFilePicker,
  httpSharedScores,
  insomniaKeepAwake,
  nativeAccount,
  nativeCollectionStore,
  nativeDeviceData,
  nativePhotoDraft,
  nativePhotoReader,
  nativePracticeRecords,
  nativeDrillResults,
  nativeMidiInput,
  nativePreferences,
  nativeReadingStore,
  nativeScoreStore,
  nativeSyncServer,
  nativeSyncStore,
  scoreWebView,
  webViewListening,
  webViewNoteSound,
  webViewNotationRenderer,
  webViewScoreExporter,
  webViewScoreSurface,
  webViewSteadyFrames,
  webViewThumbnailImages,
} from '@piano-staff/platform-native'
import { signInHere } from '@/features/account'
import type { Adapters } from '@/shared/adapters'
import { launchNumber } from '@/shared/lib/launch-arguments'
import { scoreFile } from '@/shared/lib/score-file'

// Composition root for iOS and Android: the native adapter for every port.
// Notation runs in the hidden score WebView App.vue mounts and attaches.
export const notationView = scoreWebView()
// the backend; tests launch the app with the port of one on their machine
const backend = {
  get api() {
    const port = launchNumber('backend')
    return port ? `http://localhost:${port}/api` : 'https://piano.akash.fi/api'
  },
}
const account = nativeAccount(backend)
const preferences = nativePreferences()
const scores = nativeScoreStore()
const exporter = webViewScoreExporter(notationView)
const shared = httpSharedScores('https://piano.akash.fi/api/v1/shared')

export const adapters: Adapters = {
  scores,
  shared,
  collections: nativeCollectionStore(),
  drillResults: nativeDrillResults(),
  notation: webViewNotationRenderer(notationView),
  midi: nativeMidiInput(),
  listening: webViewListening(notationView),
  clicks: webViewClicks(notationView),
  soundOutputs: androidSoundOutputs(),
  noteSound: webViewNoteSound(notationView),
  thumbnails: webViewThumbnailImages(notationView, (piece, options) =>
    scoreFile(piece, { scores, shared, exporter }, options),
  ),
  exporter,
  printer: androidPrinter(),
  files: documentFilePicker(),
  openedFiles: androidOpenedFiles(),
  // Maestro reads photos and PDFs on the backend, for signed-in people
  photoReader: nativePhotoReader({
    get api() {
      return backend.api
    },
    account,
    signIn: signInHere,
  }),
  photos: androidPhotoPicker(),
  pdfRenderer: androidPdfRenderer(),
  photoDraft: nativePhotoDraft(),
  preferences,
  practice: nativePracticeRecords(),
  readings: nativeReadingStore(),
  data: nativeDeviceData(),
  account,
  sync: {
    store: nativeSyncStore(preferences),
    server: nativeSyncServer(backend, account),
  },
  keepAwake: insomniaKeepAwake(),
  steadyFrames: webViewSteadyFrames(notationView),
  scoreSurface: webViewScoreSurface,
}
