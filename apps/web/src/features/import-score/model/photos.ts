// The photos being imported and their reading, kept at app level rather
// than in the import view: reading carries on while the learner closes the
// view and uses the app, and the Library and the navigation follow it.
// From its start the reading is also kept on the device (the ReadingStore:
// its photos, Maestro, Piece details, progress and each finished line), and
// on the next app start it carries on by itself from where it was; one is
// kept at a time (DESIGN.md, Import from photos › Kept across a refresh or a
// restart).
import { computed, ref, shallowRef, toRaw, watch } from 'vue'
import {
  DETAIL_FIELDS,
  entryName,
  keptProgress,
  leftOut,
  NoRoom,
  pdfDetails,
  pdfsOf,
  readSource,
  photoReadingJob,
  type DetailValues,
  type CountUsage,
  type ImportDraft,
  type FinishedLine,
  type KeptReading,
  type LoadedReading,
  type PdfText,
  type ReadDetails,
  type PdfRenderer,
  type PhotoCheck,
  type PhotoJob,
  type PhotoReader,
  type PhotoReadingJob,
  type ReadingStore,
  type ReadSource,
} from '@piano-staff/core'
import { useAdapters } from '@/shared/adapters'
import { developmentTools } from '@/shared/lib/development-tools'
import { captureOn } from './capture-switch'

/** A PDF whose pages are in the import. */
export interface PdfFile {
  id: number
  name: string
  file: Blob
  pages: number
  /** the size its pages were drawn at, in pixels */
  width: number
  height: number
  /** when drawing its pages began and ended (epoch ms) */
  opened: [number, number]
  /** its first page's printed text, when it has a text layer */
  text?: PdfText[]
}

/** An entry of the import: a photo, or a page of a PDF drawn as an image. */
export interface Photo {
  id: number
  blob: Blob
  /** object URL for the thumbnail */
  url: string
  /** "Pasted screenshot", "Pasted screenshot 2"; other photos are named by
   * their place among the photos ("Photo 3") */
  pasted?: string
  /** a page's PDF and its 1-based page number */
  pdf?: PdfFile
  page?: number
  /** the learner put a page left out back in */
  included?: boolean
  /** the reader's look at the photo; undefined while it looks */
  check?: PhotoCheck
  /** when the look began and ended (epoch ms), for the development captures */
  checked?: [number, number]
}

type Capture = typeof import('virtual:import-capture')
let capture: Promise<Capture> | undefined
/** Development builds with the capture switch on: hands the import's events
 * to the capture module (loaded on first use; README, Photo import captures). */
function toCapture(use: (c: Capture) => void) {
  if (developmentTools && captureOn()) {
    capture ??= import('virtual:import-capture')
    capture.then(use).catch(() => {})
  }
}

/** Where the dev server saves captures; empty when there is none. */
export async function captureFolder(): Promise<string> {
  if (!developmentTools) return ''
  capture ??= import('virtual:import-capture')
  return (await capture).folder().catch(() => '')
}

/** The paste shortcut as the keyboard's platform writes it. */
export const PASTE_KEY = /Mac|iPhone|iPad/.test(navigator.platform)
  ? '⌘V'
  : 'Ctrl+V'

// the entries in reading order: each PDF's pages, then the photos
const photos = ref<Photo[]>([])
const job = shallowRef<PhotoJob>()
/** what the reading in `job` was given */
const sent = shallowRef<{ source: ReadSource; photos: Photo[] }>()
/** when the reading in `job` began, began transcribing notes in this
 * session, and ended (epoch ms), for the time left and the time it took;
 * `before`: the lines kept from before it was picked up */
const times = shallowRef<{ start: number; notes?: number; end?: number; before?: number }>({ start: 0 })
/** the piece's details as read from the PDF's text and by the reader */
const readDetails = shallowRef<ReadDetails>({})
/** what the learner typed in the details, by field; a field not typed in
 * is absent, so what is read can still fill it */
const typed = ref<DetailValues>({})
/** the details read from the first PDF's first page, when it is read */
let fromPdf: ReadDetails = {}
let reading: PhotoReadingJob | undefined
let reader: PhotoReader | undefined
let renderer: PdfRenderer | undefined
let count: CountUsage | undefined
let ids = 0
let pastes = 0

/** A kept reading that can't carry on by itself: its photos were cleared
 * from the device, or nobody is signed in. */
export interface Waiting {
  why: 'photos-gone' | 'signed-out'
  source: ReadSource
  /** the lines it kept */
  lines: number
}
const waiting = shallowRef<Waiting>()
/** a waiting reading just removed, until its Undo times out */
const removed = shallowRef<{ source: ReadSource; undo: () => void; done: () => void }>()
/** the device had no room to keep the reading in `job` */
const noRoom = ref(false)
/** a reading is kept, running, paused, waiting or ready to open: Import
 * takes no photos until it is finished or removed */
const busy = computed(() => !!job.value || !!waiting.value)
let store: ReadingStore | undefined
let draft: ImportDraft | undefined
/** the import window shows photos not transcribed yet, or did when its page
 * was left or reloaded: it opens again with them */
const importOpen = ref(false)
/** the piece whose score the photos are imported again for, by id */
const again = ref<string>()
/** the reading in `job` is kept on the device */
let keeping = false
/** its finished lines, and the step last kept */
let finished: FinishedLine[] = []
let keptStep: string | undefined
/** the kept reading waiting for someone to sign in */
let held: LoadedReading | undefined
// the store's calls run one after another, in the order they were made
let queue: Promise<unknown> = Promise.resolve()
function chain(work: () => Promise<unknown>) {
  queue = queue.then(work).catch((error: unknown) => console.warn('Could not keep the reading', error))
}
const elapsed = () => Date.now() - times.value.start

/** Forgets the kept reading. */
function forget() {
  finished = []
  keptStep = undefined
  chain(async () => {
    keeping = false
    await store?.remove()
  })
}

/** Keeps what the reading reported: the progress at each step and each
 * finished line, the finished reading. */
function keepUp(current: PhotoJob | undefined) {
  if (!current) return forget()
  if (current.status === 'no-music' || current.status === 'failed') {
    forget()
    // its photos wait in the import again, also after a reload
    return chain(async () => {
      if (!photos.value.length) return
      await keepPhotos()
      await draft?.setOpen(true)
    })
  }
  const details = readDetails.value
  if (current.status === 'ready') {
    const changes = { reading: current.reading, progress: current.progress, details, elapsed: elapsed() }
    return chain(async () => keeping && (await store?.update(changes)))
  }
  if (current.pickedUp?.loading) return
  const { progress } = current
  if (progress.finished) finished = [...finished, progress.finished]
  else if (progress.step === keptStep) return
  keptStep = progress.step
  const changes = {
    progress: keptProgress(progress),
    lines: finished,
    details,
    elapsed: elapsed(),
  }
  chain(async () => keeping && (await store?.update(changes)))
}

const keepPhotos = () =>
  draft?.keep(
    photos.value.map(({ blob, pasted, pdf, page, included }) => ({ blob, pasted, pdf: toRaw(pdf), page, included })),
    again.value,
  )

// the photos and pages not transcribed yet are kept on the device, until
// they are cleared or the reading that has them is kept instead
watch(
  () => [busy.value, again.value, ...photos.value.flatMap((p) => [p.id, p.included])],
  () =>
    chain(async () => {
      if (!photos.value.length || (busy.value && keeping)) return draft?.remove()
      if (busy.value) return
      await keepPhotos()
      await draft?.setOpen(importOpen.value)
    }),
)
watch(importOpen, (open) => chain(async () => photos.value.length && !busy.value && draft?.setOpen(open)))

/** Puts the photos kept from before a reload back in the import. */
async function pickUpDraft() {
  const kept = await draft?.load().catch(() => undefined)
  if (!kept || photos.value.length) return
  // their numbers start again, apart from the new ones
  const pdfs = new Map(kept.pages.flatMap((p) => (p.pdf ? [[p.pdf, { ...p.pdf, id: ++ids }] as const] : [])))
  photos.value = kept.pages.map((p) => ({
    ...p,
    id: ++ids,
    url: URL.createObjectURL(p.blob),
    pdf: p.pdf && pdfs.get(p.pdf),
  }))
  pastes = kept.pages.filter((p) => p.pasted).length
  importOpen.value = kept.open
  again.value = kept.again
}

// what the learner types in Piece details is kept as they type
watch(
  typed,
  (values) => {
    const changes = { typed: { ...values } }
    chain(async () => keeping && (await store?.update(changes)))
  },
  { deep: true },
)

/** "Page 2 of 6", "Pasted screenshot", "Photo 3" */
export const photoName = (photo: Photo, list = photos.value) => entryName(photo, list)

export { pdfsOf }

const looking = new Set<number>()
function check(photo: Photo) {
  if (!reader || photo.check || looking.has(photo.id)) return
  looking.add(photo.id)
  const start = Date.now()
  reader
    .check(photo.blob)
    .then((result) => {
      const found = photos.value.find((p) => p.id === photo.id)
      if (found) {
        found.check = result
        found.checked = [start, Date.now()]
      }
    })
    .catch(() => {})
    .finally(() => looking.delete(photo.id))
}

/** Adds photos at the end, or puts one in place of the photo `replace`. */
function add(blobs: Blob[], options: { pasted?: boolean; replace?: number } = {}) {
  const added = blobs.map(
    (blob): Photo => ({
      id: ++ids,
      blob,
      url: URL.createObjectURL(blob),
      pasted: options.pasted
        ? `Pasted screenshot${++pastes > 1 ? ` ${pastes}` : ''}`
        : undefined,
    }),
  )
  const at = photos.value.findIndex((p) => p.id === options.replace)
  if (at >= 0) {
    URL.revokeObjectURL(photos.value[at]!.url)
    photos.value.splice(at, 1, ...added)
  } else photos.value.push(...added)
}

/** Draws a PDF's pages and adds them after the other PDFs' pages, before
 * the photos. Rejects with CantOpenPdf, or when aborted. */
async function addPdf(
  file: File,
  onPage: (page: number, pages: number) => void,
  signal: AbortSignal,
) {
  if (!renderer) return
  const start = Date.now()
  const pages = await renderer.open(file, onPage, signal)
  signal.throwIfAborted()
  const pdf: PdfFile = {
    id: ++ids,
    name: file.name,
    file,
    pages: pages.length,
    width: pages[0]?.width ?? 0,
    height: pages[0]?.height ?? 0,
    opened: [start, Date.now()],
    ...(pages[0]?.text ? { text: pages[0].text } : {}),
  }
  const at = photos.value.findIndex((p) => !p.pdf)
  photos.value.splice(
    at < 0 ? photos.value.length : at,
    0,
    ...pages.map((p, i): Photo => ({
      id: ++ids,
      blob: p.image,
      url: URL.createObjectURL(p.image),
      pdf,
      page: i + 1,
    })),
  )
}

function remove(id: number) {
  const at = photos.value.findIndex((p) => p.id === id)
  if (at < 0) return
  URL.revokeObjectURL(photos.value[at]!.url)
  photos.value.splice(at, 1)
}

/** Removes every page of a PDF. */
function removePdf(pdf: PdfFile) {
  for (const p of photos.value.filter((p) => p.pdf === pdf)) remove(p.id)
}

/** Puts a page left out back into the reading. */
function include(id: number) {
  const photo = photos.value.find((p) => p.id === id)
  if (photo) photo.included = true
}

/** Moves an entry to another place within its group: its PDF's pages, or
 * the photos. */
function move(id: number, to: number) {
  const at = photos.value.findIndex((p) => p.id === id)
  if (at < 0) return
  const group = photos.value.flatMap((p, i) => (p.pdf === photos.value[at]!.pdf ? [i] : []))
  const target = Math.max(group[0]!, Math.min(group.at(-1)!, to))
  if (at === target) return
  const [photo] = photos.value.splice(at, 1)
  photos.value.splice(target, 0, photo!)
}

/** What the photos being read are, for counting imports: a PDF, a screenshot
 * or photos; until the import ends. */
let kind: string | undefined
function began(list: Photo[]) {
  kind = list.some((p) => p.pdf) ? 'pdf' : list.some((p) => p.pasted) ? 'screenshot' : 'photo'
}
/** Counts how the import of photos ended, once. */
export function ended(how: 'finished' | 'failed' | 'cancelled') {
  if (kind) count?.(`import-${how}`, kind)
  kind = undefined
}

/** Stops the reading; a reading not added to the library ends here. */
function stopReading() {
  const status = job.value?.status
  if (status === 'reading') toCapture((c) => c.ended('stopped'))
  else if (status === 'ready') toCapture((c) => c.ended('cancelled'))
  ended('cancelled')
  reading?.stop()
}

/** Starts reading the photos and the pages not left out, as they are now,
 * with a Maestro. */
function startReading(maestro: number) {
  const all = photos.value
  const pdfs = pdfsOf(all)
  const { read: list, source } = readSource(all)
  sent.value = { photos: list, source }
  began(list)
  count?.('import-started', kind)
  toCapture((c) =>
    c.began(
      list.map((p) => ({
        name: photoName(p, all),
        blob: p.blob,
        check: p.check,
        checked: p.checked,
        ...(p.pdf ? { pdf: pdfs.indexOf(p.pdf) + 1, page: p.page } : {}),
      })),
      pdfs.map((pdf) => ({
        name: pdf.name,
        file: pdf.file,
        width: pdf.width,
        height: pdf.height,
        opened: pdf.opened,
        pages: all
          .filter((p) => p.pdf === pdf)
          .map((p) => ({
            page: p.page!,
            image: p.blob,
            leftOut: leftOut(p),
            included: !!p.included,
            check: p.check,
          })),
      })),
    ),
  )
  const first = list.findIndex((p) => p.page === 1 && p.pdf?.text)
  const printed = first < 0 ? {} : pdfDetails(list[first]!.pdf!.text!, list[first]!.pdf!.width, list[first]!.pdf!.height)
  fromPdf = Object.fromEntries(
    Object.entries(printed).map(([field, value]) => [field, { state: 'read', value, photo: first + 1 }]),
  )
  // every detail waits for Maestro until the reader's first report says what it reads
  readDetails.value = {
    ...Object.fromEntries(DETAIL_FIELDS.map((field) => [field, { state: 'reading' as const, photo: 1 }])),
    ...fromPdf,
  }
  times.value = { start: Date.now() }
  finished = []
  keptStep = undefined
  noRoom.value = false
  const kept: KeptReading = {
    photos: list.map((p) => ({
      image: p.blob,
      ...(p.pasted ? { pasted: p.pasted } : {}),
      ...(p.pdf ? { pdf: { name: p.pdf.name, pages: p.pdf.pages, page: p.page! } } : {}),
    })),
    maestro,
    source: sent.value.source,
    typed: { ...typed.value },
    details: fromPdf,
    progress: { step: 'photos', share: 0, lines: 0 },
    lines: [],
    elapsed: 0,
    ...(again.value && { again: again.value }),
  }
  chain(async () => {
    keeping = false
    try {
      await store?.keep(kept)
      keeping = !!store
    } catch (error) {
      // it still runs, as long as the app stays open
      if (error instanceof NoRoom) noRoom.value = true
      else throw error
    }
  })
  reading?.start(
    list.map((p) => p.blob),
    maestro,
  )
}

/** Carries on with a kept reading, from where it was. */
function carryOn(kept: LoadedReading) {
  waiting.value = undefined
  held = undefined
  finished = kept.lines
  keptStep = kept.progress.step
  times.value = { start: Date.now() - kept.elapsed }
  reading?.start(
    sent.value!.photos.map((p) => p.blob),
    kept.maestro,
    { progress: kept.progress, lines: kept.lines },
  )
}

/** Picks up the reading kept on the device, once per app start: it carries
 * on by itself, waits to be opened, or waits for its photos or a sign-in. */
async function pickUp() {
  if (!store || !reading || job.value) return
  const kept = await store.load().catch(() => undefined)
  if (job.value) return
  if (!kept) return pickUpDraft()
  const of = { source: kept.source, lines: kept.lines.length }
  typed.value = kept.typed
  again.value = kept.again
  if (!kept.photos) {
    waiting.value = { why: 'photos-gone', ...of }
    return
  }
  const pdfs = new Map<string, PdfFile>()
  photos.value = kept.photos.map((k): Photo => {
    const pdf = k.pdf && (pdfs.get(k.pdf.name) ?? { id: ++ids, name: k.pdf.name, file: new Blob(), pages: k.pdf.pages, width: 0, height: 0, opened: [0, 0] })
    if (pdf) pdfs.set(pdf.name, pdf)
    return {
      id: ++ids,
      blob: k.image,
      url: URL.createObjectURL(k.image),
      ...(k.pasted ? { pasted: k.pasted } : {}),
      ...(pdf ? { pdf, page: k.pdf!.page } : {}),
    }
  })
  pastes = kept.photos.filter((k) => k.pasted).length
  sent.value = { photos: [...photos.value], source: kept.source }
  began(photos.value)
  fromPdf = kept.details
  readDetails.value = kept.details
  keeping = true
  if (kept.reading) {
    times.value = { start: Date.now() - kept.elapsed, end: Date.now() }
    reading.restore(kept.photos.length, kept.maestro, kept.reading, kept.progress)
    return
  }
  if (reader?.signedIn()) return carryOn(kept)
  held = kept
  waiting.value = { why: 'signed-out', ...of }
}

/** Carries on with the reading that waited for a sign-in. */
function carryOnWaiting() {
  if (held) carryOn(held)
}

/** Removes the waiting reading, with Undo until `done` (the toast's 4 s). */
function removeWaiting() {
  const was = waiting.value
  if (!was) return
  waiting.value = undefined
  removed.value = {
    source: was.source,
    undo: () => {
      removed.value = undefined
      waiting.value = was
    },
    done: () => {
      ended('cancelled')
      removed.value = undefined
      held = undefined
      for (const p of photos.value) URL.revokeObjectURL(p.url)
      photos.value = []
      again.value = undefined
      typed.value = {}
      forget()
    },
  }
}

/** Gives up the reading whose photos were cleared, keeping the Piece
 * details for the photos chosen next. */
function chooseAgain() {
  waiting.value = undefined
  forget()
}

/** Forgets the photos (and any reading of them, and the details typed;
 * details carried over from a reading whose photos were cleared stay for
 * the photos chosen next). */
function clear() {
  stopReading()
  if (photos.value.length) typed.value = {}
  for (const p of photos.value) URL.revokeObjectURL(p.url)
  photos.value = []
  pastes = 0
  again.value = undefined
}

/** Has the reader look at every photo it hasn't seen yet; called once the
 * reader is ready. */
function checkAll() {
  for (const photo of photos.value) check(photo)
}

/** The photo import, shared by every view that shows it. Undefined reader
 * when the build has none. */
export function usePhotoImport() {
  const { photoReader, pdfRenderer, readings, importDraft, countUsage } = useAdapters()
  renderer = pdfRenderer
  count = countUsage
  if (photoReader && !reading) {
    reader = photoReader
    store = readings
    draft = importDraft
    reading = photoReadingJob(photoReader)
    reading.subscribe((current) => {
      job.value = current
      // what the reader reads goes over what the PDF's text gave
      if (current?.status === 'reading' && current.progress.details)
        readDetails.value = {
          ...fromPdf,
          ...Object.fromEntries(Object.entries(current.progress.details).filter(([, d]) => d)),
        }
      const t = times.value
      if (current?.status === 'reading' && current.progress.step === 'notes' && !t.notes && !current.pickedUp?.loading)
        times.value = {
          ...t,
          notes: Date.now(),
          before: current.progress.seen?.flatMap((p) => p.lines).filter((l) => l.done).length,
        }
      if (current?.status === 'ready' && !t.end) times.value = { ...t, end: Date.now() }
      if (current?.status === 'reading') toCapture((c) => c.stepped(current.progress.step, current.progress.photo))
      else if (current?.status === 'ready') toCapture((c) => c.read(current.reading))
      else if (current?.status === 'no-music') toCapture((c) => c.ended('no-music'))
      else if (current?.status === 'failed') toCapture((c) => c.ended('failed', { error: current.error }))
      if (current?.status === 'no-music' || current?.status === 'failed') ended('failed')
      keepUp(current)
    })
  }
  return {
    reader: photoReader,
    photos,
    job,
    busy,
    importOpen,
    again,
    noRoom,
    sent,
    readDetails,
    typed,
    add,
    addPdf,
    remove,
    removePdf,
    include,
    move,
    clear,
    checkAll,
    read: startReading,
    stop: stopReading,
  }
}

/** The reading for views that only show where it is (navigation). */
export const usePhotoJob = () => job

let pickedUp = false
/** Picks up the reading kept on the device; called once by the app shell,
 * so it carries on whichever page the app opens on. */
export function usePickUpReading() {
  usePhotoImport()
  if (pickedUp) return
  pickedUp = true
  void pickUp()
}

/** A kept reading waiting for its photos or a sign-in, for its card. */
export function useWaitingReading() {
  return { waiting, removed, remove: removeWaiting, chooseAgain, carryOn: carryOnWaiting }
}

/** What the reading was given, for its labels. */
export const useSent = () => sent

/** The piece the photos are imported again for, by id. */
export const useImportedAgain = () => again

/** When the reading began, began transcribing notes, and ended. */
export const useReadingTimes = () => times

/** The score read was opened with these issues (development captures). */
export function capturePreview(...issues: Parameters<Capture['previewed']>) {
  toCapture((c) => c.previewed(...issues))
}

/** The reading was added to the library as this piece (development captures). */
export function captureAdded(piece: { id: string; title: string; composer: string }) {
  toCapture((c) => c.ended('added', { added: { title: piece.title, composer: piece.composer, pieceId: piece.id } }))
}
