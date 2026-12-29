import { inject, type InjectionKey } from 'nativescript-vue'
import type {
  Account,
  AccountErrorCode,
  AccountLink,
  ChosenFile,
  CollectionStore,
  DeviceData,
  DrillResults,
  FilePicker,
  KeepAwake,
  KeptPhoto,
  LoadedReading,
  MidiInput,
  NotationRenderer,
  NoteSound,
  PdfPage,
  PdfRenderer,
  PhotoReader,
  Preferences,
  PracticeRecords,
  ReadingStore,
  ScoreExporter,
  ScoreStore,
  ScoreSurface,
  SharedScores,
  SoundOutputs,
  Syncing,
  ThumbnailImages,
} from '@piano-staff/core'

/** The adapter chosen for each core port the phone app uses. The composition
 * root in app/ builds it; features read it with useAdapters(). */
export interface Adapters {
  scores: ScoreStore
  shared: SharedScores
  collections: CollectionStore
  drillResults: DrillResults
  notation: NotationRenderer
  midi: MidiInput
  noteSound: NoteSound
  /** Plays the start of a score from a list. */
  listening: {
    /** Resolves with how long the part played is, once it sounds. */
    start(file: ArrayBuffer, ms: number): Promise<number>
    state(): Promise<{ position: number; playing: boolean }>
    stop(): void
  }
  /** A steady click for calibrating the sound. */
  clicks: {
    start(beatMs: number): Promise<{
      /** how long ago the first click was heard, as far as the system knows */
      heardMs(): number
      stop(): void
    }>
  }
  soundOutputs: SoundOutputs
  thumbnails: ThumbnailImages
  exporter: ScoreExporter
  /** Prints a picture (an image source) alone, at the top of an A4 page. */
  printer: { print(name: string, picture: string): void }
  files: FilePicker
  /** Calls `onFile` with each score file another app opens this one with, and
   * at once with those that came before. Returns a function that stops it. */
  openedFiles(onFile: (file: ChosenFile) => void): () => void
  photoReader: PhotoReader
  photos: PhotoPicker
  pdfRenderer: PagesRenderer
  photoDraft: PhotoDraft
  preferences: Preferences
  practice: PracticeRecords
  readings: PhotoReadingStore
  /** all the stores keep, deleted at once */
  data: DeviceData
  /** the optional sync account, and what keeps this phone the same as it */
  account: PhoneAccount
  sync: NonNullable<Syncing['sync']>
  keepAwake: KeepAwake
  /** Keeps native motion at the full frame rate until release(). */
  steadyFrames: { hold(): void; release(): void }
  /** A new practice surface for a score WebView the page shows; the page
   * attaches its WebView once the WebView's page has loaded. */
  scoreSurface(): ScoreSurface & { attach(webView: object): void }
}

/** The Account port, with vendors that open in the system's browser. */
export interface PhoneAccount extends Account {
  /** Calls `listener` when a trip to a vendor ends: signed in, an account to
   * connect it to with its password, or why not. Returns a function that
   * stops it. */
  onReturn(
    listener: (
      end:
        | { is: 'signed-in' }
        | ({ is: 'link' } & AccountLink)
        | { is: 'refused'; why: AccountErrorCode },
    ) => void,
  ): () => void
}

/** A photo the learner chose or took: its bytes, and a file of it for its
 * thumbnail. */
export interface PickedPhoto {
  image: Blob
  path: string
}

/** Photos of printed music into the import: the system's photo picker and
 * camera. */
export interface PhotoPicker {
  /** several photos; none when the learner backs out */
  choose(): Promise<PickedPhoto[]>
  /** photos with the camera, or only `one`; none when the learner backs
   * out */
  take(one?: boolean): Promise<PickedPhoto[]>
  /** a PDF from the system's document picker */
  pdf(): Promise<{ name: string; file: Blob } | undefined>
  /** a picture chosen as a file */
  from(file: ChosenFile): Promise<PickedPhoto>
}

/** Keeps the photos and pages not transcribed yet, as the system may end the
 * app while the camera or a picker is in front of it. */
export interface PhotoDraft {
  /** `open`: the import was open; `again`: the piece whose score is imported
   * again */
  load(): Promise<{ photos: DraftPhoto[]; open: boolean; again?: string }>
  /** in place of any kept before; an empty list forgets it */
  keep(photos: readonly DraftPhoto[], again?: string): void
  setOpen(open: boolean): void
}
export interface DraftPhoto extends PickedPhoto {
  pdf?: {
    id: number
    name: string
    pages: number
    width: number
    height: number
  }
  page?: number
  included?: boolean
}

/** Draws a PDF's pages as images (the PdfRenderer port), each kept in a
 * file for its thumbnail. */
export interface PagesRenderer {
  open(
    ...args: Parameters<PdfRenderer['open']>
  ): Promise<(PdfPage & { path: string })[]>
}

/** Keeps the one reading of photos on the device (the ReadingStore port);
 * its photos load back with a file of each, for their thumbnails. */
export interface PhotoReadingStore extends ReadingStore {
  load(): Promise<
    | (Omit<LoadedReading, 'photos'> & {
        photos: (KeptPhoto & { path: string })[] | undefined
      })
    | undefined
  >
}

export const adaptersKey: InjectionKey<Adapters> = Symbol('adapters')

export function useAdapters(): Adapters {
  const adapters = inject(adaptersKey)
  if (!adapters)
    throw new Error('No adapters provided; the app root must provide them')
  return adapters
}
