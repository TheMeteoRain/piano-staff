import { inject, type InjectionKey } from 'vue'
import type {
  Account,
  AppUpdates,
  CollectionStore,
  CountUsage,
  DeviceData,
  DrillResults,
  KeepAwake,
  MidiInput,
  NotationRenderer,
  NoteSound,
  PdfRenderer,
  PhotoReader,
  Player,
  Preferences,
  PracticeRecords,
  ScoreExporter,
  ImportDraft,
  ReadingStore,
  ScoreStore,
  SharedScores,
  SoundOutputs,
  SyncServer,
  SyncStore,
  SystemPart,
} from '@piano-staff/core'

/** The adapter chosen for each core port. Each composition root in app/
 * (web.ts, tauri.ts) builds one; features read it with useAdapters(). */
export interface Adapters {
  scores: ScoreStore
  collections: CollectionStore
  drillResults: DrillResults
  practice: PracticeRecords
  /** the reading of photos kept to pick up after a refresh or a restart */
  readings: ReadingStore
  /** the photos and pages in Import that aren't transcribed yet */
  importDraft: ImportDraft
  /** all the stores above keep, deleted at once */
  data: DeviceData
  /** the free scores in Shared */
  shared: SharedScores
  notation: NotationRenderer
  player: Player
  noteSound: NoteSound
  midi: MidiInput
  preferences: Preferences
  keepAwake: KeepAwake
  /** tells the speakers and headphones apart */
  soundOutputs: SoundOutputs
  /** counts what is used, where the build reports it */
  countUsage: CountUsage
  /** sends the reports to Grafana, where the browser's own way can't */
  sendReports?: typeof fetch
  /** reads photos and PDFs on the backend; none where no sign-in server is
   * configured, and then only score files are offered */
  photoReader?: PhotoReader
  pdfRenderer: PdfRenderer
  exporter: ScoreExporter
  /** the desktop app: hands over the score files it is opened with; returns
   * how to stop */
  openedFiles?: (onFile: (file: File) => void) => () => void
  /** the desktop app: gets and installs its own new versions */
  updates?: AppUpdates
  /** the desktop app: the system libraries this copy carries; an AppImage
   * has some, any other build none */
  systemParts?: () => Promise<SystemPart[]>
  /** the sync account; none where no sign-in server is configured */
  account?: Account
  /** this device's records and the account's backend; with `account` */
  sync?: { store: SyncStore; server: SyncServer }
}

export const adaptersKey: InjectionKey<Adapters> = Symbol('adapters')

export function useAdapters(): Adapters {
  const adapters = inject(adaptersKey)
  if (!adapters)
    throw new Error('No adapters provided; the app root must provide them')
  return adapters
}
