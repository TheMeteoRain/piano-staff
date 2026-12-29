<script setup lang="ts">
// Importing a score, in the import dialog, or a bottom sheet on a
// phone. With a photo reader in the build, Import starts with
// ImportEntry (DESIGN.md, Import from photos and Import from PDF): one
// button for MusicXML files, PDFs and photos of printed music, which can
// also be taken, dropped or pasted. A PDF's pages are drawn on the device first ("Opening PDF"), then
// read like photos. Photos and pages go through signing in (Maestro reads
// on the backend), Arrange, and the reading, which runs at app
// level (model/photos.ts) and carries on when this view closes. A MusicXML
// file is previewed before it is saved: its first measures, title and
// composer (both editable), key, time, measures and staves, then Add to
// library. A reading of photos or a PDF has no preview: at Ready, Open score
// adds it to the library with its Score details and opens it in the editor
// (FEATURES.md › Maestro at work). Failures follow DESIGN.md, Screen-state
// patterns. The page opens Import with choose(), or the photo picker with
// choosePhotos(), hands over files with importFiles(), reopens the
// reading with openPhotos(), and signs in for a kept reading that waits for
// it with signInToCarryOn(). importAgain() imports for a piece already in the
// library: what is chosen or read is compared with its score (CompareScores)
// and replaces it, with the piece's title and all else kept. While a reading is kept, Import takes no
// photos, PDFs or pastes (one at a time), only MusicXML.
import { computed, onBeforeUnmount, onMounted, ref, shallowRef, useTemplateRef, watch } from 'vue'
import { sampleScores } from 'virtual:sample-scores'
import {
  barsOff,
  baseName,
  arrangeNote,
  countLabel,
  detailView,
  failedReading,
  leftOut,
  LIMIT_NOTE,
  MOST_PHOTOS,
  fileLabel,
  fileSize,
  ImportError,
  isScoreFileName,
  importScore,
  importSummary,
  doneInLabel,
  maestroName,
  preselectMaestro,
  SCORE_EXTENSIONS,
  secondsLeft,
  seenLines,
  timeLeftLabel,
  transcriptionOf,
  unsureLines,
  waitingLabel,
  withTypedDetails,
  type ConfirmImport,
  type ImportFailure,
  type ImportStep,
  type ImportSummary,
  type Piece,
  type PieceNames,
} from '@piano-staff/core'
import {
  compareScores,
  importAgain as replaceScore,
  type NewScoreFile,
  type ScoreComparison,
} from '@piano-staff/core/score-edit'
import { developmentTools } from '@/shared/lib/development-tools'
import { useAdapters } from '@/shared/adapters'
import { useOnPhone } from '@/shared/lib/on-phone'
import { BottomSheet } from '@/shared/ui/bottom-sheet'
import { BeatUnit } from '@/shared/ui/beat-unit'
import { Button } from '@/shared/ui/button'
import { Dialog } from '@/shared/ui/dialog'
import { Icon, type IconName } from '@/shared/ui/icon'
import { SegmentedControl } from '@/shared/ui/segmented'
import { captureAdded, capturePreview, ended, usePhotoImport, useReadingTimes, useWaitingReading } from '../model/photos'
import CompareScores from './CompareScores.vue'
import ImportEntry from './ImportEntry.vue'
import { isPicture, opens } from '../model/pictures'
import ImportSteps from './ImportSteps.vue'
import MaestroPicker from './MaestroPicker.vue'
import PhotoArrange from './PhotoArrange.vue'
import PhotoCamera from './PhotoCamera.vue'
import PdfOpening from './PdfOpening.vue'
import PieceDetailsFields from './PieceDetailsFields.vue'
import PreviewSteps from './PreviewSteps.vue'
import ReadingProgress from './ReadingProgress.vue'
import SampleScores from './SampleScores.vue'

const emit = defineEmits<{
  imported: [piece: Piece]
  /** Open score: the piece read from photos was added, to open in the editor */
  open: [piece: Piece]
  /** the piece has the score imported again; `undo` puts its old one back */
  replaced: [piece: Piece, undo: () => Promise<Piece>]
}>()

type State =
  | { kind: 'idle' }
  | { kind: 'entry' }
  | {
      kind: 'sign-in'
      /** where it leads: the camera, Arrange, reading, or carrying on with
       * the kept reading that waited for it */
      next: 'camera' | 'arrange' | 'read' | 'resume'
      failed?: boolean
    }
  | { kind: 'camera'; replace?: number }
  | { kind: 'opening'; file: File; page: number; pages: number }
  | { kind: 'cant-open'; file: File }
  /** photos this browser can't open, by name */
  | { kind: 'cant-open-photos'; names: string[] }
  | { kind: 'arrange' }
  /** `fresh`: opened by starting the reading, not reopened mid-reading */
  | { kind: 'reading'; fresh?: boolean }
  | { kind: 'working'; file: File; step: ImportStep }
  | {
      kind: 'preview'
      file: File
      summary: ImportSummary
      details: PieceNames
      svg: string
      done: (details: PieceNames | undefined) => void
    }
  /** `reading`: the score read from photos couldn't be added (Try again opens it again) */
  | { kind: 'failed'; file: File; reason: ImportFailure; detail: string; reading?: boolean }

const ACCEPT = [
  ...SCORE_EXTENSIONS,
  'application/vnd.recordare.musicxml',
  'application/vnd.recordare.musicxml+xml',
].join(',')
const PRINTED = 'image/*,application/pdf,.pdf'

const adapters = useAdapters()
const sheet = useOnPhone()
// touch screens (tablets in the dialog too): no drop zone, no paste shortcut
const coarse = matchMedia('(pointer: coarse)').matches
const rows = computed(() => sheet.value || coarse)
const input = useTemplateRef('input')
const photoInput = useTemplateRef('photoInput')
const pdfInput = useTemplateRef('pdfInput')
const state = ref<State>({ kind: 'idle' })
let cancel: AbortController | undefined

const {
  reader,
  photos,
  job,
  busy,
  importOpen,
  again,
  noRoom,
  sent,
  readDetails,
  typed,
  add: addToPhotos,
  addPdf,
  clear: clearPhotos,
  checkAll,
  read,
  stop,
} = usePhotoImport()
const { waiting, removed, carryOn } = useWaitingReading()

// ---- importing again ----

/** the piece the import is for, when its score is imported again: the
 * photos' one, and the one a MusicXML file is chosen for */
const target = shallowRef<Piece>()
const fileTarget = shallowRef<Piece>()
watch(
  again,
  async (id) => {
    // deleted meanwhile: what is read is added as a new score
    const piece = id ? await adapters.scores.get(id) : undefined
    if (again.value === id) target.value = piece
  },
  { immediate: true },
)
/** the comparison shown: `read`, of the reading in `job` */
const comparing = shallowRef<{
  piece: Piece
  next: NewScoreFile
  comparison: ScoreComparison
  file: File
  read: boolean
}>()
const replacing = ref(false)
const replaceFailed = ref(false)

/** Imports a score in place of the piece's own. */
function importAgain(piece: Piece) {
  choose()
  fileTarget.value = piece
  if (!busy.value) again.value = piece.id
}
/** What is chosen next is a new score, unless photos wait for a piece. */
function asNew() {
  fileTarget.value = undefined
  if (!busy.value && !photos.value.length) again.value = undefined
}

/** Reads a file as an import does, without adding it. */
async function look(file: File, source: NewScoreFile['source'], signal?: AbortSignal) {
  let found: NewScoreFile | undefined
  await importScore(
    adapters,
    { name: file.name, read: () => file.arrayBuffer() },
    {
      signal,
      confirm: async ({ bytes, score }) => {
        found = { file: bytes, bars: score.playback.measures.at(-1)!.label, source }
        return undefined
      },
    },
  )
  return signal?.aborted ? undefined : found
}
async function compare(id: string, file: File, next: NewScoreFile, read: boolean) {
  const piece = (await adapters.scores.get(id))!
  replaceFailed.value = false
  comparing.value = {
    piece,
    next,
    comparison: await compareScores(piece, next, adapters),
    file,
    read,
  }
  state.value = { kind: 'idle' }
}
async function replace() {
  const c = comparing.value
  if (!c || replacing.value) return
  replacing.value = true
  replaceFailed.value = false
  try {
    const { piece, undo } = await replaceScore(c.piece.id, c.next, adapters.scores)
    if (c.read) {
      captureAdded(piece)
      ended('finished')
      clearPhotos()
    } else adapters.countUsage('import-finished', 'file')
    comparing.value = undefined
    emit('replaced', piece, undo)
  } catch (error) {
    console.warn('Could not replace the score', error)
    replaceFailed.value = true
  } finally {
    replacing.value = false
  }
}
/** The new score is let go. */
function keepOld() {
  if (comparing.value?.read) clearPhotos()
  comparing.value = undefined
}
/** Both are kept: the new one is added like any import. */
function addSeparately() {
  const c = comparing.value
  comparing.value = undefined
  if (!c) return
  if (!c.read) {
    fileTarget.value = undefined
    void importFile(c.file)
    return
  }
  if (!shownDetail('title').trim()) typed.value.title = c.piece.title
  target.value = undefined
  void openScore()
}

const open = computed({
  get: () => state.value.kind !== 'idle' && state.value.kind !== 'camera',
  set: (value) => {
    if (!value) close()
  },
})

function close() {
  cancel?.abort()
  if (state.value.kind === 'preview') state.value.done(undefined)
  state.value = { kind: 'idle' }
}

// Photos not transcribed yet stay until Cancel. Closed, the next Import
// shows them again; left open with its page or by a reload, the view opens
// again by itself.
const holding = computed(() => ['sign-in', 'camera', 'arrange', 'opening', 'cant-open', 'cant-open-photos'].includes(state.value.kind))
watch(holding, (now) => (importOpen.value = now))
watch(
  () => importOpen.value && photos.value.length > 0 && !busy.value,
  (left) => {
    if (left && state.value.kind === 'idle') withReader('arrange')
  },
)
onMounted(() => {
  if (importOpen.value && photos.value.length && !busy.value) withReader('arrange')
})

/** the reading's tabs: its progress, or the score's details */
const TABS = [
  { value: 'progress', label: 'Progress' },
  { value: 'details', label: 'Score details' },
]
const tab = ref('progress')
// Maestro at work, shown again after the Details tab, joins the reading mid-way
watch(tab, () => {
  if (state.value.kind === 'reading') state.value = { kind: 'reading' }
})
/** a detail as the reading left it: what was typed, else what was read */
const shownDetail = (field: 'title' | 'composer') =>
  detailView(typed.value[field], readDetails.value[field], false).value

// the preview shows what was read and waits for Add to library
const confirm: ConfirmImport = async ({ details, bytes, score }) => {
  if (state.value.kind !== 'working') return details
  const file = state.value.file
  const svg = await adapters.notation.thumbnail(bytes).catch(() => '')
  if (state.value.kind !== 'working' || state.value.file !== file) return
  return new Promise((done) => {
    state.value = {
      kind: 'preview',
      file,
      summary: importSummary(score),
      details: { ...details },
      svg,
      done,
    }
  })
}

interface Fact {
  term: string
  value: string
  /** set in secondary ink after the value: "· RH, LH" */
  more?: string
  /** a marked tempo, drawn after the value: "· ♩. = 51" */
  beat?: { quarters: number; bpm: number }
}

// what the preview says about the score, each only when the score says it
const facts = computed<Fact[]>(() => {
  if (state.value.kind !== 'preview') return []
  const { key, meter, bars, bpm, quarters, parts } = state.value.summary
  // the phone words a marked tempo "51 bpm", the dialog draws its beat unit
  // ("♩. = 51")
  const marked = bpm || undefined
  const tempo = marked && sheet.value ? `${marked} bpm` : undefined
  const beat =
    marked && !sheet.value ? { quarters: quarters ?? 1, bpm: marked } : undefined
  const [instrument, ...staves] = parts.split(' · ')
  const time = meter ?? tempo
  return [
    ...(key ? [{ term: 'Key', value: key }] : []),
    ...(time || beat
      ? [
          {
            term: 'Time',
            value: time ?? '',
            more: meter && tempo ? `· ${tempo}` : undefined,
            beat,
          },
        ]
      : []),
    { term: 'Measures', value: bars },
    {
      term: 'Parts',
      value: instrument!,
      more: staves.length ? `· ${staves.join(' · ')}` : undefined,
    },
  ]
})

function add() {
  if (state.value.kind !== 'preview') return
  const { file, details, done } = state.value
  state.value = { kind: 'working', file, step: 'saving' }
  done(details)
}

function choose() {
  asNew()
  if (!reader) return input.value?.click()
  removed.value?.done()
  if (photos.value.length && !busy.value) return withReader('arrange')
  state.value = { kind: 'entry' }
}

function chooseFile() {
  input.value?.click()
}

/** Imports a MusicXML file; whether it was added to the library. */
async function importFile(file: File) {
  cancel?.abort()
  const signal = (cancel = new AbortController()).signal
  state.value = { kind: 'working', file, step: 'reading' }
  adapters.countUsage('import-started', 'file')
  const replaces = fileTarget.value
  try {
    if (replaces) {
      const next = await look(file, 'file', signal)
      if (next) await compare(replaces.id, file, next, false)
      return false
    }
    const piece = await importScore(
      adapters,
      { name: file.name, read: () => file.arrayBuffer() },
      {
        signal,
        onStep: (step) => {
          if (!signal.aborted) state.value = { kind: 'working', file, step }
        },
        confirm,
      },
    )
    if (signal.aborted || !piece) {
      adapters.countUsage('import-cancelled', 'file')
      return false
    }
    adapters.countUsage('import-finished', 'file')
    state.value = { kind: 'idle' }
    emit('imported', piece)
    return true
  } catch (error) {
    if (signal.aborted) {
      adapters.countUsage('import-cancelled', 'file')
      return false
    }
    adapters.countUsage('import-failed', 'file')
    const failure =
      error instanceof ImportError ? error : new ImportError('not-saved')
    state.value = {
      kind: 'failed',
      file,
      reason: failure.reason,
      detail: failure.cause instanceof Error ? failure.cause.message : '',
    }
    return false
  }
}

/** Imports files of any kind: the MusicXML files one after another, until
 * one is cancelled or fails, then the photos and PDFs together. */
async function importFiles(files: File[]) {
  const printed = files.filter((f) => isPdf(f) || isPicture(f))
  // beside photos and PDFs, a file of another kind is left alone
  const scores = printed.length
    ? files.filter((f) => isScoreFileName(f.name))
    : files
  for (const file of scores) if (!(await importFile(file))) return
  if (printed.length) await addFiles(printed)
}

// ---- photos ----

/** the reading's time left, from the real pace once a line is done */
const times = useReadingTimes()
const timeLeft = computed(() => {
  const j = job.value
  if (j?.status !== 'reading') return undefined
  const left = secondsLeft(j.progress, times.value.notes, Date.now(), times.value.before)
  return left === undefined ? undefined : timeLeftLabel(left)
})
/** "Done in about a minute. Open it to look at the 2 marked measures." */
const doneLine = computed(() => {
  const j = job.value
  if (j?.status !== 'ready') return ''
  const marked = seenLines(j.progress).reduce((sum, l) => sum + (l.off?.length ?? 0), 0)
  const took = doneInLabel(((times.value.end ?? Date.now()) - times.value.start) / 1000)
  if (target.value) return `${took}. Compare it with the score you have.`
  return marked
    ? `${took}. Open it to look at the ${marked === 1 ? 'marked measure' : `${marked} marked measures`}.`
    : `${took}. Every measure adds up.`
})
const maestros = reader?.maestros ?? []
/** the Maestro that reads: the newest, unless the learner picks another */
const maestro = ref(maestros.length ? preselectMaestro(maestros) : 0)
/** the next Maestro, not out yet: development builds list it, to see the
 * choice while there is only one */
const coming = developmentTools ? Math.max(...maestros.map((m) => m.number)) + 1 : undefined
const choice = maestros.length > 1 || !!coming

/** Goes on to the camera, Arrange or the reading, signing in first when
 * nobody is. */
function withReader(next: 'camera' | 'arrange' | 'read') {
  if (!reader) return
  if (reader.signedIn()) goOn(next)
  else state.value = { kind: 'sign-in', next }
}

function goOn(next: 'camera' | 'arrange' | 'read' | 'resume') {
  if (next === 'read') {
    read(maestro.value)
    state.value = { kind: 'reading', fresh: true }
    return
  }
  if (next === 'resume') {
    carryOn()
    state.value = { kind: 'reading' }
    return
  }
  checkAll()
  state.value = next === 'camera' ? { kind: 'camera' } : { kind: 'arrange' }
}

/** Signs in for the kept reading that waits for it (the card's Sign in),
 * then carries on. */
function signInToCarryOn() {
  state.value = { kind: 'sign-in', next: 'resume' }
  void signIn()
}

/** Not now: back to Arrange when it was for reading, else closed,
 * without the photos */
function notNow() {
  if (state.value.kind === 'sign-in' && state.value.next === 'read') state.value = { kind: 'arrange' }
  // a kept reading that waits for the sign-in keeps its photos
  else if (busy.value) close()
  else cancelPhotos()
}

/** Leaves for the sign-in page. Back in the app, the photos kept on the
 * device open in Arrange again, or the kept reading carries on. */
async function signIn() {
  if (!reader || state.value.kind !== 'sign-in') return
  const { next } = state.value
  try {
    await reader.signIn()
    if (reader.signedIn()) goOn(next)
  } catch {
    state.value = { kind: 'sign-in', next, failed: true }
  }
}

const isPdf = (f: File) =>
  f.type === 'application/pdf' || /\.pdf$/i.test(f.name)

/** Adds photos and PDFs (their pages drawn first) to the import, then goes
 * on to Arrange. Other files are left alone. */
async function addFiles(files: File[], pasted = false) {
  const pdfs = files.filter(isPdf)
  const images = files.filter(isPicture)
  if (!reader || (!pdfs.length && !images.length)) return
  const kind = state.value.kind
  if (!['idle', 'entry', 'arrange', 'camera', 'cant-open', 'cant-open-photos', 'failed'].includes(kind)) return
  // one reading at a time: Import says why it takes no photos now
  if (busy.value) {
    if (kind === 'idle') state.value = { kind: 'entry' }
    return
  }
  if (kind === 'idle') {
    removed.value?.done()
    asNew()
  }
  const good: File[] = []
  const names: string[] = []
  for (const image of images)
    if (await opens(image)) good.push(image)
    else names.push(image.name)
  addToPhotos(good, { pasted })
  for (const pdf of pdfs) if (!(await openPdf(pdf))) return
  if (names.length) {
    state.value = { kind: 'cant-open-photos', names }
    return
  }
  if (kind === 'arrange' && !pdfs.length) checkAll()
  else withReader('arrange')
}

/** Draws a PDF's pages into the import, showing "Opening PDF"; false when
 * it was cancelled or can't be opened. */
async function openPdf(file: File): Promise<boolean> {
  cancel?.abort()
  const signal = (cancel = new AbortController()).signal
  state.value = { kind: 'opening', file, page: 0, pages: 0 }
  try {
    await addPdf(
      file,
      (page, pages) => {
        if (!signal.aborted) state.value = { kind: 'opening', file, page, pages }
      },
      signal,
    )
    return !signal.aborted
  } catch {
    if (!signal.aborted) state.value = { kind: 'cant-open', file }
    return false
  }
}

/** Back to the photos kept, or closed when there are none. */
function backOrClose() {
  cancel?.abort()
  if (photos.value.length) withReader('arrange')
  else close()
}

function choosePhotos() {
  photoInput.value?.click()
}

function choosePdf() {
  pdfInput.value?.click()
}

/** the files an input was given */
function picked(e: Event) {
  const input = e.target as HTMLInputElement
  const files = [...(input.files ?? [])]
  // cleared so choosing the same file again still counts as a change
  input.value = ''
  return files
}

function onShot(blob: Blob) {
  const replace = state.value.kind === 'camera' ? state.value.replace : undefined
  addToPhotos([blob], { replace })
  checkAll()
}

function leaveCamera() {
  state.value = photos.value.length ? { kind: 'arrange' } : { kind: 'entry' }
}

function startReading() {
  if (photos.value.length) withReader('read')
}

/** Stop transcribing asks once when lines are read: they would be lost. */
const confirmStop = ref(false)
watch(
  () => state.value.kind,
  () => (confirmStop.value = false),
)
/** the lines transcribed so far */
const linesRead = computed(() =>
  job.value?.status === 'reading'
    ? (job.value.progress.seen ?? []).flatMap((p) => p.lines).filter((l) => l.done).length
    : 0,
)
function stopReading() {
  if (linesRead.value && !confirmStop.value) {
    confirmStop.value = true
    return
  }
  stop()
  state.value = { kind: 'arrange' }
}

/** The line under the reading's title. */
const readingLine = computed(() => {
  if (doneLine.value) return doneLine.value
  if (noRoom.value) return 'There’s no room to keep this reading on the device, so keep the app open until it’s done.'
  const waits = job.value?.status === 'reading' ? waitingLabel(job.value.progress) : ''
  if (waits) return `${waits}. It goes on by itself; you can close this.`
  const picked = job.value?.status === 'reading' ? job.value.pickedUp : undefined
  if (picked) return 'Maestro went on while the app was closed.'
  return 'Close this any time, or the whole app: Maestro goes on, and the Library shows where it is.'
})

/** "Maestro is busy with Transcribing 4 photos. Finish or remove it first." */
const busyLine = computed(() => {
  const source = sent.value?.source ?? waiting.value?.source
  return busy.value && source
    ? `Maestro is busy with Transcribing ${countLabel(source)}. Finish or remove it first.`
    : undefined
})

function backToPhotos() {
  stop()
  state.value = { kind: 'arrange' }
}

function cancelPhotos() {
  clearPhotos()
  state.value = { kind: 'idle' }
}

/** Open score: adds the score read to the library with its Score details
 * (an untitled one by its PDF's name or as "Untitled score", the key, time and tempo typed put
 * into the music) and its lines for the editor's To check, then opens it. */
const opening = ref(false)
async function openScore() {
  const current = job.value
  if (current?.status !== 'ready' || !sent.value || opening.value) return
  const { reading, maestro } = current
  const { names, pdfs } = sent.value.source
  const details = {
    title: shownDetail('title').trim() || pdfs[0]?.replace(/\.pdf$/i, '').trim() || 'Untitled score',
    composer: shownDetail('composer').trim(),
  }
  const musicxml = withTypedDetails(reading.musicxml, typed.value, readDetails.value)
  const file = new File([musicxml], 'photos.musicxml')
  capturePreview(barsOff(reading.musicxml), unsureLines(reading.lines))
  opening.value = true
  try {
    if (target.value) {
      const next = await look(file, { maestro })
      if (next)
        await compare(
          target.value.id,
          file,
          { ...next, transcription: transcriptionOf(reading, maestro, names) },
          true,
        )
      return
    }
    const piece = await importScore(
      adapters,
      { name: file.name, read: () => file.arrayBuffer() },
      { confirm: async () => details, source: { maestro } },
    )
    if (!piece) return
    await adapters.scores
      .saveTranscription(piece.id, transcriptionOf(reading, maestro, names))
      .catch((error: unknown) => console.warn('Could not keep what Maestro read', error))
    state.value = { kind: 'idle' }
    captureAdded(piece)
    ended('finished')
    clearPhotos()
    emit('imported', piece)
    emit('open', piece)
  } catch (error) {
    const failure = error instanceof ImportError ? error : new ImportError('not-saved')
    state.value = {
      kind: 'failed',
      file,
      reason: failure.reason,
      detail: failure.cause instanceof Error ? failure.cause.message : '',
      reading: true,
    }
  } finally {
    opening.value = false
  }
}

/** Reopens the reading where it is; a ready one opens its score. */
function openPhotos() {
  if (job.value?.status === 'ready') void openScore()
  else if (job.value) state.value = { kind: 'reading' }
}

// Ctrl/Cmd+V with an image (a pasted screenshot) or a PDF file, while
// Import shows its choice or Arrange, and on the Library page (where this
// view lives)
function onPaste(e: ClipboardEvent) {
  const files = [...(e.clipboardData?.files ?? [])].filter(
    (f) => isPicture(f) || isPdf(f),
  )
  if (!files.length || !['idle', 'entry', 'arrange'].includes(state.value.kind) || (busy.value && state.value.kind !== 'idle'))
    return
  e.preventDefault()
  void addFiles(files, true)
}
onMounted(() => window.addEventListener('paste', onPaste))
onBeforeUnmount(() => window.removeEventListener('paste', onPaste))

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
  /** the icon tile above the title (phone) or beside the text (desktop) */
  icon?: IconName
  warn?: boolean
  body?: string
  note?: string
  primary?: Action
  ghost?: Action
  /** a second ghost action (desktop only) */
  more?: Action
  /** the phone sheet reaches the top, with this in its header */
  full?: { back: string; run: () => void }
}

const step = computed<Step | undefined>(() => {
  const s = state.value
  const n = photos.value.length
  if (s.kind === 'entry') {
    const limit = reader ? LIMIT_NOTE : undefined
    return {
      title: fileTarget.value ? `Import ${fileTarget.value.title} again` : 'Import score',
      // the phone's sheet has no footer here
      ...(sheet.value ? { body: limit } : { note: limit, ghost: { label: 'Cancel', run: close } }),
    }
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
          body: 'Maestro, our AI model, reads your photos and PDFs on our server and deletes them once they’re read. Photos you’ve added wait here while you sign in.',
          primary: { label: 'Sign in', run: signIn },
          ghost: { label: 'Not now', run: notNow },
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
      body: `${s.file.name} is locked with a password or damaged. Nothing was added to your library.`,
      note: !sheet.value && n ? 'Your other photos are kept' : undefined,
      primary: { label: 'Choose another', run: rows.value ? choosePdf : choosePhotos },
      ghost: { label: 'Cancel', run: backOrClose },
    }
  if (s.kind === 'cant-open-photos') {
    const one = s.names.length === 1
    const them = one ? 'it' : 'them'
    return {
      title: one ? 'Can’t open this photo' : `Can’t open ${s.names.length} photos`,
      icon: 'triangle-alert',
      warn: true,
      body: `This browser can’t open ${s.names.join(', ')}. Save ${them} as JPEG, then choose ${them} again.`,
      note: !sheet.value && n ? 'Your other photos are kept' : undefined,
      primary: { label: 'Choose another', run: choosePhotos },
      ghost: { label: n ? `Go on without ${them}` : 'Cancel', run: backOrClose },
    }
  }
  if (s.kind === 'arrange') {
    const pages = photos.value.filter((p) => p.pdf)
    const read = photos.value.filter((p) => !leftOut(p))
    const readPages = read.filter((p) => p.pdf).length
    return {
      title: countLabel({ pages: pages.length, photos: n - pages.length }),
      note: arrangeNote(read.length),
      primary: {
        label: `Transcribe ${countLabel({ pages: readPages, photos: read.length - readPages })} with ${maestroName(maestro.value)}`,
        run: startReading,
        disabled: read.length === 0 || read.length > MOST_PHOTOS,
      },
      ghost: sheet.value ? undefined : { label: 'Cancel', run: cancelPhotos },
      full: { back: 'Cancel', run: cancelPhotos },
    }
  }
  if (s.kind === 'reading') {
    const j = job.value
    if (j?.status === 'no-music')
      return {
        title: sheet.value ? 'No music found in these photos' : 'No music found',
        icon: 'triangle-alert',
        warn: true,
        body: `${sheet.value ? 'Each photo needs at least one' : `None of the ${countLabel(sent.value!.source)} shows a`} whole line of printed music, all five staff lines from the clef to the barline. Nothing was added to your library.`,
        note: 'Your photos are kept',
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
        note: sheet.value ? undefined : 'Nothing was added to your library',
        primary: again ? { label: 'Try again', run: startReading } : back,
        ghost: again ? back : { label: 'Cancel', run: cancelPhotos },
      }
    }
    if (j?.status === 'ready')
      return {
        title: 'Ready',
        note: `${maestroName(j.maestro)} · your photos are deleted from our server`,
        primary: { label: target.value ? 'Compare' : 'Open score', run: () => void openScore(), ready: true },
        full: { back: 'Close', run: close },
      }
    // the title, typed or read, names the reading
    const named = target.value?.title ?? shownDetail('title').trim()
    const title = `Transcribing ${named || (sent.value ? countLabel(sent.value.source) : '')}`
    if (confirmStop.value) {
      const n = linesRead.value
      return {
        title,
        note: `Stop and lose the ${n === 1 ? 'line' : `${n} lines`} read so far? Your photos stay.`,
        ghost: { label: 'Stop transcribing', run: stopReading },
        primary: { label: 'Keep transcribing', run: () => (confirmStop.value = false) },
        full: { back: 'Close', run: close },
      }
    }
    return {
      title,
      note: `${maestroName(j?.maestro ?? maestro.value)} · photos are deleted once they’re read`,
      ghost: { label: 'Stop transcribing', run: stopReading },
      more: { label: 'Close', run: close },
      full: { back: 'Close', run: close },
    }
  }
  return undefined
})

const failure = computed(() => {
  if (state.value.kind !== 'failed') return undefined
  const { file, reason } = state.value
  const copy: Record<
    ImportFailure,
    { icon: IconName; title: string; body: string; action: string }
  > = {
    unreadable: {
      icon: 'triangle-alert',
      title: 'This file couldn’t be opened',
      body: `${file.name} looks damaged or incomplete, or it isn’t a MusicXML file. Nothing in your library was changed.`,
      action: 'Choose another file',
    },
    'storage-full': {
      icon: 'hard-drive',
      title: 'Not enough space on this device',
      body: `${file.name} needs ${fileSize(file.size)} and the device’s storage is full. Nothing in your library was changed.`,
      action: 'Try again',
    },
    'not-saved': {
      icon: 'triangle-alert',
      title: 'The score couldn’t be saved',
      body: `Something went wrong while saving ${file.name}. Nothing in your library was changed.`,
      action: 'Try again',
    },
  }
  return copy[reason]
})

function onFailureAction() {
  if (state.value.kind !== 'failed') return
  if (state.value.reading) void openScore()
  else if (state.value.reason === 'unreadable') chooseFile()
  else void importFile(state.value.file)
}

const sheetTitle = computed(() => {
  const s = state.value
  if (step.value) return step.value.title
  if (s.kind === 'working') return `Importing ${baseName(s.file.name)}`
  if (s.kind === 'preview') return 'Import score'
  return undefined
})
const fullSheet = computed(
  () =>
    state.value.kind === 'preview' ||
    (step.value?.full !== undefined),
)


defineExpose({
  choose,
  importAgain,
  choosePhotos,
  // dropped on the page, or opened with the app
  importFiles(files: File[]) {
    if (state.value.kind === 'idle') asNew()
    return importFiles(files)
  },
  openPhotos,
  signInToCarryOn,
})
</script>

<template>
  <CompareScores
    v-if="comparing"
    :title="comparing.piece.title"
    :comparison="comparing.comparison"
    :saving="replacing"
    :failed="replaceFailed"
    @replace="replace"
    @separate="addSeparately"
    @keep="keepOld"
    @close="comparing = undefined"
  />
  <!-- Choose files: any of them, or only MusicXML while a reading is kept -->
  <input
    ref="input"
    type="file"
    :accept="reader && !busy ? `${ACCEPT},${PRINTED}` : ACCEPT"
    multiple
    class="sr-only"
    tabindex="-1"
    aria-hidden="true"
    data-testid="import-input"
    @change="importFiles(picked($event))"
  />
  <!-- photos; on tablet and desktop PDFs too (Add photos) -->
  <input
    v-if="reader"
    ref="photoInput"
    type="file"
    :accept="sheet ? 'image/*' : PRINTED"
    multiple
    class="sr-only"
    tabindex="-1"
    aria-hidden="true"
    data-testid="photo-input"
    @change="addFiles(picked($event))"
  />
  <!-- Arrange's own Add a PDF on a phone: the photo picker can't show PDFs -->
  <input
    v-if="reader"
    ref="pdfInput"
    type="file"
    accept="application/pdf,.pdf"
    class="sr-only"
    tabindex="-1"
    aria-hidden="true"
    data-testid="pdf-input"
    @change="addFiles(picked($event))"
  />

  <PhotoCamera
    v-if="state.kind === 'camera'"
    :photos="photos"
    :retake="state.replace !== undefined"
    @shot="onShot"
    @done="state = { kind: 'arrange' }"
    @close="leaveCamera"
    @choose="choosePhotos"
  />

  <!-- phone: the state in a bottom sheet -->
  <BottomSheet
    v-if="sheet"
    v-model:open="open"
    :full="fullSheet"
    :title="sheetTitle"
    :cancel="step?.full?.back"
    @cancel="step?.full ? step.full.run() : close()"
  >
    <template v-if="step?.icon && !step.full" #lead>
      <span
        :class="[
          'mt-2 mb-3 grid size-10 place-items-center rounded-control',
          step.warn ? 'bg-warn-soft text-warn' : 'bg-accent-soft text-accent',
        ]"
      >
        <Icon :name="step.icon" :size="20" />
      </span>
    </template>

    <template v-if="step">
      <p
        v-if="step.body"
        :class="[step.full ? 'text-meta' : 'text-body', 'text-ink-2']"
        :role="step.warn ? 'alert' : undefined"
      >
        {{ step.body }}
      </p>
      <ImportEntry
        v-if="state.kind === 'entry'"
        touch
        :photos="!!reader"
        :busy="busyLine"
        class="mt-3 mb-2"
        @choose="chooseFile"
        @take="withReader('camera')"
      />
      <SampleScores
        v-if="state.kind === 'entry' && reader && sampleScores.length"
        :sheet="true"
        :disabled="!!busyLine"
        class="mt-3.5"
        @chosen="(files) => addFiles(files)"
      />
      <PdfOpening
        v-if="state.kind === 'opening'"
        :name="state.file.name"
        :page="state.page"
        :pages="state.pages"
      />
      <PhotoArrange
        v-else-if="state.kind === 'arrange'"
        sheet
        @retake="(id) => (state = { kind: 'camera', replace: id })"
        @take="state = { kind: 'camera' }"
        @choose="choosePhotos"
        @pdf="choosePdf"
      />
      <template v-else-if="state.kind === 'reading' && (job?.status === 'reading' || job?.status === 'ready')">
        <p class="text-meta text-ink-2">
          {{ readingLine }}
        </p>
        <ReadingProgress
          v-if="sent"
          :progress="job.progress"
          :photos="sent.photos"
          :source="sent.source"
          :steps="!!target || tab === 'progress'"
          :time-left="timeLeft"
          :fresh="state.fresh"
          sheet
          class="mt-3.5"
        >
          <SegmentedControl v-if="!target" v-model="tab" :items="TABS" aria-label="Transcribing" class="mt-3.5" />
        </ReadingProgress>
        <PieceDetailsFields
          v-if="sent && !target && tab === 'details'"
          v-model="typed"
          :read="readDetails"
          :source="sent.source"
          :reading="job.status === 'reading'"
          sheet
          class="mt-4"
        />
      </template>
      <div
        v-if="!step.full && (step.primary || step.ghost)"
        class="mt-[22px] flex flex-col gap-2.5"
      >
        <Button
          v-if="step.primary"
          size="touch"
          :label="step.primary.label"
          :disabled="step.primary.disabled"
          :loading="step.primary.ready && opening"
          :class="['w-full', step.primary.ready && 'ready']"
          @press="step.primary.run"
        />
        <Button
          v-if="step.ghost"
          kind="ghost"
          size="touch"
          :label="step.ghost.label"
          class="w-full"
          @press="step.ghost.run"
        />
      </div>
    </template>

    <template v-else-if="state.kind === 'preview'">
      <div class="flex items-center gap-3">
        <span
          class="grid size-10 shrink-0 place-items-center rounded-control bg-accent-soft text-accent"
        >
          <Icon name="file-text" :size="18" />
        </span>
        <span class="min-w-0 flex-1">
          <span class="block truncate text-body font-semibold text-ink">{{
            state.file.name
          }}</span>
          <span class="block text-meta text-ink-2">{{ fileLabel(state.file.name, state.file.size) }}</span>
        </span>
      </div>
      <PreviewSteps class="mt-2.5 text-meta" />
      <figure
        class="paper mt-3.5 rounded-control border border-hair bg-thumb px-2 pt-1 pb-2"
      >
        <!-- eslint-disable-next-line vue/no-v-html -- SVG engraved by Verovio from the learner's own file -->
        <div
          :class="[
            'flex justify-center-safe text-note [&_.staff>path]:stroke-staff! [&_svg]:h-full [&_svg]:w-auto [&_svg]:max-w-full [&_svg]:fill-current [&_svg]:text-note',
            'h-[113px]',
          ]"
          aria-hidden="true"
          v-html="state.svg"
        />
        <figcaption class="mt-1.5 px-1 text-label font-normal text-ink-2">
          First system · measures 1–4
        </figcaption>
      </figure>
      <label class="mt-4 block text-meta font-semibold text-ink-2">
        Title
        <input
          v-model="state.details.title"
          class="mt-1.5 block h-11 w-full rounded-control border border-hair-strong bg-card px-3 text-title font-medium text-ink outline-none placeholder:font-normal placeholder:text-ink-2 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-accent"
        />
      </label>
      <label class="mt-3 block text-meta font-semibold text-ink-2">
        Composer
        <input
          v-model="state.details.composer"
          class="mt-1.5 block h-11 w-full rounded-control border border-hair-strong bg-card px-3 text-title font-medium text-ink outline-none placeholder:font-normal placeholder:text-ink-2 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-accent"
        />
      </label>
      <dl
        class="mt-4 mb-4 grid grid-cols-2 overflow-hidden rounded-control border border-hair"
      >
        <div
          v-for="(fact, i) in facts"
          :key="fact.term"
          :class="[
            'flex min-h-14 min-w-0 flex-col justify-center px-3.5 py-2',
            i % 2 === 1 && 'border-l border-hair',
            i > 1 && 'border-t border-hair',
          ]"
        >
          <dt class="text-meta text-ink-2">{{ fact.term }}</dt>
          <dd class="text-body leading-5 font-semibold text-ink">
            {{ fact.value
            }}<span v-if="fact.more" class="font-normal text-ink-2">
              {{ ` ${fact.more}` }}</span
            >
          </dd>
        </div>
      </dl>
    </template>
    <template v-else-if="state.kind === 'working'">
      <p class="-mt-1.5 mb-4 text-body text-ink-2">
        Long scores take a few seconds.
      </p>
      <ImportSteps :step="state.step" :file-name="state.file.name" />
      <Button
        kind="ghost"
        size="touch"
        label="Cancel"
        class="mt-5 w-full"
        @press="close"
      />
    </template>
    <div v-else-if="state.kind === 'failed' && failure" role="alert">
      <div class="flex items-center gap-3">
        <span
          class="grid size-9 shrink-0 place-items-center rounded-control bg-warn-soft text-warn"
        >
          <Icon :name="failure.icon" :size="18" />
        </span>
        <h2 class="text-[19px] leading-tight font-bold tracking-[-0.015em]">
          {{ failure.title }}
        </h2>
      </div>
      <p class="mt-3 text-body text-ink-2">{{ failure.body }}</p>
      <p v-if="state.reason === 'unreadable'" class="mt-3 text-body">
        Export it again from your notation app as MusicXML, then import it
        again.
      </p>
      <p v-else-if="state.reason === 'storage-full'" class="mt-3 text-body">
        Free up space on this device, then try again.
      </p>
      <Button
        size="touch"
        :label="failure.action"
        class="mt-5 w-full"
        @press="onFailureAction"
      />
    </div>

    <template v-if="step?.full" #footer>
      <MaestroPicker
        v-if="state.kind === 'arrange' && choice"
        v-model="maestro"
        :maestros="maestros"
        :coming="coming"
        sheet
        class="mb-3"
      />
      <p v-if="step.note" class="text-center text-meta text-ink-2">
        {{ step.note }}
      </p>
      <Button
        v-if="step.primary"
        size="touch"
        :label="step.primary.label"
        :disabled="step.primary.disabled"
        :loading="step.primary.ready && opening"
        :class="['mt-2.5 w-full', step.primary.ready && 'ready']"
        @press="step.primary.run"
      />
      <Button
        v-if="step.ghost"
        kind="ghost"
        size="touch"
        :label="step.ghost.label"
        class="mt-2.5 w-full"
        @press="step.ghost.run"
      />
    </template>
    <template v-else-if="state.kind === 'preview'" #footer>
      <Button
        size="touch"
        label="Add to library"
        class="w-full"
        @press="add"
      />
    </template>
  </BottomSheet>

  <!-- tablet and desktop: the state in the import dialog -->
  <Dialog
    v-else
    v-model:open="open"
    :title="sheetTitle ?? 'Import score'"
    :stay="holding || state.kind === 'working' || state.kind === 'preview'"
  >
    <template v-if="step">
      <div
        v-if="step.body"
        :class="['flex items-start gap-3', step.icon && 'mt-1']"
        :role="step.warn ? 'alert' : undefined"
      >
        <span
          v-if="step.icon"
          :class="[
            'grid size-8 shrink-0 place-items-center rounded-control',
            step.warn ? 'bg-warn-soft text-warn' : 'bg-accent-soft text-accent',
          ]"
        >
          <Icon :name="step.icon" :size="18" />
        </span>
        <p class="text-body leading-normal text-ink-2">{{ step.body }}</p>
      </div>
      <ImportEntry
        v-if="state.kind === 'entry'"
        :touch="coarse"
        :photos="!!reader"
        :busy="busyLine"
        @choose="chooseFile"
        @take="withReader('camera')"
        @dropped="importFiles"
      />
      <SampleScores
        v-if="state.kind === 'entry' && reader && sampleScores.length"
        :sheet="coarse"
        :disabled="!!busyLine"
        class="mt-3.5"
        @chosen="(files) => addFiles(files)"
      />
      <PdfOpening
        v-if="state.kind === 'opening'"
        :name="state.file.name"
        :page="state.page"
        :pages="state.pages"
      />
      <template v-else-if="state.kind === 'arrange'">
        <PhotoArrange :sheet="false" @choose="choosePhotos" />
        <MaestroPicker
          v-if="choice"
          v-model="maestro"
          :maestros="maestros"
          :coming="coming"
          :sheet="false"
          class="mt-5"
        />
      </template>
      <template v-else-if="state.kind === 'reading' && (job?.status === 'reading' || job?.status === 'ready')">
        <p class="text-control text-ink-2">
          {{ readingLine }}
        </p>
        <ReadingProgress
          v-if="sent"
          :progress="job.progress"
          :photos="sent.photos"
          :source="sent.source"
          :steps="!!target || tab === 'progress'"
          :time-left="timeLeft"
          :fresh="state.fresh"
          :sheet="false"
          class="mt-4"
        >
          <SegmentedControl v-if="!target" v-model="tab" :items="TABS" aria-label="Transcribing" class="mt-4" />
        </ReadingProgress>
        <PieceDetailsFields
          v-if="sent && !target && tab === 'details'"
          v-model="typed"
          :read="readDetails"
          :source="sent.source"
          :reading="job.status === 'reading'"
          :sheet="false"
          class="mt-4"
        />
      </template>
    </template>

    <template v-else-if="state.kind !== 'idle'">
      <div
        class="flex flex-wrap items-center gap-3 rounded-control border border-hair p-3"
      >
        <span
          :class="[
            'grid size-9 shrink-0 place-items-center rounded-control',
            failure
              ? 'bg-warn-soft text-warn'
              : state.kind === 'preview'
                ? 'bg-accent-soft text-accent'
                : 'bg-thumb text-ink-2',
          ]"
        >
          <Icon
            :name="
              failure
                ? failure.icon
                : state.kind === 'preview'
                  ? 'file-text'
                  : 'file-text'
            "
            :size="18"
          />
        </span>
        <span v-if="'file' in state" class="min-w-0 flex-1">
          <span class="block truncate font-semibold text-ink">{{
            state.file.name
          }}</span>
          <span class="block text-meta text-ink-2">{{
            state.kind === 'failed' && state.reason === 'unreadable'
              ? `${fileSize(state.file.size)} · couldn’t be read`
              : fileLabel(state.file.name, state.file.size)
          }}</span>
        </span>
        <PreviewSteps
          v-if="state.kind === 'preview'"
          class="shrink-0 text-control"
        />
      </div>

      <template v-if="state.kind === 'preview'">
        <figure
          class="paper mt-4 rounded-control border border-hair bg-thumb px-4 pt-3 pb-2.5"
        >
          <!-- eslint-disable-next-line vue/no-v-html -- SVG engraved by Verovio from the learner's own file -->
          <div
            class="flex h-[170px] justify-center-safe text-note [&_.staff>path]:stroke-staff! [&_svg]:h-full [&_svg]:w-auto [&_svg]:max-w-full [&_svg]:fill-current [&_svg]:text-note"
            aria-hidden="true"
            v-html="state.svg"
          />
          <figcaption class="mt-2 text-label font-normal text-ink-2">
            First system · measures 1–4
          </figcaption>
        </figure>
        <div class="mt-4 grid gap-3 @min-[440px]/dialog:grid-cols-2">
          <label class="text-meta font-semibold text-ink-2">
            Title
            <input
              v-model="state.details.title"
              class="mt-1.5 block h-10 w-full rounded-control pointer-coarse:h-[44px] border border-hair-strong bg-card px-3 text-body font-medium text-ink outline-none placeholder:font-normal placeholder:text-ink-2 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-accent"
            />
          </label>
          <label class="text-meta font-semibold text-ink-2">
            Composer
            <input
              v-model="state.details.composer"
                  class="mt-1.5 block h-10 w-full rounded-control pointer-coarse:h-[44px] border border-hair-strong bg-card px-3 text-body font-medium text-ink outline-none placeholder:font-normal placeholder:text-ink-2 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-accent"
            />
          </label>
        </div>
        <dl
          class="mt-4 grid grid-cols-2 rounded-control border border-hair @min-[440px]/dialog:auto-cols-fr @min-[440px]/dialog:grid-flow-col @min-[440px]/dialog:grid-cols-none @min-[440px]/dialog:divide-x @min-[440px]/dialog:divide-hair"
        >
          <div
            v-for="fact in facts"
            :key="fact.term"
            class="flex min-w-0 flex-col-reverse justify-end px-3.5 py-2.5"
          >
            <dd class="text-body font-semibold text-ink">
              {{ fact.value
              }}<span v-if="fact.more" class="font-normal text-ink-2">
                {{ ` ${fact.more}` }}</span
              ><span v-if="fact.beat" class="font-normal text-ink-2"
                >{{ fact.value ? ' · ' : '' }}<BeatUnit
                  :quarters="fact.beat.quarters"
                />
                = {{ fact.beat.bpm }}</span
              >
            </dd>
            <dt class="text-meta text-ink-2">{{ fact.term }}</dt>
          </div>
        </dl>
      </template>

      <ImportSteps
        v-if="state.kind === 'working'"
        :step="state.step"
        :file-name="state.file.name"
        class="mt-4"
      />

      <div
        v-else-if="state.kind === 'failed' && failure"
        class="mt-5"
        role="alert"
      >
        <h3 class="text-title font-bold">{{ failure.title }}</h3>
        <p class="mt-1.5 text-ink-2">{{ failure.body }}</p>
        <template v-if="state.reason === 'unreadable'">
          <ol class="mt-3 flex flex-col gap-2.5">
            <li class="flex items-start justify-between gap-4">
              <span
                >In your notation app, choose <b>Export</b>, then
                <b>MusicXML</b> (.musicxml or .mxl).</span
              >
              <span
                class="grid size-[22px] shrink-0 place-items-center rounded-full bg-accent-soft text-label text-accent"
                >1</span
              >
            </li>
            <li class="flex items-start justify-between gap-4">
              <span
                >Import the new file here. If it still fails, try the
                uncompressed <b>.musicxml</b> option in the export dialog.</span
              >
              <span
                class="grid size-[22px] shrink-0 place-items-center rounded-full bg-accent-soft text-label text-accent"
                >2</span
              >
            </li>
          </ol>
          <p v-if="!reader" class="mt-4 rounded-control bg-thumb px-4 py-3">
            <b>Have a PDF or a photo?</b> Those can’t be imported. Open it in a
            notation app that can read sheet music, then export MusicXML from
            there.
          </p>
        </template>
        <p v-else-if="state.reason === 'storage-full'" class="mt-3">
          Free up space on this device, then try again.
        </p>
        <details v-if="state.detail" class="mt-4 text-meta text-ink-2">
          <summary class="cursor-pointer font-semibold">
            Technical details
          </summary>
          <p class="mt-1.5 break-words">{{ state.detail }}</p>
        </details>
      </div>
    </template>

    <template #footer>
      <template v-if="step">
        <p
          v-if="step.note"
          class="mr-auto flex items-center gap-1.5 text-meta text-ink-2"
        >
          <Icon
            v-if="state.kind === 'entry'"
            name="lock-keyhole"
            :size="14"
          />{{ step.note }}
        </p>
        <Button
          v-if="step.ghost"
          class="pointer-coarse:h-11"
          kind="ghost"
          :label="step.ghost.label"
          :class="!step.note && 'ml-auto'"
          @press="step.ghost.run"
        />
        <Button
          v-if="step.more"
          class="pointer-coarse:h-11"
          kind="ghost"
          :label="step.more.label"
          @press="step.more.run"
        />
        <Button
          v-if="step.primary"
          class="pointer-coarse:h-11"
          :label="step.primary.label"
          :disabled="step.primary.disabled"
          :loading="step.primary.ready && opening"
          :class="step.primary.ready && 'ready'"
          @press="step.primary.run"
        />
      </template>
      <template v-else>
        <p v-if="state.kind !== 'preview'" class="mr-auto text-meta text-ink-2">
          {{
            state.kind === 'working'
              ? 'Long scores take a few seconds'
              : 'Supported: .mxl, .musicxml, .xml'
          }}
        </p>
        <Button
          kind="ghost"
          label="Cancel"
          class="pointer-coarse:h-11"
          @press="close"
        />
        <Button
          v-if="state.kind === 'preview'"
          class="pointer-coarse:h-11"
          label="Add to library"
          @press="add"
        />
        <Button
          v-else-if="state.kind === 'working'"
          class="pointer-coarse:h-11"
          label="Importing…"
          loading
        />
        <Button
          v-else-if="failure"
          class="pointer-coarse:h-11"
          :label="failure.action"
          @press="onFailureAction"
        />
      </template>
    </template>
  </Dialog>
</template>

<style scoped>
/* Open score at Ready: a pop as it arrives, then a soft accent ring every 4 s
   until it is pressed */
.ready {
  animation:
    ready-pop 350ms cubic-bezier(0.2, 0.8, 0.2, 1),
    ready-ring 4s ease-out 150ms infinite;
}
@keyframes ready-pop {
  from {
    transform: scale(0.92);
  }
}
@keyframes ready-ring {
  0% {
    box-shadow: 0 0 0 0 color-mix(in srgb, var(--accent) 45%, transparent);
  }
  25%,
  100% {
    box-shadow: 0 0 0 14px color-mix(in srgb, var(--accent) 0%, transparent);
  }
}
</style>
