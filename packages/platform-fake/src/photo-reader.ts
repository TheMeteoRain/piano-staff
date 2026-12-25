import {
  barsOff,
  musicXmlDetails,
  NoMusicFound,
  type FinishedLine,
  type Maestro,
  type PhotoCheck,
  type PhotoReader,
  type PhotoReading,
  type ReadDetails,
  type ReadingProgress,
  type ReadingStep,
  type SeenLine,
  type SeenPhoto,
} from '@piano-staff/core'

/** A two-staff piano piece of six bars in 4/4, read from three lines. Bar 4
 * holds three beats, so its bars don't add up. */
export const FAKE_READING_MUSICXML = (() => {
  const note = (step: string, octave: number, type: string, ticks: number, staff: number) =>
    `<note><pitch><step>${step}</step><octave>${octave}</octave></pitch><duration>${ticks}</duration>` +
    `<voice>${staff === 1 ? 1 : 5}</voice><type>${type}</type><staff>${staff}</staff></note>`
  const whole = (staff: number, step: string, octave: number) => note(step, octave, 'whole', 4, staff)
  const quarters = (steps: string[]) => steps.map((s) => note(s, 5, 'quarter', 1, 1)).join('')
  const bar = (n: number, treble: string, bass: string, head = '') =>
    `<measure number="${n}">${n > 1 && n % 2 ? '<print new-system="yes"/>' : ''}${head}${treble}<backup><duration>4</duration></backup>${bass}</measure>`
  const attributes =
    '<attributes><divisions>1</divisions><key><fifths>0</fifths><mode>major</mode></key>' +
    '<time><beats>4</beats><beat-type>4</beat-type></time><staves>2</staves>' +
    '<clef number="1"><sign>G</sign><line>2</line></clef><clef number="2"><sign>F</sign><line>4</line></clef></attributes>'
  const bars = [
    bar(1, quarters(['C', 'D', 'E', 'F']), whole(2, 'C', 3), attributes),
    bar(2, quarters(['G', 'A', 'B', 'C']), whole(2, 'G', 2)),
    bar(3, quarters(['C', 'E', 'G', 'E']), whole(2, 'C', 3)),
    // three beats in a 4/4 bar
    bar(4, quarters(['F', 'A', 'C']), whole(2, 'F', 2)),
    bar(5, quarters(['G', 'F', 'E', 'D']), whole(2, 'G', 2)),
    bar(6, note('C', 5, 'whole', 4, 1), whole(2, 'C', 3)),
  ]
  return (
    '<?xml version="1.0" encoding="UTF-8"?>\n' +
    '<score-partwise version="4.0"><part-list><score-part id="P1"><part-name>Piano</part-name></score-part></part-list>' +
    `<part id="P1">${bars.join('')}</part></score-partwise>`
  )
})()

/** A straightened line as a picture: a grand staff on white paper. */
function lineCrop(): Blob {
  const lines = [60, 69, 78, 87, 96, 160, 169, 178, 187, 196]
    .map((y) => `<line x1="20" x2="780" y1="${y}" y2="${y}" stroke="#000" stroke-width="1.5"/>`)
    .join('')
  return new Blob(
    [`<svg xmlns="http://www.w3.org/2000/svg" width="800" height="256"><rect width="800" height="256" fill="#fff"/>${lines}</svg>`],
    { type: 'image/svg+xml' },
  )
}

/** Three lines from two photos: the second photo began with the last line
 * of the first one again, which was left out; its second line is unsure. */
export function fakePhotoReading(): PhotoReading {
  return {
    musicxml: FAKE_READING_MUSICXML,
    lines: [
      { photo: 1, line: 1, bars: [1, 2], crop: lineCrop(), confidence: 0.93 },
      { photo: 1, line: 2, bars: [3, 4], crop: lineCrop(), confidence: 0.9 },
      { photo: 2, line: 2, bars: [5, 6], crop: lineCrop(), confidence: 0.42 },
    ],
    repeated: 1,
    // what a development build's reader reports along with the reading
    trace: {
      reader: 'fake',
      steps: [
        { step: 'lines', photo: 1, start: 1000, end: 1200 },
        { step: 'notes', photo: 1, start: 1200, end: 1900 },
      ],
      pages: [
        { photo: 1, page: 1, tilt: 0.4, straightened: false, staves: 4, systems: [2, 2] },
        { photo: 2, page: 1, tilt: -1.6, straightened: true, staves: 4, systems: [2, 2] },
      ],
      lines: [
        { photo: 1, line: 1, tokens: ['S1', 'clef:G2', 'key:0', '|'], confidence: 0.93, repeated: false },
        { photo: 1, line: 2, tokens: ['S1', 'clef:G2', 'key:0', '|'], confidence: 0.9, repeated: false },
        { photo: 2, line: 1, tokens: ['S1', 'clef:G2', 'key:0', '|'], confidence: 0.88, repeated: true },
        { photo: 2, line: 2, tokens: ['S1', 'clef:G2', 'key:0', '|'], confidence: 0.42, repeated: false },
      ],
    },
  }
}

export interface FakePhotoReaderOptions {
  /** whether someone is signed in at the start; by default, yes */
  signedIn?: boolean
  /** the sign-in page can't be reached */
  offline?: boolean
  /** what check() reports, call by call (repeating the last); an empty
   * photo always reports no music */
  checks?: PhotoCheck[]
  /** what read() returns, or 'no-music' to reject with NoMusicFound (as it
   * does when every photo is empty) */
  reading?: PhotoReading | 'no-music'
  /** milliseconds each reading step takes */
  stepMs?: number
  /** milliseconds a reading waits before its first report, as the real
   * reader does before it starts */
  loadMs?: number
  /** the text it reads on the first photo while finding its lines, as a
   * reader that reads text would; by default it reads none */
  text?: { title?: string; composer?: string }
  /** the photos (1-based) that show a book open at two pages */
  spreads?: number[]
}

export interface FakePhotoReader extends PhotoReader {
  /** the photos each read() was given, the Maestro reading them, and the
   * lines it was given as finished */
  readonly reads: { maestro: number; photos: Blob[]; finished: number[] }[]
}

const ONE_LINE: PhotoCheck = {
  lines: [{ corners: [[40, 120], [960, 110], [965, 420], [45, 430]] }],
  warning: null,
}
const NO_MUSIC: PhotoCheck = { lines: [], warning: 'no-music' }

const PER_PHOTO: ReadingStep[] = ['photos', 'lines', 'straighten', 'notes']

/** Two Maestros, so a test can pick the one that isn't the default. */
const FAKE_MAESTROS: Maestro[] = [
  { number: 7, bestFor: 'Best for tempo marks and trills', isDefault: false },
  { number: 8, bestFor: 'Best all-round: clean scans and phone photos', isDefault: true },
]

/** PhotoReader with canned results, paced so a test can watch each step. */
export function fakePhotoReader(options: FakePhotoReaderOptions = {}): FakePhotoReader {
  const { stepMs = 0 } = options
  let signedIn = options.signedIn ?? true
  let checkCalls = 0
  const reads: FakePhotoReader['reads'] = []
  const ready = () => {
    if (!signedIn) throw new Error('Not signed in')
  }
  const pause = (signal?: AbortSignal, ms = stepMs) =>
    new Promise<void>((resolve, reject) => {
      signal?.throwIfAborted()
      const timer = setTimeout(resolve, ms)
      signal?.addEventListener('abort', () => {
        clearTimeout(timer)
        reject(signal.reason)
      }, { once: true })
    })

  return {
    maestros: FAKE_MAESTROS,
    reads,

    signedIn: () => signedIn,

    async signIn() {
      if (options.offline) throw new Error('The sign-in page can’t be reached')
      signedIn = true
    },

    async check(image) {
      ready()
      const checks = options.checks ?? [ONE_LINE]
      const result = checks[Math.min(checkCalls++, checks.length - 1)]!
      return structuredClone(image.size ? result : NO_MUSIC)
    },

    async read(n, photos, onProgress, signal, finished = []) {
      ready()
      const kept = new Set(finished.map((l) => l.line))
      reads.push({ maestro: n, photos, finished: [...kept] })
      const reading = options.reading ?? fakePhotoReading()
      // a step per photo, and per line while transcribing
      const linesIn = (p: number) =>
        reading === 'no-music' ? 0 : Math.max(0, ...reading.lines.filter((l) => l.photo === p).map((l) => l.line))
      const steps = photos.reduce((sum, _, i) => sum + 3 + Math.max(1, linesIn(i + 1)), 2)
      let share = 0
      let done = 0
      let lines = 0
      let line: number | undefined
      const noMusic = reading === 'no-music' || photos.every((p) => !p.size)
      const result = noMusic ? undefined : (reading as PhotoReading)
      // what the reading view counts, as the reader reports it
      const seen: SeenPhoto[] = []
      // the title and composer are read from photo 1 with its lines (found
      // only when `text` has them); key, time and tempo from line 1
      let details: ReadDetails = Object.fromEntries(
        ['title', 'composer', 'key', 'time', 'tempo'].map((field) => [field, { state: 'reading', photo: 1 }]),
      )
      const send = (s: ReadingStep, photo?: number, finished?: FinishedLine) =>
        onProgress({
          step: s,
          ...(photo ? { photo } : {}),
          share,
          lines,
          details,
          ...(seen.length ? { seen: structuredClone(seen) } : {}),
          ...(line ? { line } : {}),
          ...(finished ? { finished } : {}),
        } satisfies ReadingProgress)
      const step = async (s: ReadingStep, photo?: number) => {
        await pause(signal)
        share = done++ / steps
        send(s, photo)
        if (s === 'lines' && photo === 1)
          for (const field of ['title', 'composer'] as const) {
            const value = options.text?.[field]
            details = { ...details, [field]: value ? { state: 'read', value, photo: 1 } : undefined }
          }
        if (s === 'notes' && photo === 1 && result) {
          const { key, time, tempo } = musicXmlDetails(result.musicxml)
          details = {
            ...details,
            key: key ? { state: 'read', value: key, line: 1 } : undefined,
            time: time ? { state: 'read', value: time, line: 1 } : undefined,
            tempo: tempo ? { state: 'read', value: tempo, line: 1 } : undefined,
          }
        }
      }
      // each found line's bars: a line left out as repeated holds the bars of the kept line before it
      const barsOf = new Map<SeenLine, [number, number]>()
      /** the lines it leaves out as repeated, which verifying reports */
      const repeats = new Set<SeenLine>()
      const findLines = async (p: number) => {
        const pages = options.spreads?.includes(p) ? 2 : 1
        const own = result?.lines.filter((l) => l.photo === p) ?? []
        const count = Math.max(0, ...own.map((l) => l.line))
        const found = Array.from({ length: count }, (_, k): SeenLine => {
          const shown: SeenLine = { measures: 0 }
          const kept = own.find((l) => l.line === k + 1)
          const before = result!.lines.filter((l) => l.photo < p || (l.photo === p && l.line < k + 1)).at(-1)
          barsOf.set(shown, (kept ?? before ?? result!.lines[0]!).bars)
          if (!kept) repeats.add(shown)
          return shown
        })
        seen.push({ pages, lines: found })
        lines += found.length
      }
      // what it is about to read once loaded, before the first step's pause (as the reader does)
      await pause(signal, options.loadMs ?? 0)
      send('photos', 1)
      for (const s of PER_PHOTO) {
        for (let p = 1; p <= photos.length; p++) {
          if (s !== 'notes' || !seen[p - 1]?.lines.length) await step(s, p)
          if (s === 'lines') {
            await findLines(p)
            send(s, p)
          }
          if (s !== 'notes' || !result) continue
          // each line a measure at a time, one step a line
          for (const shown of seen[p - 1]!.lines) {
            line = (line ?? 0) + 1
            const [from, to] = barsOf.get(shown)!
            if (kept.has(line)) {
              // finished before: taken as it is, not read again
              share = done++ / steps
              shown.measures = to - from + 1
              shown.done = true
              continue
            }
            await step(s, p)
            for (let bar = from; bar <= to; bar++) {
              await pause(signal, stepMs / (to - from + 1))
              shown.measures = bar - from + 1
              send(s, p)
            }
            shown.done = true
            send(s, p, { line, tokens: [`bars:${from}-${to}`], confidence: 0.9 })
          }
        }
        if (s === 'lines' && noMusic) throw new NoMusicFound('No photo holds a whole line of music')
      }
      line = undefined
      await step('checking')
      // each line verified in turn: the bars that don't add up, as the preview finds them
      const off = barsOff(result!.musicxml).map((b) => b.bar)
      for (const shown of seen.flatMap((ph) => ph.lines)) {
        const [from, to] = barsOf.get(shown)!
        if (repeats.has(shown)) shown.repeated = true
        else shown.off = off.filter((b) => b >= from && b <= to).map((b) => b - from)
        send('checking')
      }
      await pause(signal)
      share = 1
      send('ready')
      return {
        ...result!,
        lines: result!.lines.map((l) => ({ ...l })),
        ...(result!.trace ? { trace: { ...result!.trace, reader: `Maestro ${n} · fake` } } : {}),
      }
    },
  }
}
