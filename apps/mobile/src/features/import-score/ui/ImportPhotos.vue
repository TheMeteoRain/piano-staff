<script setup lang="ts">
// Import's choice and the import from photos, in bottom sheets as on the web
// phone (DESIGN.md, Import from photos and Import from PDF). The choice:
// option rows for a file (the document picker: a score file, a picture, or a
// PDF, whose pages are drawn on the phone first, "Opening PDF"), taking
// photos and choosing photos (Android's photo picker). Photos and pages go
// through signing in (Maestro reads on the backend), Arrange (a full-height sheet: the
// pages and photos in reading order with their quality hints, a page with no
// music left out unless included, the AI model field where there is a choice,
// and Transcribe), and
// the reading,
// which runs at app level (model/photos.ts) and carries on when the sheet
// closes; the Library's card shows where it is. At Ready, Open score adds
// the piece to the library with what Maestro read and opens it in Practice. The Library opens it
// with entry(), chooseFrom() (photos straight away), choosePdf(),
// openReading() (the card) and openScore() (the card's Open score). Read for
// a piece already in the library, the score is compared with that piece's
// instead (Compare), and addAsNew() adds it as a new one after all.
import { computed, ref, shallowRef, watch } from 'nativescript-vue'
import {
  CoreTypes,
  Screen,
  ScrollView,
  type EventData,
  type PanGestureEventData,
  type View,
} from '@nativescript/core'
import {
  arrangeNote,
  countLabel,
  detailView,
  doneInLabel,
  ImportError,
  importScore,
  failedReading,
  leftOut,
  MOST_PHOTOS,
  PHOTO_NOTE,
  pdfsOf,
  maestroName,
  preselectMaestro,
  readingView,
  secondsLeft,
  seenLines,
  timeLeftLabel,
  transcriptionOf,
  waitingLabel,
  withTypedDetails,
  type ImportFailure,
  type ChosenFile,
  type Piece,
} from '@piano-staff/core'
import { useAdapters, type PickedPhoto } from '@/shared/adapters'
import { BottomSheet, holdSheet } from '@/shared/ui/bottom-sheet'
import { Button } from '@/shared/ui/button'
import { Icon, type IconName } from '@/shared/ui/icon'
import { SegmentedControl } from '@/shared/ui/segmented'
import MaestroAtWork from './MaestroAtWork.vue'
import ScoreDetails from './ScoreDetails.vue'
import { compareFile, type Compared } from '../model/again'
import {
  again,
  forgetPiece,
  importOpen,
  isPdf,
  photoName,
  pickedUpDraft,
  usePhotoImport,
  type PdfFile,
} from '../model/photos'

const props = defineProps<{
  /** offers Write from scratch too */
  write?: boolean
  /** the title of the piece Import was opened for */
  againFor?: string
}>()
const emit = defineEmits<{
  /** Write from scratch: a new score in the editor */
  write: []
  /** files were chosen, of any kind */
  files: [files: ChosenFile[]]
  /** a picture couldn't be opened */
  unreadable: [file: ChosenFile]
  imported: [piece: Piece]
  /** Open score: the piece read from photos was added, to open */
  open: [piece: Piece]
  /** Compare: the score read for a piece, beside the piece's own */
  compare: [compared: Compared]
}>()

type Next = 'camera' | 'choose' | 'arrange' | 'read' | 'resume'
type State =
  | { kind: 'idle' }
  | { kind: 'entry' }
  | {
      kind: 'sign-in'
      /** where signing in leads: the camera, the photo picker, Arrange
       * (a PDF's pages), or reading */
      next: Next
      failed?: boolean
    }
  | { kind: 'opening'; name: string; page: number; pages: number }
  | { kind: 'cant-open'; name: string }
  | { kind: 'arrange'; picking?: boolean }
  | { kind: 'reading'; fresh?: boolean }
  | { kind: 'failed'; reason: ImportFailure }

const adapters = useAdapters()
const {
  reader,
  photos,
  job,
  busy,
  sent,
  times,
  add,
  addPdf,
  remove,
  removePdf,
  include,
  move,
  checkAll,
  read,
  stop,
  clear,
  readDetails,
  typed,
  noRoom,
  waiting,
  carryOnWaiting,
} = usePhotoImport()
const state = ref<State>({ kind: 'idle' })
let cancel: AbortController | undefined

// the full-height sheet: 56pt from the top, less its grab handle and padding
const fullHeight = Screen.mainScreen.heightDIPs - 56 - 28 - 23 - 34

function close() {
  cancel?.abort()
  state.value = { kind: 'idle' }
  forgetPiece()
}

/** the piece the photos are read for, when its score is imported again */
const target = shallowRef<Piece>()
watch(
  again,
  async (id) => {
    // deleted meanwhile: what is read is added as a new score
    const piece = id ? await adapters.scores.get(id) : undefined
    if (again.value === id) target.value = piece
  },
  { immediate: true },
)

// Photos not transcribed yet stay until Cancel. Closed, the next Import
// shows them again; open as Android ended the app, it opens again by itself.
/** the camera, a picker or the sign-in sheet is in front of the import */
const away = ref(false)
async function inFront<T>(show: () => Promise<T>): Promise<T> {
  away.value = true
  try {
    return await show()
  } finally {
    away.value = false
  }
}
const holding = computed(
  () =>
    away.value ||
    ['sign-in', 'arrange', 'opening', 'cant-open'].includes(state.value.kind),
)
watch(holding, (now) => (importOpen.value = now))

// ---- Maestros ----

const maestros = reader.maestros
const defaultMaestro = preselectMaestro(maestros)
/** the Maestro the learner picked in Arrange, until the import ends */
const picked = ref<number>()
const chosen = computed(() => picked.value ?? defaultMaestro)
watch(
  () => photos.value.length,
  (n) => {
    if (!n) picked.value = undefined
  },
)
const newestFirst = [...maestros].sort((a, b) => b.number - a.number)
const current = computed(() => maestros.find((m) => m.number === chosen.value))
function pick(n: number) {
  picked.value = n
  state.value = { kind: 'arrange' }
}

// ---- the way in ----

/** Import's choice, or the photos not transcribed yet. While a reading is
 * under way it takes no photos. */
function entry() {
  cancel?.abort()
  if (photos.value.length && !busy.value) return void withReader('arrange')
  state.value = { kind: 'entry' }
}
/** "Maestro is busy with Transcribing 4 photos. Finish or remove it first." */
const busyLine = computed(() =>
  busy.value && (sent.value ?? waiting.value)
    ? `Maestro is busy with Transcribing ${countLabel((sent.value ?? waiting.value)!.source)}. Finish or remove it first.`
    : undefined,
)

/** Signs in for the kept reading that waits for it (the card's Sign in),
 * then carries on. */
function signInToCarryOn() {
  state.value = { kind: 'sign-in', next: 'resume' }
  void signIn()
}

/** Goes on to the camera, the photo picker or Arrange, signing in first
 * when nobody is. */
async function withReader(next: 'camera' | 'choose' | 'arrange') {
  if (reader.signedIn()) await goOn(next)
  else state.value = { kind: 'sign-in', next }
}

async function goOn(next: Next) {
  if (next === 'read') return startReading()
  if (next === 'resume') {
    carryOnWaiting()
    state.value = { kind: 'reading' }
    return
  }
  if (next === 'arrange') {
    checkAll()
    state.value = { kind: 'arrange' }
    return
  }
  state.value = { kind: 'idle' }
  await addPhotos(next)
}

/** Takes or chooses photos, then shows them in Arrange; backing out of the
 * camera or picker goes back to where the learner was. */
async function addPhotos(how: 'camera' | 'choose', replace?: number) {
  const back = photos.value.length ? 'arrange' : 'idle'
  state.value = { kind: 'idle' }
  let got: PickedPhoto[] = []
  try {
    got =
      how === 'camera'
        ? await inFront(() => adapters.photos.take(replace !== undefined))
        : await inFront(() => adapters.photos.choose())
  } catch (error) {
    console.warn('Could not take or choose photos', error)
  }
  if (got.length) add(got, replace)
  checkAll()
  state.value =
    got.length || back === 'arrange' ? { kind: 'arrange' } : { kind: 'idle' }
  forgetPiece()
}

/** Chooses a PDF and draws its pages into the import, showing "Opening
 * PDF", then goes on to Arrange. */
async function choosePdf() {
  if (busy.value) return
  cancel?.abort()
  state.value = { kind: 'idle' }
  let chosen: { name: string; file: Blob } | undefined
  try {
    chosen = await inFront(() => adapters.photos.pdf())
  } catch (error) {
    console.warn('Could not choose a PDF', error)
  }
  if (chosen && !(await openPdf(chosen))) return
  if (photos.value.length) await withReader('arrange')
}

/** Draws a PDF's pages into the import; false when it was cancelled or can't
 * be opened. */
async function openPdf(chosen: { name: string; file: Blob }) {
  const signal = (cancel = new AbortController()).signal
  const { name, file } = chosen
  state.value = { kind: 'opening', name, page: 0, pages: 0 }
  try {
    await addPdf(
      name,
      file,
      (page, pages) => {
        if (!signal.aborted)
          state.value = { kind: 'opening', name, page, pages }
      },
      signal,
    )
    return !signal.aborted
  } catch (error) {
    console.warn('Could not open the PDF', error)
    if (!signal.aborted) state.value = { kind: 'cant-open', name }
    return false
  }
}

/** Choose files: of any kind, and several at once. */
async function chooseFiles() {
  state.value = { kind: 'idle' }
  const files = await adapters.files.pickSeveral()
  if (files.length) emit('files', files)
  else forgetPiece()
}

/** Adds photos and PDFs (their pages drawn first) to the import, then goes
 * on to Arrange. While a reading is kept, Import says why it takes none. */
async function addFiles(files: ChosenFile[]) {
  if (busy.value) {
    state.value = { kind: 'entry' }
    return
  }
  for (const file of files.filter((f) => !isPdf(f.name)))
    try {
      add([await adapters.photos.from(file)])
    } catch (error) {
      console.warn('Could not open the picture', error)
      return emit('unreadable', file)
    }
  for (const file of files.filter((f) => isPdf(f.name))) {
    let pdf: Blob
    try {
      pdf = new Blob([await file.read()])
    } catch (error) {
      console.warn('Could not read the PDF', error)
      state.value = { kind: 'cant-open', name: file.name }
      return
    }
    if (!(await openPdf({ name: file.name, file: pdf }))) return
  }
  await withReader('arrange')
}

// back in Arrange when Android ended the app meanwhile
watch(
  pickedUpDraft,
  (back) => {
    if (!back) return
    pickedUpDraft.value = false
    void withReader('arrange')
  },
  { immediate: true },
)

/** Back to the photos kept, or closed when there are none. */
function backOrClose() {
  cancel?.abort()
  if (photos.value.length) void withReader('arrange')
  else close()
}

/** Not now: back to Arrange when it was for reading, else closed, without
 * the photos */
function notNow() {
  if (state.value.kind === 'sign-in' && state.value.next === 'read')
    state.value = { kind: 'arrange' }
  // a kept reading that waits for the sign-in keeps its photos
  else if (busy.value) close()
  else cancelPhotos()
}

async function signIn() {
  if (state.value.kind !== 'sign-in') return
  const { next } = state.value
  // the sign-in sheet takes this one's place
  state.value = { kind: 'idle' }
  try {
    await inFront(() => reader.signIn())
    if (reader.signedIn()) await goOn(next)
    else state.value = { kind: 'sign-in', next }
  } catch (error) {
    console.warn('Could not sign in', error)
    state.value = { kind: 'sign-in', next, failed: true }
  }
}

// ---- Arrange ----

/** Reads with the chosen Maestro, signing in first when nobody is. */
function startReading() {
  if (!photos.value.some((p) => !leftOut(p))) return
  if (!reader.signedIn()) {
    state.value = { kind: 'sign-in', next: 'read' }
    return
  }
  read(chosen.value)
  state.value = { kind: 'reading', fresh: true }
}

function cancelPhotos() {
  clear()
  state.value = { kind: 'idle' }
}

const hasPdf = computed(() => photos.value.some((p) => p.pdf))
/** each PDF's pages, then the photos; one group when there is no PDF */
const photoGroups = computed(() => {
  const own = photos.value.filter((p) => !p.pdf)
  return [
    ...pdfsOf(photos.value).map((pdf) => ({
      pdf: pdf as PdfFile | undefined,
      label: `Pages of ${pdf.name}`,
      items: photos.value.filter((p) => p.pdf === pdf),
    })),
    ...(own.length || !hasPdf.value
      ? [{ pdf: undefined, label: 'Photos', items: own }]
      : []),
  ]
})
const pagesLabel = (n: number) => `${n} ${n === 1 ? 'page' : 'pages'}`

const WARNINGS = {
  blurry: 'Blurry · retake',
  'cut-off': 'Cut off at the edge',
  'no-music': 'No music found',
}
/** a photo's quality hint: the lines found, or what to do */
function hint(photo: (typeof photos.value)[number]) {
  const c = photo.check
  if (!c) return { kind: 'looking', label: 'Detecting lines…' }
  if (c.warning) return { kind: 'warn', label: WARNINGS[c.warning] }
  const n = c.lines.length
  return { kind: 'ok', label: `${n} ${n === 1 ? 'line' : 'lines'} detected` }
}

// dragging a grip: the row follows the finger and takes the place it is
// dropped on
const ROW = 87
const dragging = ref<number>()
function onPan(id: number, e: PanGestureEventData) {
  const row = (e.object as View).parent as View
  if (e.state === 1) dragging.value = id
  if (e.state === 2) row.translateY = e.deltaY
  if (e.state === 3 || e.state === 4) {
    row.translateY = 0
    dragging.value = undefined
    const at = photos.value.findIndex((p) => p.id === id)
    move(id, at + Math.round(e.deltaY / ROW))
  }
}

// ---- reading ----

/** the reading's time left, from the real pace once a line is done */
const now = ref(Date.now())
const ticking = setInterval(() => (now.value = Date.now()), 1000)
void ticking
const timeLeft = computed(() => {
  const j = job.value
  if (j?.status !== 'reading') return undefined
  const left = secondsLeft(
    j.progress,
    times.value.notes,
    now.value,
    times.value.before,
  )
  return left === undefined ? undefined : timeLeftLabel(left)
})
const view = computed(() => {
  const j = job.value
  if (!sent.value || (j?.status !== 'reading' && j?.status !== 'ready'))
    return undefined
  return readingView(j.progress, sent.value.source)
})
/** "Done in about a minute. Every measure adds up." */
const readingLine = computed(() => {
  const j = job.value
  if (j?.status !== 'ready') {
    if (noRoom.value)
      return 'There’s no room to keep this reading on the device, so keep the app open until it’s done.'
    const waits = j?.status === 'reading' ? waitingLabel(j.progress) : ''
    if (waits) return `${waits}. It goes on by itself; you can close this.`
    if (j?.status === 'reading' && j.pickedUp)
      return 'Maestro went on while the app was closed.'
    return 'Close this any time, or the whole app: Maestro goes on, and the Library shows where it is.'
  }
  const marked = seenLines(j.progress).reduce(
    (sum, l) => sum + (l.off?.length ?? 0),
    0,
  )
  const took = doneInLabel(
    ((times.value.end ?? Date.now()) - times.value.start) / 1000,
  )
  if (target.value) return `${took}. Compare it with the score you have.`
  return marked
    ? `${took}. Open it to look at the ${marked === 1 ? 'marked measure' : `${marked} marked measures`}.`
    : `${took}. Every measure adds up.`
})
/** the lines transcribed so far */
const linesRead = computed(() =>
  job.value?.status === 'reading'
    ? seenLines(job.value.progress).filter((l) => l.done).length
    : 0,
)
/** Stop transcribing asks once when lines are read: they would be lost. */
const EASE = CoreTypes.AnimationCurve.cubicBezier(0.2, 0.8, 0.2, 1)

/** Open score arrives with a pop (0.92 to 1, 350ms) */
function pop(e: EventData) {
  const view = e.object as View
  view.scaleX = view.scaleY = 0.92
  void view
    .animate({ scale: { x: 1, y: 1 }, duration: 350, curve: EASE })
    .catch(() => {})
}
/** and a soft accent ring (0 to 14pt, 45% to 0 over 1 s) every 4 s until
 * it is pressed */
function ring(e: EventData) {
  const view = e.object as View
  // Android clips each view to its box: the ring reaches 14pt past the
  // button, into the footer's padding and the sheet's, so the layouts up to
  // the sheet let it draw there; the one holding the scrolling steps still
  // clips them
  if (__ANDROID__)
    for (let p = view.parent, n = 0; p && n < 4; p = p.parent, n++) {
      let scrolls = false
      p.eachChild((child) => !(scrolls = child instanceof ScrollView))
      if (scrolls) continue
      const group = p.nativeViewProtected as android.view.ViewGroup | undefined
      group?.setClipChildren?.(false)
      group?.setClipToPadding?.(false)
    }
  const loop = async () => {
    while (view.isLoaded) {
      const { width, height } = view.getActualSize()
      view.opacity = 0.45
      view.scaleX = view.scaleY = 1
      await view
        .animate({
          opacity: 0,
          scale: { x: 1 + 28 / (width || 1), y: 1 + 28 / (height || 1) },
          duration: 1000,
          curve: EASE,
        })
        .catch(() => {})
      await new Promise((done) => setTimeout(done, 3000))
    }
  }
  setTimeout(() => void loop(), 350)
}

/** the reading's tabs: its progress, or the score's details */
const TABS = [
  { value: 'progress', label: 'Progress' },
  { value: 'details', label: 'Score details' },
]
const tab = ref('progress')
// Maestro at work, shown again after Score details, joins the reading mid-way
watch(tab, () => {
  if (state.value.kind === 'reading') state.value = { kind: 'reading' }
})

const confirmStop = ref(false)
watch(
  () => state.value.kind,
  () => (confirmStop.value = false),
)
function stopReading() {
  if (linesRead.value && !confirmStop.value) {
    confirmStop.value = true
    return
  }
  stop()
  state.value = { kind: 'arrange' }
}
function backToPhotos() {
  stop()
  state.value = { kind: 'arrange' }
}

/** a detail as the reading left it: what was typed, else what was read */
const shownDetail = (field: 'title' | 'composer') =>
  detailView(typed.value[field], readDetails.value[field], false).value

/** Open score: adds the score read to the library with its Score details
 * as typed or read (an untitled one by its PDF's name or as "Untitled
 * score"; key, time and
 * tempo at measure 1), and its lines for checking later. */
const opening = ref(false)
async function openScore() {
  const current = job.value
  if (current?.status !== 'ready' || !sent.value || opening.value) return
  const { reading, maestro } = current
  const details = {
    title:
      shownDetail('title').trim() ||
      sent.value.source.pdfs[0]?.replace(/\.pdf$/i, '').trim() ||
      'Untitled score',
    composer: shownDetail('composer').trim(),
  }
  const musicxml = new TextEncoder().encode(
    withTypedDetails(reading.musicxml, typed.value, readDetails.value),
  ).buffer as ArrayBuffer
  opening.value = true
  try {
    if (target.value) {
      const compared = await compareFile(
        adapters,
        target.value.id,
        { name: 'photos.musicxml', read: async () => musicxml },
        { maestro },
        { transcription: transcriptionOf(reading, maestro, sent.value.source.names) },
      )
      state.value = { kind: 'idle' }
      if (compared) emit('compare', compared)
      return
    }
    const piece = await importScore(
      adapters,
      { name: 'photos.musicxml', read: async () => musicxml },
      {
        confirm: async () => details,
        source: { maestro },
      },
    )
    if (!piece) return
    await adapters.scores
      .saveTranscription(
        piece.id,
        transcriptionOf(reading, maestro, sent.value.source.names),
      )
      .catch((error: unknown) =>
        console.warn('Could not keep what Maestro read', error),
      )
    clear()
    state.value = { kind: 'idle' }
    emit('imported', piece)
    emit('open', piece)
  } catch (error) {
    state.value = {
      kind: 'failed',
      reason: error instanceof ImportError ? error.reason : 'not-saved',
    }
  } finally {
    opening.value = false
  }
}

/** Adds the score read for a piece as a new one. */
function addAsNew() {
  if (!shownDetail('title').trim() && target.value) typed.value.title = target.value.title
  again.value = undefined
  target.value = undefined
  void openScore()
}

/** Reopens the reading where it is. */
function openReading() {
  if (job.value) state.value = { kind: 'reading' }
}

// ---- what each state says and offers ----

interface Action {
  label: string
  run: () => void
  disabled?: boolean
  /** Open score at Ready: it pops in, and a soft ring comes again every 4 s */
  ready?: boolean
}
interface Step {
  title: string
  icon?: IconName
  warn?: boolean
  body?: string
  note?: string
  primary?: Action
  ghost?: Action
  /** the sheet reaches the top, with this in its header */
  full?: { back: string; run: () => void }
}

const step = computed<Step | undefined>(() => {
  const s = state.value
  const n = photos.value.length
  if (s.kind === 'entry')
    return {
      title: props.againFor ? `Import ${props.againFor} again` : 'Import score',
    }
  if (s.kind === 'opening')
    return {
      title: 'Opening PDF',
      ghost: { label: 'Cancel', run: backOrClose },
    }
  if (s.kind === 'cant-open')
    return {
      title: 'Can’t open this PDF',
      icon: 'triangle-alert',
      warn: true,
      body: `${s.name} is locked with a password or damaged. Nothing was added to your library.`,
      primary: { label: 'Choose another', run: () => void choosePdf() },
      ghost: { label: 'Cancel', run: backOrClose },
    }
  if (s.kind === 'sign-in')
    return s.failed
      ? {
          title: 'Couldn’t reach the sign-in page',
          icon: 'triangle-alert',
          warn: true,
          body: 'Check your connection, then try again. Your photos are kept, and your library isn’t affected.',
          primary: { label: 'Try again', run: signIn },
          ghost: { label: 'Not now', run: notNow },
        }
      : {
          title: 'Sign in to transcribe',
          body: 'Maestro, our AI model, reads your photos and PDFs on our servers and deletes them once they’re read. Photos you’ve added wait here while you sign in.',
          primary: { label: 'Sign in', run: signIn },
          ghost: { label: 'Not now', run: notNow },
        }
  if (s.kind === 'arrange') {
    const pages = photos.value.filter((p) => p.pdf).length
    const read = photos.value.filter((p) => !leftOut(p))
    const readPages = read.filter((p) => p.pdf).length
    return {
      title: countLabel({ pages, photos: n - pages }),
      note: arrangeNote(read.length),
      primary: {
        label: `Transcribe ${countLabel({ pages: readPages, photos: read.length - readPages })} with ${maestroName(chosen.value)}`,
        run: startReading,
        disabled: read.length === 0 || read.length > MOST_PHOTOS,
      },
      full: { back: 'Cancel', run: cancelPhotos },
    }
  }
  if (s.kind === 'reading') {
    const j = job.value
    if (j?.status === 'no-music')
      return {
        title: 'No music found in these photos',
        icon: 'triangle-alert',
        warn: true,
        body: 'Each photo needs at least one whole line of printed music, all five staff lines from the clef to the barline. Nothing was added to your library.',
        primary: { label: 'Back to photos', run: backToPhotos },
        ghost: { label: 'Cancel', run: cancelPhotos },
      }
    if (j?.status === 'failed') {
      const { body, again } = failedReading(j.error)
      const back = { label: 'Back to photos', run: backToPhotos }
      return {
        title: `${maestroName(j.maestro)} couldn’t transcribe these photos`,
        icon: 'triangle-alert',
        warn: true,
        body,
        primary: again ? { label: 'Try again', run: startReading } : back,
        ghost: again ? back : { label: 'Cancel', run: cancelPhotos },
      }
    }
    if (j?.status === 'ready')
      return {
        title: 'Ready',
        note: `${maestroName(j.maestro)} · your photos are deleted from our servers`,
        primary: {
          label: target.value ? 'Compare' : 'Open score',
          run: () => void openScore(),
          ready: true,
        },
        full: { back: 'Close', run: close },
      }
    // the title, typed or read, names the reading
    const title = `Transcribing ${target.value?.title || shownDetail('title').trim() || (sent.value ? countLabel(sent.value.source) : '')}`
    if (confirmStop.value) {
      const k = linesRead.value
      return {
        title,
        note: `Stop and lose the ${k === 1 ? 'line' : `${k} lines`} read so far? Your photos stay.`,
        ghost: { label: 'Stop transcribing', run: stopReading },
        primary: {
          label: 'Keep transcribing',
          run: () => (confirmStop.value = false),
        },
        full: { back: 'Close', run: close },
      }
    }
    return {
      title,
      note: `${maestroName(j?.maestro ?? chosen.value)} · photos are deleted once they’re read`,
      ghost: { label: 'Stop transcribing', run: stopReading },
      full: { back: 'Close', run: close },
    }
  }
  if (s.kind === 'failed')
    return {
      title: 'The score couldn’t be saved',
      icon: 'triangle-alert',
      warn: true,
      body:
        s.reason === 'storage-full'
          ? 'There is no room on this phone to save the score. Free up space, then try again.'
          : 'Something went wrong while saving the score. Nothing in your library was changed.',
      primary: { label: 'Try again', run: () => void openScore() },
      ghost: { label: 'Close', run: close },
    }
  return undefined
})

/** the sheet showing: one at a time, keyed so each opens fresh */
const sheet = computed(() => {
  const s = state.value
  if (s.kind === 'arrange' && s.picking) return 'picking'
  return s.kind === 'sign-in' && s.failed ? 'sign-in-failed' : s.kind
})
const open = computed({
  get: () => state.value.kind !== 'idle',
  set: (value) => {
    if (value) return
    if (state.value.kind === 'arrange' && state.value.picking)
      state.value = { kind: 'arrange' }
    else close()
  },
})

const OPTIONS: {
  icon: IconName
  label: string
  help: string
  run: () => void
}[] = [
  {
    icon: 'file-text',
    label: 'Choose files',
    help: 'Scores (MusicXML or .mxl), PDFs or pictures',
    run: () => void chooseFiles(),
  },
  {
    icon: 'camera',
    label: 'Take photos',
    help: 'Printed music, whole lines per photo',
    run: () => void withReader('camera'),
  },
  {
    icon: 'image',
    label: 'Choose photos',
    help: 'From your photo library',
    run: () => void withReader('choose'),
  },
]
const WRITE: (typeof OPTIONS)[number] = {
  icon: 'pencil',
  label: 'Write from scratch',
  help: 'Start with empty measures in the editor',
  run() {
    close()
    emit('write')
  },
}

defineExpose({
  entry,
  chooseFrom: () => withReader('choose'),
  choosePdf,
  addFiles,
  openReading,
  openScore,
  addAsNew,
  signInToCarryOn,
})
</script>

<template>
  <BottomSheet :key="sheet" v-model:open="open">
    <!-- the AI model list, over Arrange -->
    <StackLayout v-if="sheet === 'picking'">
      <Label text="AI model" class="sheet-title" />
      <ScrollView :height="Math.min(fullHeight - 60, 520)">
        <StackLayout accessibilityLabel="Maestros">
          <GridLayout
            v-for="m in newestFirst"
            :key="m.number"
            columns="28, *"
            class="maestro-row"
            accessible="true"
            accessibilityRole="button"
            :accessibilityLabel="maestroName(m.number)"
            :accessibilityState="m.number === chosen ? 'selected' : undefined"
            @tap="pick(m.number)"
          >
            <Icon
              v-if="m.number === chosen"
              col="0"
              name="check"
              :size="16"
              class="maestro-check"
            />
            <StackLayout col="1" class="maestro-text">
              <StackLayout orientation="horizontal">
                <Label
                  :text="maestroName(m.number)"
                  :class="[
                    'maestro-name',
                    { 'maestro-name-on': m.number === chosen },
                  ]"
                />
                <Label
                  v-if="m.isDefault"
                  text="Default"
                  class="maestro-default"
                />
              </StackLayout>
              <Label :text="m.bestFor" textWrap="true" class="maestro-best" />
            </StackLayout>
          </GridLayout>
        </StackLayout>
      </ScrollView>
    </StackLayout>

    <!-- a full-height sheet: Arrange and the reading -->
    <GridLayout
      v-else-if="step?.full"
      rows="auto, *, auto"
      :height="fullHeight"
    >
      <!-- the title centred between equal sides -->
      <GridLayout row="0" columns="80, *, 80" class="photos-head">
        <Label
          col="0"
          :text="step.full.back"
          class="photos-back"
          testID="sheet-back"
          accessibilityRole="button"
          @tap="step.full.run"
        />
        <Label
          col="1"
          :text="step.title"
          maxLines="1"
          class="photos-head-title"
        />
      </GridLayout>

      <ScrollView row="1">
        <!-- Arrange: a list card per group, each PDF's pages, then the photos -->
        <StackLayout v-if="state.kind === 'arrange'">
          <Label
            :text="
              hasPdf
                ? 'Pages without music are left out. Drag to reorder.'
                : 'In reading order. Drag to reorder.'
            "
            textWrap="true"
            class="photos-lead"
          />
          <StackLayout
            v-for="group in photoGroups"
            :key="group.label"
            class="photos-list"
            :accessibilityLabel="group.label"
          >
            <GridLayout
              v-if="hasPdf"
              columns="auto, *, auto"
              class="photos-group-head"
            >
              <GridLayout col="0" class="photos-group-tile">
                <Icon
                  :name="group.pdf ? 'file' : 'image'"
                  :size="16"
                  class="photos-group-glyph"
                />
              </GridLayout>
              <Label col="1" maxLines="1" class="photos-group-name">
                <FormattedString>
                  <Span :text="group.pdf ? group.pdf.name : 'Photos'" />
                  <Span
                    v-if="group.pdf"
                    :text="` · ${pagesLabel(group.items.length)}`"
                    class="photos-group-count"
                  />
                </FormattedString>
              </Label>
              <Label
                v-if="group.pdf"
                col="2"
                text="Remove"
                class="photos-group-remove"
                accessibilityRole="button"
                :accessibilityLabel="`Remove ${group.pdf.name}`"
                @tap="removePdf(group.pdf)"
              />
            </GridLayout>
            <GridLayout
              v-for="(photo, i) in group.items"
              :key="photo.id"
              columns="auto, auto, *, auto, auto"
              :class="[
                'photo-row',
                {
                  'photo-row-first': i === 0 && !hasPdf,
                  'photo-dragging': dragging === photo.id,
                },
              ]"
            >
              <GridLayout
                col="0"
                class="photo-grip"
                :opacity="leftOut(photo) ? 0.4 : 1"
                accessible="true"
                :accessibilityLabel="`Move ${photoName(photo)}`"
                @touch="holdSheet"
                @pan="onPan(photo.id, $event)"
              >
                <Icon
                  name="grip-vertical"
                  :size="20"
                  class="photo-grip-glyph"
                />
              </GridLayout>
              <Image
                col="1"
                :src="photo.path"
                :stretch="photo.pdf ? 'aspectFit' : 'aspectFill'"
                :opacity="leftOut(photo) ? 0.4 : 1"
                loadMode="async"
                decodeWidth="156"
                :class="['photo-thumb', { 'photo-thumb-page': photo.pdf }]"
                accessibilityHidden="true"
              />
              <StackLayout col="2" class="photo-text">
                <Label
                  :text="photoName(photo)"
                  maxLines="1"
                  class="photo-name"
                />
                <Label
                  v-if="leftOut(photo)"
                  text="No music · left out"
                  class="photo-hint photo-hint-looking"
                />
                <StackLayout v-else orientation="horizontal" class="photo-hint">
                  <Icon
                    :name="
                      hint(photo).kind === 'ok'
                        ? 'check'
                        : hint(photo).kind === 'warn'
                          ? 'triangle-alert'
                          : 'loader-circle'
                    "
                    :size="14"
                    :class="`photo-hint-${hint(photo).kind}`"
                  />
                  <Label
                    :text="hint(photo).label"
                    :class="[
                      'photo-hint-label',
                      `photo-hint-${hint(photo).kind}`,
                    ]"
                  />
                </StackLayout>
              </StackLayout>
              <Label
                v-if="leftOut(photo)"
                col="3"
                colSpan="2"
                text="Include"
                class="photo-include"
                accessibilityRole="button"
                :accessibilityLabel="`Include ${photoName(photo)}`"
                @tap="include(photo.id)"
              />
              <Button
                v-if="!leftOut(photo) && !photo.pdf"
                col="3"
                kind="icon-plain"
                size="touch"
                icon="rotate-ccw"
                :label="`Retake ${photoName(photo)}`"
                class="photo-retake"
                @press="addPhotos('camera', photo.id)"
              />
              <Button
                v-if="!leftOut(photo)"
                col="4"
                kind="icon-plain"
                size="touch"
                icon="x"
                :label="`Remove ${photoName(photo)}`"
                class="photo-remove"
                @press="remove(photo.id)"
              />
            </GridLayout>
          </StackLayout>
          <StackLayout orientation="horizontal" class="photos-add">
            <StackLayout
              orientation="horizontal"
              class="photos-add-way"
              accessible="true"
              accessibilityRole="button"
              :accessibilityLabel="hasPdf ? 'Take photos' : 'Take more'"
              @tap="addPhotos('camera')"
            >
              <Icon name="camera" :size="18" class="photos-add-glyph" />
              <Label
                :text="hasPdf ? 'Take photos' : 'Take more'"
                class="photos-add-label"
              />
            </StackLayout>
            <StackLayout
              orientation="horizontal"
              class="photos-add-way"
              accessible="true"
              accessibilityRole="button"
              :accessibilityLabel="hasPdf ? 'Add a PDF' : 'Choose photos'"
              @tap="hasPdf ? choosePdf() : addPhotos('choose')"
            >
              <Icon
                :name="hasPdf ? 'file' : 'image'"
                :size="18"
                class="photos-add-glyph"
              />
              <Label
                :text="hasPdf ? 'Add a PDF' : 'Choose photos'"
                class="photos-add-label"
              />
            </StackLayout>
          </StackLayout>
        </StackLayout>

        <!-- the reading -->
        <StackLayout v-else-if="view">
          <Label :text="readingLine" textWrap="true" class="photos-lead" />
          <GridLayout columns="*" class="reading-track">
            <StackLayout
              class="reading-fill"
              horizontalAlignment="left"
              :width="`${Math.round((job && 'progress' in job ? job.progress.share : 0) * 100)}%`"
            />
          </GridLayout>
          <GridLayout columns="*, auto" class="reading-stage-line">
            <Label
              col="0"
              :text="view.stage"
              textWrap="true"
              class="reading-stage"
              testID="stage"
            />
            <Label
              v-if="timeLeft && job?.status === 'reading'"
              col="1"
              :text="timeLeft"
              class="reading-left"
            />
          </GridLayout>
          <SegmentedControl
            v-if="!target"
            v-model="tab"
            :items="TABS"
            horizontalAlignment="left"
            class="reading-tabs"
          />
          <ScoreDetails
            v-if="!target && tab === 'details' && sent && job"
            v-model="typed"
            :read="readDetails"
            :source="sent.source"
            :reading="job.status === 'reading'"
          />
          <MaestroAtWork
            v-if="(target || tab === 'progress') && job && 'progress' in job && sent"
            :progress="job.progress"
            :photos="sent.photos.length"
            :fresh="state.kind === 'reading' && state.fresh"
            class="reading-view"
          />
          <StackLayout
            v-if="target || tab === 'progress'"
            class="reading-steps"
            accessibilityLabel="Steps"
          >
            <GridLayout
              v-for="(s, i) in view.steps"
              :key="s.step"
              columns="22, *"
              rows="auto, *"
              class="reading-step"
            >
              <GridLayout
                col="0"
                row="0"
                :class="['reading-dot', `reading-dot-${s.state}`]"
              >
                <Icon
                  v-if="s.state === 'done'"
                  name="check"
                  :size="14"
                  class="reading-dot-check"
                />
                <StackLayout
                  v-else-if="s.state === 'now'"
                  class="reading-dot-core"
                />
              </GridLayout>
              <StackLayout
                v-if="i < view.steps.length - 1"
                col="0"
                row="1"
                :class="[
                  'reading-rail',
                  {
                    'reading-rail-done':
                      s.state === 'done' &&
                      view.steps[i + 1]!.state !== 'waiting',
                  },
                ]"
              />
              <StackLayout
                col="1"
                row="0"
                rowSpan="2"
                class="reading-step-text"
              >
                <Label
                  :text="s.label"
                  :class="['reading-step-label', `reading-step-${s.state}`]"
                />
                <Label
                  v-if="s.meta"
                  :text="s.meta"
                  textWrap="true"
                  :class="[
                    'reading-step-meta',
                    { 'reading-step-meta-now': s.state === 'now' },
                  ]"
                />
              </StackLayout>
            </GridLayout>
          </StackLayout>
        </StackLayout>
      </ScrollView>

      <StackLayout
        row="2"
        :class="['photos-foot', { 'photos-foot-ready': step.primary?.ready }]"
      >
        <StackLayout
          v-if="state.kind === 'arrange' && maestros.length > 1"
          class="maestro-field-wrap"
        >
          <Label text="AI model" class="maestro-field-label" />
          <GridLayout
            columns="*, auto"
            class="maestro-field"
            accessible="true"
            accessibilityRole="button"
            :accessibilityLabel="`AI model, ${current ? maestroName(current.number) : ''}`"
            testID="read-with"
            @tap="state = { kind: 'arrange', picking: true }"
          >
            <StackLayout col="0">
              <Label
                :text="current ? maestroName(current.number) : ''"
                class="maestro-field-name"
              />
              <Label
                :text="current?.bestFor"
                maxLines="1"
                class="maestro-field-best"
              />
            </StackLayout>
            <Icon
              col="1"
              name="chevron-down"
              :size="16"
              class="maestro-field-chevron"
            />
          </GridLayout>
        </StackLayout>
        <Label
          v-if="step.note"
          :text="step.note"
          textWrap="true"
          class="photos-note"
        />
        <GridLayout v-if="step.primary" class="photos-action">
          <StackLayout
            v-if="step.primary.ready"
            class="ready-ring"
            isUserInteractionEnabled="false"
            @loaded="ring"
          />
          <Button
            :label="step.primary.label"
            :disabled="step.primary.disabled"
            :loading="opening && step.title === 'Ready'"
            @loaded="step.primary.ready && pop($event)"
            @press="step.primary.run"
          />
        </GridLayout>
        <Button
          v-if="step.ghost"
          kind="ghost"
          :label="step.ghost.label"
          class="photos-action"
          @press="step.ghost.run"
        />
      </StackLayout>
    </GridLayout>

    <!-- the choice, signing in and the failures -->
    <StackLayout v-else-if="step">
      <GridLayout
        v-if="step.icon"
        :class="['photos-lead-tile', { 'photos-lead-warn': step.warn }]"
      >
        <Icon :name="step.icon" :size="20" class="photos-lead-glyph" />
      </GridLayout>
      <Label :text="step.title" textWrap="true" class="sheet-title" />
      <Label
        v-if="step.body"
        :text="step.body"
        textWrap="true"
        class="photos-body"
        :accessibilityRole="step.warn ? 'alert' : undefined"
      />
      <StackLayout v-if="state.kind === 'entry'" class="entry-rows">
        <GridLayout
          v-for="option in write ? [...OPTIONS, WRITE] : OPTIONS"
          :key="option.label"
          columns="36, *, auto"
          class="entry-row"
          accessible="true"
          accessibilityRole="button"
          :accessibilityLabel="option.label"
          :isEnabled="!busyLine || option.icon === 'file-text'"
          :opacity="busyLine && option.icon !== 'file-text' ? 0.4 : 1"
          @tap="option.run"
        >
          <GridLayout col="0" class="entry-tile">
            <Icon :name="option.icon" :size="18" class="entry-glyph" />
          </GridLayout>
          <StackLayout col="1" class="entry-text">
            <Label :text="option.label" class="entry-label" />
            <Label :text="option.help" textWrap="true" class="entry-help" />
          </StackLayout>
          <Icon col="2" name="chevron-right" :size="16" class="entry-chevron" />
        </GridLayout>
        <Label
          v-if="busyLine"
          :text="busyLine"
          textWrap="true"
          class="entry-help"
        />
        <Label
          :text="PHOTO_NOTE.title"
          textWrap="true"
          class="entry-note-title"
        />
        <Label
          v-for="point in PHOTO_NOTE.points"
          :key="point"
          :text="point"
          textWrap="true"
          class="entry-note"
        />
      </StackLayout>
      <StackLayout v-if="state.kind === 'opening'" class="opening">
        <GridLayout columns="40, *">
          <GridLayout col="0" class="opening-tile">
            <Icon name="file" :size="18" class="entry-glyph" />
          </GridLayout>
          <StackLayout col="1" class="entry-text">
            <Label :text="state.name" maxLines="1" class="entry-label" />
            <StackLayout orientation="horizontal" class="opening-line">
              <Icon name="loader-circle" :size="14" class="entry-glyph" />
              <Label
                :text="
                  state.page
                    ? `Opening PDF · page ${state.page} of ${state.pages} · ${Math.round(((state.page - 1) / state.pages) * 100)}%`
                    : 'Opening PDF'
                "
                class="opening-count opening-text"
              />
            </StackLayout>
          </StackLayout>
        </GridLayout>
        <GridLayout columns="*" class="reading-track">
          <StackLayout
            class="reading-fill"
            horizontalAlignment="left"
            :width="`${state.pages ? Math.round(((state.page - 1) / state.pages) * 100) : 0}%`"
          />
        </GridLayout>
      </StackLayout>
      <StackLayout v-if="step.primary || step.ghost" class="photos-actions">
        <Button
          v-if="step.primary"
          :label="step.primary.label"
          :loading="opening && state.kind === 'failed'"
          class="photos-action"
          @press="step.primary.run"
        />
        <Button
          v-if="step.ghost"
          kind="ghost"
          :label="step.ghost.label"
          class="photos-action"
          @press="step.ghost.run"
        />
      </StackLayout>
    </StackLayout>
  </BottomSheet>
</template>

<style>
.entry-note-title {
  margin-top: 16;
  font-size: 13;
  font-weight: 600;
  color: var(--ink);
}
.entry-note {
  margin-top: 4;
  font-size: 13;
  color: var(--ink-2);
}
.entry-rows {
  margin: 18 0 8 0;
}
.entry-row {
  min-height: 64;
  margin-bottom: 10;
  padding: 10 14;
  border-radius: 12;
  border-width: 1;
  border-color: var(--hair);
  background-color: var(--card);
}
.entry-tile {
  width: 36;
  height: 36;
  border-radius: 8;
  background-color: var(--accent-soft);
  vertical-align: center;
}
.entry-glyph {
  horizontal-align: center;
  vertical-align: center;
  color: var(--accent);
}
.entry-text {
  margin: 0 12;
  vertical-align: center;
}
.entry-label {
  font-family: Figtree-SemiBold;
  font-size: 16;
  color: var(--ink);
}
.entry-help {
  margin-top: 2;
  font-size: 13;
  color: var(--ink-2);
}
.entry-chevron {
  vertical-align: center;
  color: var(--ink-2);
}
.photos-lead-tile {
  width: 40;
  height: 40;
  margin: 8 0 12 0;
  border-radius: 8;
  background-color: var(--accent-soft);
  horizontal-align: left;
}
.photos-lead-warn {
  background-color: var(--warn-soft);
}
.photos-lead-glyph {
  horizontal-align: center;
  vertical-align: center;
  color: var(--accent);
}
.photos-lead-warn .photos-lead-glyph {
  color: var(--warn);
}
.photos-body {
  margin-top: -6;
  font-size: 15;
  color: var(--ink-2);
}
.photos-actions {
  margin-top: 22;
}
.photos-action {
  margin-top: 10;
}
/* Open score's soft accent ring, behind the button */
.ready-ring {
  border-radius: 8;
  background-color: var(--accent);
  opacity: 0;
}
.opening {
  margin-top: 4;
}
.opening-tile {
  width: 40;
  height: 40;
  border-radius: 8;
  background-color: var(--accent-soft);
}
.opening-line {
  margin-top: 2;
}
.opening-text {
  margin-left: 6;
}
.photos-group-head {
  min-height: 48;
  padding: 4 6 4 12;
  border-bottom-width: 1;
  border-color: var(--hair);
}
.photos-group-tile {
  width: 28;
  height: 28;
  border-radius: 6;
  background-color: var(--accent-soft);
  vertical-align: center;
}
.photos-group-glyph {
  horizontal-align: center;
  vertical-align: center;
  color: var(--accent);
}
.photos-group-name {
  margin-left: 10;
  font-family: Figtree-Bold;
  font-size: 15;
  color: var(--ink);
  vertical-align: center;
}
.photos-group-count {
  font-family: Figtree-Regular;
  color: var(--ink-2);
}
.photos-group-remove {
  height: 44;
  padding: 0 8;
  font-family: Figtree-SemiBold;
  font-size: 15;
  color: var(--ink-2);
  vertical-align: center;
}
.photo-include {
  height: 44;
  padding: 0 8;
  font-family: Figtree-SemiBold;
  font-size: 15;
  color: var(--accent);
  vertical-align: center;
}
.photo-thumb-page {
  background-color: #ffffff;
}
.opening-count {
  font-family: Figtree-SemiBold;
  font-size: 13;
  color: var(--ink);
}
.photos-head {
  height: 44;
  margin: -2 0 10 0;
}
.photos-back {
  font-size: 17;
  color: var(--accent);
  vertical-align: center;
}
.photos-head-title {
  margin: 0 8;
  font-family: Figtree-Bold;
  font-size: 17;
  color: var(--ink);
  text-align: center;
  vertical-align: center;
}
.photos-lead {
  font-size: 13;
  color: var(--ink-2);
}
.photos-list {
  margin-top: 10;
  border-radius: 12;
  border-width: 1;
  border-color: var(--hair);
  background-color: var(--card);
}
.photo-row {
  padding: 10 8;
  border-top-width: 1;
  border-color: var(--hair);
}
.photo-row-first {
  border-top-width: 0;
}
.photo-dragging {
  background-color: var(--thumb);
  z-index: 1;
}
.photo-grip {
  width: 24;
  height: 44;
  margin-right: 8;
  vertical-align: center;
}
.photo-grip-glyph {
  horizontal-align: center;
  vertical-align: center;
  color: var(--ink-2);
}
.photo-thumb {
  width: 52;
  height: 66;
  border-radius: 4;
  border-width: 1;
  border-color: var(--hair);
  background-color: var(--track);
}
.photo-text {
  margin-left: 8;
  vertical-align: center;
}
.photo-name {
  font-family: Figtree-SemiBold;
  font-size: 15;
  color: var(--ink);
}
.photo-hint {
  margin-top: 4;
}
.photo-hint-label {
  margin-left: 5;
  font-family: Figtree-SemiBold;
  font-size: 13;
}
.photo-hint-ok {
  color: var(--ok);
}
.photo-hint-warn {
  color: var(--warn);
}
.photo-hint-looking {
  color: var(--ink-2);
}
.photo-retake {
  color: var(--ink);
}
.photo-remove {
  color: var(--ink-2);
}
.photos-add {
  margin-top: 12;
}
.photos-add-way {
  height: 44;
  margin-right: 16;
}
.photos-add-glyph {
  vertical-align: center;
  color: var(--accent);
}
.photos-add-label {
  margin-left: 6;
  font-family: Figtree-SemiBold;
  font-size: 15;
  color: var(--accent);
  vertical-align: center;
}
.photos-foot {
  padding-top: 8;
}
/* room for Open score's ring, in the sheet's own padding */
.photos-foot-ready {
  margin: 0 -14 -14 -14;
  padding: 8 14 14 14;
}
.maestro-field-wrap {
  margin-bottom: 12;
}
.maestro-field-label {
  margin-bottom: 6;
  font-family: Figtree-SemiBold;
  font-size: 13;
  color: var(--ink-2);
}
.maestro-field {
  min-height: 46;
  padding: 6 12;
  border-radius: 8;
  border-width: 1;
  border-color: var(--hair-strong);
  background-color: var(--card);
}
.maestro-field-name {
  font-family: Figtree-SemiBold;
  font-size: 15;
  color: var(--ink);
}
.maestro-field-best {
  font-size: 13;
  color: var(--ink-2);
}
.maestro-field-chevron {
  vertical-align: center;
  color: var(--ink-2);
}
.photos-note {
  font-size: 13;
  color: var(--ink-2);
  text-align: center;
}
.reading-track {
  height: 6;
  margin-top: 14;
  border-radius: 3;
  background-color: var(--track);
}
.reading-fill {
  border-radius: 3;
  background-color: var(--accent);
}
.reading-stage-line {
  margin-top: 8;
}
.reading-stage {
  font-family: Figtree-SemiBold;
  font-size: 13;
  color: var(--ink);
}
.reading-left {
  margin-left: 12;
  font-size: 13;
  color: var(--ink-2);
}
.reading-tabs {
  margin-top: 16;
}
.reading-view {
  margin-top: 18;
}
.reading-steps {
  margin-top: 18;
}
.reading-step {
  min-height: 48;
}
.reading-dot {
  width: 22;
  height: 22;
  border-radius: 11;
}
.reading-dot-done {
  background-color: var(--accent-soft);
}
.reading-dot-now {
  background-color: var(--accent);
}
.reading-dot-waiting {
  border-width: 1;
  border-color: var(--hair-strong);
  background-color: var(--card);
}
.reading-dot-check {
  horizontal-align: center;
  vertical-align: center;
  color: var(--accent);
}
.reading-dot-core {
  width: 8;
  height: 8;
  border-radius: 4;
  background-color: var(--on-accent);
  horizontal-align: center;
  vertical-align: center;
}
.reading-rail {
  width: 2;
  horizontal-align: center;
  background-color: var(--track);
}
.reading-rail-done {
  background-color: var(--accent);
}
.reading-step-text {
  margin-left: 12;
  padding-bottom: 4;
}
.reading-step-label {
  font-family: Figtree-SemiBold;
  font-size: 15;
}
.reading-step-done {
  color: var(--ink);
}
.reading-step-now {
  font-family: Figtree-Bold;
  color: var(--ink);
}
.reading-step-waiting {
  color: var(--ink-2);
}
.reading-step-meta {
  margin-top: 3;
  font-size: 13;
  color: var(--ink-2);
}
.reading-step-meta-now {
  font-family: Figtree-SemiBold;
  color: var(--accent);
}
.maestro-row {
  min-height: 56;
  padding: 10 12 10 4;
  border-radius: 8;
}
.maestro-check {
  horizontal-align: center;
  vertical-align: center;
  color: var(--accent);
}
.maestro-text {
  vertical-align: center;
}
.maestro-name {
  font-family: Figtree-SemiBold;
  font-size: 16;
  color: var(--ink);
}
.maestro-name-on {
  color: var(--accent);
}
.maestro-default {
  margin-left: 8;
  vertical-align: center;
  padding: 1 6;
  border-radius: 4;
  border-width: 1;
  border-color: var(--hair);
  background-color: var(--thumb);
  font-family: Figtree-SemiBold;
  font-size: 12;
  color: var(--ink-2);
}
.maestro-best {
  margin-top: 2;
  font-size: 13;
  color: var(--ink-2);
}
</style>
