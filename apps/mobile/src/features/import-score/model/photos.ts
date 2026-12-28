// The photos and PDF pages being imported and their reading, kept at app
// level as on web: the reading carries on while the learner closes the
// import sheet and uses the app, and the Library's card follows it. A PDF's
// pages are drawn on the device first and come before the photos.
// From its start the reading is also kept on the device (the ReadingStore:
// its photos, Maestro, Score details, progress and each finished line), and
// on the next app start it carries on by itself from where it was; one is
// kept at a time (FEATURES.md, Maestro at work › Kept across a refresh or a
// restart).
import { computed, ref, shallowRef, watch } from 'nativescript-vue'
import {
  DETAIL_FIELDS,
  entryName,
  keptProgress,
  NoRoom,
  pdfDetails,
  photoReadingJob,
  readSource,
  type DetailValues,
  type FinishedLine,
  type KeptReading,
  type PdfText,
  type PhotoCheck,
  type PhotoJob,
  type PhotoReadingJob,
  type ReadDetails,
  type ReadSource,
} from '@piano-staff/core'
import {
  useAdapters,
  type Adapters,
  type PickedPhoto,
} from '@/shared/adapters'

/** A PDF whose pages are in the import. */
export interface PdfFile {
  id: number
  name: string
  pages: number
  /** the size its pages were drawn at, in pixels */
  width: number
  height: number
  /** its first page's printed text, when it has a text layer */
  text?: PdfText[]
}

/** An entry of the import: a photo, or a page of a PDF drawn as an image. */
export interface Photo extends PickedPhoto {
  id: number
  /** a page's PDF and its 1-based page number */
  pdf?: PdfFile
  page?: number
  /** the learner put a page left out back in */
  included?: boolean
  /** the reader's look at the photo; undefined while it looks */
  check?: PhotoCheck
}

type Kept = NonNullable<Awaited<ReturnType<Adapters['readings']['load']>>>

const photos = ref<Photo[]>([])
const job = shallowRef<PhotoJob>()
/** what the reading in `job` was given */
const sent = shallowRef<{ source: ReadSource; photos: Photo[] }>()
/** when the reading began, began transcribing notes in this session, and
 * ended (epoch ms); `before`: the lines kept from before it was picked up */
const times = shallowRef<{
  start: number
  notes?: number
  end?: number
  before?: number
}>({ start: 0 })
/** the piece's details as read from the PDF's text and by the reader */
const readDetails = shallowRef<ReadDetails>({})
/** what the learner typed in the details, by field; a field not typed in
 * is absent, so what is read can still fill it */
const typed = ref<DetailValues>({})
/** the details read from the first PDF's first page */
let fromPdf: ReadDetails = {}
let reading: PhotoReadingJob | undefined
let adapters: Adapters | undefined
let ids = 0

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
const removed = shallowRef<{
  source: ReadSource
  undo: () => void
  done: () => void
}>()
/** the device had no room to keep the reading in `job` */
const noRoom = ref(false)
/** a reading is kept, running, waiting or ready: Import takes no photos
 * until it is finished or removed */
const busy = computed(() => !!job.value || !!waiting.value)
/** the import shows photos not transcribed yet, or a camera, picker or
 * sign-in opened from it */
export const importOpen = ref(false)
/** the piece whose score the photos are imported again for, by id */
export const again = ref<string>()
/** What is imported next is a new score, unless photos are kept for a piece. */
export function forgetPiece() {
  if (!busy.value && !photos.value.length) again.value = undefined
}
/** the piece the editor asked to import again, by id: the Library opens
 * Import for it */
export const askedAgain = ref<string>()
/** photos of an import open as the app was ended are back, to be arranged */
export const pickedUpDraft = ref(false)
/** the reading in `job` is kept on the device */
let keeping = false
/** its finished lines, and the step last kept */
let finished: FinishedLine[] = []
let keptStep: string | undefined
/** the kept reading waiting for a sign-in */
let held: Kept | undefined
// the store's calls run one after another, in the order they were made
let queue: Promise<unknown> = Promise.resolve()
function chain(work: () => Promise<unknown>) {
  queue = queue
    .then(work)
    .catch((error: unknown) => console.warn('Could not keep the reading', error))
}
const store = () => adapters?.readings
const elapsed = () => Date.now() - times.value.start

/** Forgets the kept reading. */
function forget() {
  finished = []
  keptStep = undefined
  chain(async () => {
    keeping = false
    await store()?.remove()
  })
}

/** Keeps what the reading reported: the progress at each step and each
 * finished line, the finished reading. */
function keepUp(current: PhotoJob | undefined) {
  if (!current) return forget()
  if (current.status === 'no-music' || current.status === 'failed') {
    forget()
    // its photos wait in the import again, also when Android ends the app
    return chain(async () => {
      if (!photos.value.length) return
      adapters?.photoDraft.keep(photos.value, again.value)
      adapters?.photoDraft.setOpen(true)
    })
  }
  const details = readDetails.value
  if (current.status === 'ready') {
    const changes = {
      reading: current.reading,
      progress: current.progress,
      details,
      elapsed: elapsed(),
    }
    return chain(async () => keeping && (await store()?.update(changes)))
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
  chain(async () => keeping && (await store()?.update(changes)))
}

// the photos and pages not transcribed yet are remembered until they are
// cleared, or the reading that has them is kept instead
watch(
  () => [busy.value, again.value, ...photos.value.flatMap((p) => [p.id, p.included])],
  () => {
    if (!photos.value.length) adapters?.photoDraft.keep([])
    else if (!busy.value) adapters?.photoDraft.keep(photos.value, again.value)
    else chain(async () => keeping && adapters?.photoDraft.keep([]))
  },
)

watch(importOpen, (open) => adapters?.photoDraft.setOpen(open))

/** Puts the photos kept from before the app was ended back in the import. */
async function pickUpDraft() {
  const kept = await adapters!.photoDraft.load().catch(() => undefined)
  if (!kept?.photos.length || photos.value.length) return
  const pdfs = new Map<number, PdfFile>()
  photos.value = kept.photos.map(({ pdf, ...photo }): Photo => {
    if (pdf && !pdfs.has(pdf.id)) pdfs.set(pdf.id, { ...pdf, id: ++ids })
    return { ...photo, id: ++ids, pdf: pdf && pdfs.get(pdf.id) }
  })
  again.value = kept.again
  pickedUpDraft.value = kept.open
}

// what the learner types in Score details is kept as they type
watch(
  typed,
  (values) => {
    const changes = { typed: { ...values } }
    chain(async () => keeping && (await store()?.update(changes)))
  },
  { deep: true },
)

export const isPdf = (name: string) => /\.pdf$/i.test(name)
export const isPicture = (name: string) =>
  /\.(jpe?g|png|webp|heic|heif|gif|bmp)$/i.test(name)

/** "Page 2 of 6", "Photo 3" */
export const photoName = (photo: Photo, list = photos.value) =>
  entryName(photo, list)

function start() {
  if (reading || !adapters) return
  reading = photoReadingJob(adapters.photoReader)
  reading.subscribe((current) => {
    job.value = current
    // what the reader reads goes over what the PDF's text gave
    if (current?.status === 'reading' && current.progress.details)
      readDetails.value = {
        ...fromPdf,
        ...Object.fromEntries(
          Object.entries(current.progress.details).filter(([, d]) => d),
        ),
      }
    const t = times.value
    if (
      current?.status === 'reading' &&
      current.progress.step === 'notes' &&
      !t.notes &&
      !current.pickedUp?.loading
    )
      times.value = { ...t, notes: Date.now() }
    if (current?.status === 'ready' && !t.end)
      times.value = { ...t, end: Date.now() }
    keepUp(current)
  })
}

const looking = new Set<number>()
/** Has the reader look at every photo it hasn't seen yet; called once the
 * reader is on the device. */
function checkAll() {
  for (const photo of photos.value) {
    if (photo.check || looking.has(photo.id)) continue
    looking.add(photo.id)
    adapters!.photoReader
      .check(photo.image)
      .then((result) => {
        const found = photos.value.find((p) => p.id === photo.id)
        if (found) found.check = result
      })
      .catch(() => {})
      .finally(() => looking.delete(photo.id))
  }
}

/** Adds photos at the end, or puts one in place of the photo `replace`. */
function add(picked: PickedPhoto[], replace?: number) {
  const added = picked.map((p): Photo => ({ ...p, id: ++ids }))
  const at = photos.value.findIndex((p) => p.id === replace)
  if (at >= 0) photos.value.splice(at, 1, ...added)
  else photos.value.push(...added)
}

/** Draws a PDF's pages and adds them after the other PDFs' pages, before
 * the photos. Rejects with CantOpenPdf, or when aborted. */
async function addPdf(
  name: string,
  file: Blob,
  onPage: (page: number, pages: number) => void,
  signal: AbortSignal,
) {
  const pages = await adapters!.pdfRenderer.open(file, onPage, signal)
  if (signal.aborted) return
  const pdf: PdfFile = {
    id: ++ids,
    name,
    pages: pages.length,
    width: pages[0]?.width ?? 0,
    height: pages[0]?.height ?? 0,
    ...(pages[0]?.text ? { text: pages[0].text } : {}),
  }
  const at = photos.value.findIndex((p) => !p.pdf)
  photos.value.splice(
    at < 0 ? photos.value.length : at,
    0,
    ...pages.map((p, i): Photo => ({
      id: ++ids,
      image: p.image,
      path: p.path,
      pdf,
      page: i + 1,
    })),
  )
}

function remove(id: number) {
  photos.value = photos.value.filter((p) => p.id !== id)
}

/** Removes every page of a PDF. */
function removePdf(pdf: PdfFile) {
  photos.value = photos.value.filter((p) => p.pdf !== pdf)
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
  const group = photos.value.flatMap((p, i) =>
    p.pdf === photos.value[at]!.pdf ? [i] : [],
  )
  const target = Math.max(group[0]!, Math.min(group.at(-1)!, to))
  if (at === target) return
  const [photo] = photos.value.splice(at, 1)
  photos.value.splice(target, 0, photo!)
}

/** Starts reading the photos and the pages not left out, as they are now,
 * with a Maestro, and keeps the reading on the device. */
function read(maestro: number) {
  const { read: list, source } = readSource(photos.value)
  sent.value = { photos: list, source }
  const first = list.findIndex((p) => p.page === 1 && p.pdf?.text)
  const pdf = list[first]?.pdf
  const printed = pdf ? pdfDetails(pdf.text!, pdf.width, pdf.height) : {}
  fromPdf = Object.fromEntries(
    Object.entries(printed).map(([field, value]) => [
      field,
      { state: 'read', value, photo: first + 1 },
    ]),
  )
  // every detail waits for Maestro until the reader's first report says what it reads
  readDetails.value = {
    ...Object.fromEntries(
      DETAIL_FIELDS.map((field) => [
        field,
        { state: 'reading' as const, photo: 1 },
      ]),
    ),
    ...fromPdf,
  }
  times.value = { start: Date.now() }
  finished = []
  keptStep = undefined
  noRoom.value = false
  const kept: KeptReading = {
    photos: list.map((p) => ({
      image: p.image,
      ...(p.pdf
        ? { pdf: { name: p.pdf.name, pages: p.pdf.pages, page: p.page! } }
        : {}),
    })),
    maestro,
    source,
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
      await store()?.keep(kept)
      keeping = true
    } catch (error) {
      // it still runs, as long as the app stays open
      if (error instanceof NoRoom) noRoom.value = true
      else throw error
    }
  })
  reading!.start(
    list.map((p) => p.image),
    maestro,
  )
}

/** Carries on with a kept reading, from where it was. */
function carryOn(kept: Kept) {
  waiting.value = undefined
  held = undefined
  finished = kept.lines
  keptStep = kept.progress.step
  times.value = {
    start: Date.now() - kept.elapsed,
    before: kept.lines.length,
  }
  reading!.start(
    sent.value!.photos.map((p) => p.image),
    kept.maestro,
    { progress: kept.progress, lines: kept.lines },
  )
}

/** Picks up the reading kept on the device, once per app start: it carries
 * on by itself, waits to be opened, or waits for its photos or Maestro. */
async function pickUp() {
  if (!reading || job.value) return
  const kept = await store()
    ?.load()
    .catch(() => undefined)
  if (job.value) return
  if (!kept) return pickUpDraft()
  const of = {
    source: kept.source,
    lines: kept.lines.length,
  }
  typed.value = kept.typed
  again.value = kept.again
  if (!kept.photos) {
    waiting.value = { why: 'photos-gone', ...of }
    return
  }
  const pdfs = new Map<string, PdfFile>()
  photos.value = kept.photos.map((k): Photo => {
    const pdf =
      k.pdf &&
      (pdfs.get(k.pdf.name) ?? {
        id: ++ids,
        name: k.pdf.name,
        pages: k.pdf.pages,
        width: 0,
        height: 0,
      })
    if (pdf) pdfs.set(pdf.name, pdf)
    return {
      id: ++ids,
      image: k.image,
      path: k.path,
      ...(pdf ? { pdf, page: k.pdf!.page } : {}),
    }
  })
  sent.value = { photos: [...photos.value], source: kept.source }
  fromPdf = kept.details
  readDetails.value = kept.details
  keeping = true
  if (kept.reading) {
    times.value = { start: Date.now() - kept.elapsed, end: Date.now() }
    reading.restore(
      kept.photos.length,
      kept.maestro,
      kept.reading,
      kept.progress,
    )
    return
  }
  if (adapters!.photoReader.signedIn()) return carryOn(kept)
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
      removed.value = undefined
      held = undefined
      photos.value = []
      again.value = undefined
      typed.value = {}
      forget()
    },
  }
}

/** Gives up the reading whose photos were cleared, keeping the Score
 * details for the photos chosen next. */
function chooseAgain() {
  waiting.value = undefined
  forget()
}

/** Stops the reading; a reading not added to the library ends here. */
const stop = () => reading?.stop()

/** Forgets the photos (and any reading of them, and the details typed;
 * details carried over from a reading whose photos were cleared stay for
 * the photos chosen next). */
function clear() {
  stop()
  if (photos.value.length) typed.value = {}
  photos.value = []
  again.value = undefined
}

export function usePhotoImport() {
  adapters ??= useAdapters()
  start()
  return {
    reader: adapters.photoReader,
    photos,
    job,
    sent,
    times,
    readDetails,
    typed,
    noRoom,
    waiting,
    busy,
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
    carryOnWaiting,
  }
}

let pickedUp = false
/** Picks up the reading kept on the device; called once by the app shell,
 * so it carries on whichever tab the app opens on. */
export function usePickUpReading() {
  usePhotoImport()
  if (pickedUp) return
  pickedUp = true
  void pickUp()
}

/** A kept reading waiting for its photos or its Maestro, for its card. */
export function useWaitingReading() {
  return {
    waiting,
    removed,
    remove: removeWaiting,
    chooseAgain,
    carryOn: carryOnWaiting,
  }
}

/** The reading for views that only show where it is. */
export const usePhotoJob = () => job

/** What the reading was given, for its labels. */
export const useSent = () => sent
