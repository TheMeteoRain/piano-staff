import type {
  Maestro,
  PhotoCheck,
  PhotoReader,
  PhotoReading,
  ReadingProgress,
  ReadingStep,
  ReadLine,
  FinishedLine,
} from './ports/photo-reader'
import { MOST_PHOTOS, NoMusicFound, TooLarge } from './ports/photo-reader'

/** "Maestro 3": a reader as learners name it (the release code stays on
 * the developer page). */
export const maestroName = (number: number) => `Maestro ${number}`

/** The Maestro an import starts with, photos and PDFs alike: the default
 * (the newest). The learner can pick another one for that import. */
export const preselectMaestro = (maestros: readonly Pick<Maestro, 'number' | 'isDefault'>[]): number =>
  (maestros.find((m) => m.isDefault) ?? maestros[0]!).number

/** A bar whose notes don't fill its time signature: `beats` counted in the
 * signature's beat unit ("2 of 3 beats"). */
export interface BarOff {
  /** 1-based, in the order the bars are written */
  bar: number
  beats: number
  of: number
  meter: string
}

const tag = (xml: string, name: string) =>
  xml.match(new RegExp(`<${name}\\b[^>]*>([^<]*)</${name}>`))?.[1]

/**
 * The bars of a MusicXML piece whose notes don't add up to the time
 * signature, read from its first part. A bar's length is the furthest any
 * of its voices reaches (notes, backup and forward moves); a short first
 * bar (a pickup) and a short last bar are allowed, a long bar never is.
 * shortcut: a short voice inside a full bar is not reported; check each
 * voice when the reader writes several per staff.
 */
export function barsOff(musicxml: string): BarOff[] {
  const part = musicxml.match(/<part\b[\s\S]*?<\/part>/)?.[0] ?? ''
  const measures = [...part.matchAll(/<measure\b[^>]*>[\s\S]*?<\/measure>/g)]
  let divisions = 1
  let beats = 4
  let beatType = 4
  const off: BarOff[] = []
  measures.forEach(([measure], i) => {
    let at = 0
    let end = 0
    const items = measure.matchAll(
      /<(attributes|note|backup|forward)\b[\s\S]*?<\/\1>/g,
    )
    for (const [item, kind] of items) {
      if (kind === 'attributes') {
        divisions = Number(tag(item, 'divisions') ?? divisions)
        beats = Number(tag(item, 'beats') ?? beats)
        beatType = Number(tag(item, 'beat-type') ?? beatType)
        continue
      }
      const duration = Number(tag(item, 'duration') ?? 0)
      if (kind === 'backup') at -= duration
      else if (!/<chord\s*\/>/.test(item)) at += duration
      end = Math.max(end, at)
    }
    const beat = (divisions * 4) / beatType
    const filled = Math.round((end / beat) * 100) / 100
    const short = filled < beats
    const allowed =
      short && (i === 0 || i === measures.length - 1 || /implicit="yes"/.test(measure))
    if (filled !== beats && !allowed)
      off.push({ bar: i + 1, beats: filled, of: beats, meter: `${beats}/${beatType}` })
  })
  return off
}

/** Below this confidence the preview says the reader was unsure of a line.
 * shortcut: set from a few pieces; tune on real photos. */
export const UNSURE_BELOW = 0.85

/** The lines the reader was unsure of; none when it reports no confidence. */
export const unsureLines = (lines: ReadLine[]) =>
  lines.filter((l) => l.confidence !== undefined && l.confidence < UNSURE_BELOW)

const count = (n: number, word: string) => `${n} ${word}${n === 1 ? '' : 's'}`

/** "5 pages and 1 photo", "4 photos", "1 page": what an import holds, PDF
 * pages first. */
export function countLabel({ pages, photos }: { pages: number; photos: number }): string {
  if (!pages) return count(photos, 'photo')
  return photos ? `${count(pages, 'page')} and ${count(photos, 'photo')}` : count(pages, 'page')
}

/** What Import says about photos and PDFs before they are chosen. */
export const PHOTO_NOTE = {
  title: 'Good to know about photos and PDFs',
  points: [
    'Maestro, our AI model, can misread notes. Check the score against your original after importing.',
    `It reads printed music only, up to ${MOST_PHOTOS} photos or pages at a time.`,
    'You need to be signed in. Your photos are read on our servers, then deleted.',
  ],
}

/** Arrange's line, for so many photos and pages to be read. */
export const arrangeNote = (read: number) =>
  read > MOST_PHOTOS
    ? `Maestro reads up to ${MOST_PHOTOS} at a time. Leave out ${read - MOST_PHOTOS} or more.`
    : 'Maestro can misread notes, so check the score after importing. Photos are read on our servers, then deleted.'

/** What a failed reading says, and whether trying the same again can help. */
export function failedReading(error: unknown): { body: string; again: boolean } {
  if (error instanceof TooLarge)
    return {
      body: 'They’re too large to send in one go. Leave some out, then import those on their own. Your photos are kept.',
      again: false,
    }
  return {
    body:
      error instanceof Error && error.message.includes('reached')
        ? 'Maestro can’t be reached right now. Your photos are kept, so you can try again in a while.'
        : 'Something went wrong while transcribing. Your photos are kept, so you can try again.',
    again: true,
  }
}

/** "Page 2 of 6" */
export const pageLabel = (page: number, pages: number) => `Page ${page} of ${pages}`

/** An entry of an import before reading: a photo, or a page of a PDF. */
export interface ImportEntry {
  /** set on a page of a PDF */
  page?: number
  check?: PhotoCheck
  /** the learner put a page left out back in */
  included?: boolean
}

/** A PDF page the quality check found no music on (a title page, lyrics) is
 * left out of the reading unless the learner includes it. Photos are always
 * read, warnings and all. */
export const leftOut = (entry: ImportEntry) =>
  entry.page !== undefined && !entry.included && entry.check?.warning === 'no-music'

/** What was sent to the reader, for the labels of a reading. */
export interface ReadSource {
  /** the PDFs' file names, in order */
  pdfs: string[]
  /** PDF pages and photos read */
  pages: number
  photos: number
  /** PDF pages left out */
  leftOut: number
  /** each image by its place in the reading (ReadLine.photo - 1): "Page 3",
   * "Photo 2" */
  names: string[]
}

/** An entry of an import as its labels and its reading need it. */
export interface SourceEntry extends ImportEntry {
  /** a page's PDF: one object per PDF */
  pdf?: { name: string; pages: number }
  /** "Pasted screenshot 2" */
  pasted?: string
}

/** The PDFs of an import, in order. */
export const pdfsOf = <P>(list: { pdf?: P }[]): P[] => [...new Set(list.flatMap((p) => (p.pdf ? [p.pdf] : [])))]

/** "Page 2 of 6", "Pasted screenshot", "Photo 3": an entry by its place
 * among the import's photos or its PDF's pages. */
export const entryName = (entry: SourceEntry, list: SourceEntry[]) =>
  entry.pdf
    ? pageLabel(entry.page!, entry.pdf.pages)
    : (entry.pasted ?? `Photo ${list.filter((p) => !p.pdf).indexOf(entry) + 1}`)

/** What a reading of the import is given: the entries not left out, in
 * order, and its labels. */
export function readSource<E extends SourceEntry>(all: E[]): { read: E[]; source: ReadSource } {
  const read = all.filter((p) => !leftOut(p))
  const pages = read.filter((p) => p.pdf).length
  const photos = read.filter((p) => !p.pdf)
  return {
    read,
    source: {
      pdfs: pdfsOf(all).map((p) => p.name),
      pages,
      photos: read.length - pages,
      leftOut: all.length - read.length,
      names: read.map((p) => (p.pdf ? `Page ${p.page}` : `Photo ${photos.indexOf(p) + 1}`)),
    },
  }
}

/** Where a reading is, by the 1-based place of the image it's on: "Page 2
 * of 5", "Photo 2 of 4", or "2 of 6" when pages and photos are mixed. */
export function placeLabel(source: Pick<ReadSource, 'pages' | 'photos'>, place: number): string {
  const all = source.pages + source.photos
  const noun = !source.photos ? 'Page ' : !source.pages ? 'Photo ' : ''
  return `${noun}${place} of ${all}`
}

/** A reading picked up after a refresh or a restart. */
export interface PickedUp {
  /** the lines kept from before, not read again */
  lines: number
  /** while the photos and Maestro load back and it finds its place again:
   * the progress shown is the one kept */
  loading: boolean
}

/** A reading: how many photos, and the Maestro reading them. */
export type PhotoJob = { photos: number; maestro: number } & (
  | { status: 'reading'; progress: ReadingProgress; pickedUp?: PickedUp }
  /** `progress`: the last the reader reported, for the view of the finished reading */
  | { status: 'ready'; reading: PhotoReading; progress: ReadingProgress }
  | { status: 'no-music' }
  | { status: 'failed'; error: unknown }
)

/** Where a kept reading picks up: its last progress and its finished lines. */
export interface PickUp {
  progress: ReadingProgress
  lines: FinishedLine[]
}

/** A reading of photos that runs on its own, outside any view: views come
 * and go and follow it through `subscribe`. */
export interface PhotoReadingJob {
  /** undefined while nothing is being read or waiting to be previewed */
  readonly current: PhotoJob | undefined
  /** Calls the listener on every change; returns the unsubscribe. */
  subscribe(listener: (job: PhotoJob | undefined) => void): () => void
  /** Reads the photos with a Maestro, replacing (and stopping) any reading
   * before; `from` picks up a kept reading of the same photos. */
  start(photos: Blob[], maestro: number, from?: PickUp): void
  /** Shows a kept reading that was read to its end, waiting to be previewed. */
  restore(photos: number, maestro: number, reading: PhotoReading, progress: ReadingProgress): void
  /** Stops a reading in progress and forgets the result. */
  stop(): void
}

/** The reading's last progress as it stands once the reading is done. */
const done = ({ lines, details, seen }: ReadingProgress): ReadingProgress => ({
  step: 'ready',
  share: 1,
  lines,
  ...(details ? { details } : {}),
  ...(seen ? { seen } : {}),
})

const STEP_ORDER: ReadingStep[] = ['photos', 'lines', 'straighten', 'notes', 'checking', 'ready']

/** Whether a picked-up reading has found its place again: the reader
 * redoes the steps before the kept one without reading a kept line again,
 * and those reports stay hidden so the progress never goes back. */
export function caughtUp(progress: ReadingProgress, kept: ReadingProgress): boolean {
  const at = STEP_ORDER.indexOf(progress.step)
  const was = STEP_ORDER.indexOf(kept.step)
  return at > was || (at === was && progress.share >= kept.share) || !!progress.finished
}

/** The progress a kept reading keeps: picked up, it goes on at the first
 * line not finished, on the photo that line is on. Lines are read side by
 * side, so a later one can be finished before it. */
export function keptProgress(progress: ReadingProgress): ReadingProgress {
  const seen = progress.seen ?? []
  const left = progress.finished ? seen.flatMap((p) => p.lines).findIndex((l) => !l.done) + 1 : 0
  const next = left || progress.line
  const photo = next ? seen.findIndex((_, i) => seen.slice(0, i + 1).flatMap((p) => p.lines).length >= next) + 1 : 0
  const { waiting: _, ...kept } = progress
  return { ...kept, ...(next ? { line: next } : {}), ...(photo ? { photo } : {}) }
}

export function photoReadingJob(
  reader: Pick<PhotoReader, 'read'>,
): PhotoReadingJob {
  let current: PhotoJob | undefined
  let abort: AbortController | undefined
  const listeners = new Set<(job: PhotoJob | undefined) => void>()
  const set = (job: PhotoJob | undefined) => {
    current = job
    for (const listener of listeners) listener(job)
  }

  return {
    get current() {
      return current
    },
    subscribe(listener) {
      listeners.add(listener)
      return () => listeners.delete(listener)
    },
    start(photos, maestro, from) {
      abort?.abort()
      const own = (abort = new AbortController())
      const of = { photos: photos.length, maestro }
      const { finished: _, ...kept } = from?.progress ?? { step: 'photos', share: 0, lines: 0 }
      let last: ReadingProgress = kept
      let pickedUp: PickedUp | undefined = from && { lines: from.lines.length, loading: true }
      const reading = (progress: ReadingProgress): PhotoJob => ({
        ...of,
        status: 'reading',
        progress,
        ...(pickedUp ? { pickedUp } : {}),
      })
      set(reading(last))
      reader
        .read(
          maestro,
          photos,
          (progress) => {
            if (own.signal.aborted) return
            if (pickedUp?.loading) {
              if (!caughtUp(progress, kept)) {
                if (progress.waiting) set(reading({ ...kept, waiting: progress.waiting }))
                return
              }
              pickedUp = { ...pickedUp, loading: false }
            }
            last = progress
            set(reading(progress))
          },
          own.signal,
          from?.lines,
        )
        .then(
          (result) => {
            if (!own.signal.aborted) set({ ...of, status: 'ready', reading: result, progress: done(last) })
          },
          (error: unknown) => {
            if (own.signal.aborted) return
            set(error instanceof NoMusicFound ? { ...of, status: 'no-music' } : { ...of, status: 'failed', error })
          },
        )
    },
    restore(photos, maestro, reading, progress) {
      abort?.abort()
      abort = undefined
      set({ photos, maestro, status: 'ready', reading, progress: done(progress) })
    },
    stop() {
      abort?.abort()
      abort = undefined
      set(undefined)
    },
  }
}

/** The seconds a reading has left, from the pace of the lines transcribed
 * so far (`since`: when transcribing began, and `now`, in ms): undefined
 * before the first line is done, since nothing is guessed; verifying takes
 * a few seconds. */
export function secondsLeft(
  progress: ReadingProgress,
  since: number | undefined,
  now: number,
  /** lines done before `since`: a reading picked up went on meanwhile */
  before = 0,
): number | undefined {
  if (progress.step === 'checking') return 0
  if (progress.step !== 'notes' || since === undefined) return undefined
  const lines = progress.seen?.flatMap((p) => p.lines) ?? []
  const all = lines.filter((l) => l.done).length
  const done = all - before
  if (done <= 0) return undefined
  return ((now - since) / 1000 / done) * (lines.length - all)
}

/** "About 35 s left", rounded up to 5 s; "A few seconds left" under 10 s. */
export const timeLeftLabel = (seconds: number) =>
  seconds < 10 ? 'A few seconds left' : `About ${Math.ceil(seconds / 5) * 5} s left`

/** "Done in about a minute": how long a reading took, roughly. */
export function doneInLabel(seconds: number): string {
  if (seconds < 45) return 'Done in under a minute'
  if (seconds < 90) return 'Done in about a minute'
  return `Done in about ${Math.round(seconds / 60)} minutes`
}

/** Why a reading stands still, or empty. */
export function waitingLabel({ waiting }: ReadingProgress): string {
  if (!waiting) return ''
  if (waiting === 'connection') return 'Waiting for a connection'
  return waiting.ahead === 1 ? 'Waiting for 1 other reading' : `Waiting for ${waiting.ahead} other readings`
}

/** The reading's steps as the learner sees them: three, whatever the reader
 * reports within them. */
export const STEP_LABELS: Record<ReadingStep, string> = {
  photos: 'Finding the music',
  lines: 'Finding the music',
  straighten: 'Writing the notes',
  notes: 'Writing the notes',
  checking: 'Writing the notes',
  ready: 'Ready',
}

/** Every line the reading has found so far, through the photos. */
export const seenLines = ({ seen = [] }: ReadingProgress) => seen.flatMap((p) => p.lines)

/** One step of the reading's step rail. */
export interface StepView {
  step: 'lines' | 'notes' | 'ready'
  label: string
  state: 'done' | 'now' | 'waiting'
  /** done: its result ("3 lines in 2 photos"); now: where it is ("Line 2
   * of 3 · 4 measures so far"); empty while waiting */
  meta: string
}

/** What the reading's view says (FEATURES.md › Maestro at work): the stage
 * line under the track ("Writing the notes · 62%", or at Ready "Ready · 3
 * lines, 12 measures, 2 to look at") and each step with its meta. Every
 * count comes from what the reader reported. */
export function readingView(progress: ReadingProgress, source: ReadSource): { stage: string; steps: StepView[] } {
  const { step, photo, line, seen } = progress
  const ready = step === 'ready'
  const now = ready ? 2 : step === 'photos' || step === 'lines' ? 0 : 1
  const lines = seenLines(progress)
  // the measures of the piece: every line kept
  const measures = lines.filter((l) => !l.repeated).reduce((sum, l) => sum + l.measures, 0)
  // the measures that don't add up, found so far
  const toLook = lines.reduce((sum, l) => sum + (l.off?.length ?? 0), 0)

  const results: Record<StepView['step'], string> = {
    lines: `${count(progress.lines, 'line')} in ${countLabel(source)}`,
    notes: count(measures, 'measure'),
    ready: toLook ? `${count(toLook, 'measure')} to look at` : 'Every measure adds up',
  }
  const place = (): string => {
    if (now === 0) {
      if (!photo) return ''
      const pages = seen?.[photo - 1]?.pages ?? 1
      return [
        placeLabel(source, photo),
        ...(pages > 1 ? [`${pages} pages`] : []),
        ...(progress.lines ? [`${count(progress.lines, 'line')} so far`] : []),
      ].join(' · ')
    }
    if (step === 'checking') return 'Checking that every measure adds up'
    if (!lines.length) return ''
    const so = lines[(line ?? 1) - 1]?.measures ?? 0
    return [`Line ${line ?? 1} of ${lines.length}`, ...(so ? [`${count(so, 'measure')} so far`] : [])].join(' · ')
  }

  return {
    stage: ready
      ? [
          'Ready',
          [
            count(lines.filter((l) => !l.repeated).length, 'line'),
            count(measures, 'measure'),
            ...(toLook ? [`${toLook} to look at`] : []),
          ].join(', '),
        ].join(' · ')
      : `${STEP_LABELS[step]} · ${Math.round(progress.share * 100)}%`,
    steps: (['lines', 'notes', 'ready'] as const).map((s, i): StepView => {
      const state = i < now || ready ? 'done' : i === now ? 'now' : 'waiting'
      return { step: s, label: STEP_LABELS[s], state, meta: state === 'done' ? results[s] : state === 'now' ? place() : '' }
    }),
  }
}
