import { describe, expect, it } from 'vitest'
import {
  arrangeNote,
  barsOff,
  failedReading,
  TooLarge,
  countLabel,
  leftOut,
  pageLabel,
  placeLabel,
  NoMusicFound,
  maestroName,
  preselectMaestro,
  photoReadingJob,
  caughtUp,
  keptProgress,
  unsureLines,
  secondsLeft,
  timeLeftLabel,
  doneInLabel,
  readingView,
  readSource,
  entryName,
  type PhotoJob,
  type PhotoReader,
  type PhotoReading,
  type ReadingProgress,
  type ReadLine,
  type SeenLine,
  waitingLabel,
} from '../src'

describe('time left', () => {
  const line = (done: boolean): SeenLine => ({
    measures: 2,
    ...(done ? { done } : {}),
  })
  const at = (step: ReadingProgress['step'], done: number, of: number): ReadingProgress => ({
    step,
    share: 0.5,
    lines: of,
    seen: [{ pages: 1, lines: Array.from({ length: of }, (_, k) => line(k < done)) }],
  })

  it('is shown from the first finished line on, from the real pace', () => {
    expect(secondsLeft(at('lines', 0, 10), undefined, 0)).toBeUndefined()
    expect(secondsLeft(at('notes', 0, 10), 0, 4_000)).toBeUndefined()
    // two lines in 9 s: 4.5 s a line, eight to go
    expect(secondsLeft(at('notes', 2, 10), 0, 9_000)).toBe(36)
    expect(secondsLeft(at('checking', 10, 10), 0, 50_000)).toBe(0)
  })

  it('a picked-up reading tells it only from the lines done since', () => {
    // four lines kept from before: nothing until one more is done
    expect(secondsLeft(at('notes', 4, 10), 0, 9_000, 4)).toBeUndefined()
    // one line in 6 s since, five to go
    expect(secondsLeft(at('notes', 5, 10), 0, 6_000, 4)).toBe(30)
  })

  it('reads in 5 s steps, and a few seconds at the end', () => {
    expect(timeLeftLabel(36)).toBe('About 40 s left')
    expect(timeLeftLabel(35)).toBe('About 35 s left')
    expect(timeLeftLabel(9.9)).toBe('A few seconds left')
    expect(doneInLabel(30)).toBe('Done in under a minute')
    expect(doneInLabel(70)).toBe('Done in about a minute')
    expect(doneInLabel(170)).toBe('Done in about 3 minutes')
  })
})

const q = (staff = 1) =>
  `<note><pitch><step>C</step><octave>4</octave></pitch><duration>2</duration><staff>${staff}</staff></note>`
const bar = (body: string, attrs = '') => `<measure number="x"${attrs}>${body}</measure>`
const piece = (...bars: string[]) =>
  `<score-partwise><part id="P1">${bars.join('')}</part></score-partwise>`
const ATTRS =
  '<attributes><divisions>2</divisions><time><beats>3</beats><beat-type>4</beat-type></time></attributes>'

describe('the Maestros', () => {
  it('are named by number, the default preselected', () => {
    expect(maestroName(3)).toBe('Maestro 3')
    expect(preselectMaestro([{ number: 7, isDefault: false }, { number: 8, isDefault: true }])).toBe(8)
  })
})

describe('barsOff', () => {
  it('finds short and long bars, allowing a short first and last bar', () => {
    const xml = piece(
      bar(ATTRS + q() + q()), // pickup: allowed
      bar(q() + q() + q()),
      bar(q() + q()), // short
      bar(q() + q() + q() + q()), // long
      bar(q()), // last: allowed
    )
    expect(barsOff(xml)).toEqual([
      { bar: 3, beats: 2, of: 3, meter: '3/4' },
      { bar: 4, beats: 4, of: 3, meter: '3/4' },
    ])
  })

  it('measures the longest voice, across backups, chords and staves', () => {
    const chord =
      '<note><chord/><pitch><step>E</step><octave>4</octave></pitch><duration>2</duration></note>'
    const xml = piece(
      bar(ATTRS + q() + chord + q() + q() + '<backup><duration>6</duration></backup>' + q(2) + q(2)),
      bar(q() + q() + q() + '<backup><duration>6</duration></backup>' + q(2) + '<forward><duration>4</duration></forward>'),
      bar(q() + q() + q()),
    )
    expect(barsOff(xml)).toEqual([])
  })

  it('follows a change of time signature and reads the first part only', () => {
    const xml = piece(
      bar(ATTRS + q() + q() + q()),
      bar('<attributes><time><beats>2</beats><beat-type>4</beat-type></time></attributes>' + q() + q() + q()),
      bar(q() + q()),
    ).replace('</score-partwise>', `<part id="P2">${bar(q())}</part></score-partwise>`)
    expect(barsOff(xml)).toEqual([{ bar: 2, beats: 3, of: 2, meter: '2/4' }])
  })
})

const readLine = (photo: number, bars: [number, number], confidence?: number): ReadLine => ({
  photo,
  line: 1,
  bars,
  crop: new Blob(),
  confidence,
})

describe('lines', () => {
  it('flags only lines read with low confidence', () => {
    const lines = [readLine(1, [1, 4], 0.95), readLine(2, [5, 8], 0.4), readLine(3, [9, 12])]
    expect(unsureLines(lines).map((l) => l.photo)).toEqual([2])
  })
})

describe('photoReadingJob', () => {
  const READING: PhotoReading = { musicxml: '<x/>', lines: [], repeated: 0 }
  // a reader whose reading finishes when the test says so
  function manualReader() {
    const calls: {
      maestro: number
      progress: Parameters<PhotoReader['read']>[2]
      signal?: AbortSignal
      finish: (r: PhotoReading) => void
      fail: (e: unknown) => void
    }[] = []
    const reader: Pick<PhotoReader, 'read'> = {
      read: (maestro, _photos, progress, signal) =>
        new Promise((finish, fail) => calls.push({ maestro, progress, signal, finish, fail })),
    }
    return { reader, calls }
  }
  const tick = () => new Promise((r) => setTimeout(r))

  it('reports progress, then the reading, to every listener', async () => {
    const { reader, calls } = manualReader()
    const job = photoReadingJob(reader)
    const seen: (PhotoJob | undefined)[] = []
    job.subscribe((j) => seen.push(j))
    job.start([new Blob(), new Blob()], 4)
    expect(calls[0]!.maestro).toBe(4)
    expect(job.current).toMatchObject({ status: 'reading', photos: 2, maestro: 4 })
    calls[0]!.progress({ step: 'notes', photo: 2, share: 0.6, lines: 4 })
    expect(job.current).toMatchObject({ progress: { step: 'notes', photo: 2 } })
    calls[0]!.finish(READING)
    await tick()
    // the finished reading keeps what the reader last reported, for its view
    expect(job.current).toEqual({
      status: 'ready',
      photos: 2,
      maestro: 4,
      reading: READING,
      progress: { step: 'ready', share: 1, lines: 4 },
    })
    expect(seen.map((j) => j?.status)).toEqual(['reading', 'reading', 'ready'])
  })

  it('tells no music apart from other failures', async () => {
    const { reader, calls } = manualReader()
    const job = photoReadingJob(reader)
    job.start([new Blob()], 3)
    calls[0]!.fail(new NoMusicFound())
    await tick()
    expect(job.current).toEqual({ status: 'no-music', photos: 1, maestro: 3 })
    job.start([new Blob()], 3)
    calls[1]!.fail(new Error('worker crashed'))
    await tick()
    expect(job.current).toMatchObject({ status: 'failed' })
  })

  it('stops: aborts the reading and ignores what it reports later', async () => {
    const { reader, calls } = manualReader()
    const job = photoReadingJob(reader)
    job.start([new Blob()], 3)
    job.stop()
    expect(calls[0]!.signal?.aborted).toBe(true)
    expect(job.current).toBeUndefined()
    calls[0]!.progress({ step: 'lines', photo: 1, share: 0.2, lines: 1 })
    calls[0]!.finish(READING)
    await tick()
    expect(job.current).toBeUndefined()
  })

  it('a new reading replaces the one before', async () => {
    const { reader, calls } = manualReader()
    const job = photoReadingJob(reader)
    job.start([new Blob()], 3)
    job.start([new Blob(), new Blob(), new Blob()], 3)
    expect(calls[0]!.signal?.aborted).toBe(true)
    calls[0]!.finish(READING)
    await tick()
    expect(job.current).toMatchObject({ status: 'reading', photos: 3 })
  })

  describe('picking up a kept reading', () => {
    const kept: ReadingProgress = { step: 'notes', photo: 2, share: 0.6, lines: 6, line: 5 }
    const lines = [1, 2, 3, 4].map((line) => ({ line, tokens: ['|'], confidence: 0.9 }))

    it('gives the reader its finished lines and shows the kept progress until it finds its place', () => {
      const { reader, calls } = manualReader()
      const finished: unknown[] = []
      const read = reader.read
      reader.read = (...args) => {
        finished.push(args[4])
        return read(...args)
      }
      const job = photoReadingJob(reader)
      job.start([new Blob(), new Blob()], 7, { progress: { ...kept, finished: lines[3] }, lines })
      expect(finished).toEqual([lines])
      // the ring at the kept share, never back to 0
      expect(job.current).toEqual({
        status: 'reading',
        photos: 2,
        maestro: 7,
        progress: { step: 'notes', photo: 2, share: 0.6, lines: 6, line: 5 },
        pickedUp: { lines: 4, loading: true },
      })
      // the steps before are found again quietly
      calls[0]!.progress({ step: 'lines', photo: 1, share: 0.2, lines: 3 })
      calls[0]!.progress({ step: 'notes', photo: 1, share: 0.5, lines: 6, line: 4 })
      expect(job.current).toMatchObject({ progress: { share: 0.6, line: 5 }, pickedUp: { loading: true } })
      // the half-read line 5 starts again from its beginning
      calls[0]!.progress({ step: 'notes', photo: 2, share: 0.6, lines: 6, line: 5 })
      expect(job.current).toMatchObject({ progress: { share: 0.6, line: 5 }, pickedUp: { lines: 4, loading: false } })
      calls[0]!.progress({ step: 'notes', photo: 2, share: 0.7, lines: 6, line: 6 })
      expect(job.current).toMatchObject({ progress: { line: 6 }, pickedUp: { loading: false } })
    })

    it('a later step counts as found, and a finished line is never held back', () => {
      expect(caughtUp({ step: 'checking', share: 0.95, lines: 6 }, kept)).toBe(true)
      expect(caughtUp({ step: 'notes', share: 0.55, lines: 6 }, kept)).toBe(false)
      expect(caughtUp({ step: 'notes', share: 0.55, lines: 6, finished: lines[0] }, kept)).toBe(true)
    })

    it('restores a reading waiting to be previewed', () => {
      const { reader, calls } = manualReader()
      const job = photoReadingJob(reader)
      job.restore(4, 7, READING, kept)
      expect(calls).toHaveLength(0)
      expect(job.current).toEqual({
        status: 'ready',
        photos: 4,
        maestro: 7,
        reading: READING,
        progress: { step: 'ready', share: 1, lines: 6 },
      })
    })
  })
})

describe('PDF pages and photos in one import', () => {
  it('counts what an import holds, pages first', () => {
    expect(countLabel({ pages: 5, photos: 1 })).toBe('5 pages and 1 photo')
    expect(countLabel({ pages: 1, photos: 0 })).toBe('1 page')
    expect(countLabel({ pages: 0, photos: 4 })).toBe('4 photos')
    expect(pageLabel(2, 6)).toBe('Page 2 of 6')
    expect(placeLabel({ pages: 5, photos: 0 }, 2)).toBe('Page 2 of 5')
    expect(placeLabel({ pages: 0, photos: 4 }, 2)).toBe('Photo 2 of 4')
    expect(placeLabel({ pages: 5, photos: 1 }, 6)).toBe('6 of 6')
  })

  it('leaves out a PDF page with no music until it is included', () => {
    const none = { lines: [], warning: 'no-music' as const }
    expect(leftOut({ page: 1, check: none })).toBe(true)
    expect(leftOut({ page: 1, check: none, included: true })).toBe(false)
    expect(leftOut({ page: 1 })).toBe(false) // still being checked
    expect(leftOut({ page: 2, check: { lines: [], warning: 'blurry' } })).toBe(false)
    expect(leftOut({ check: none })).toBe(false) // a photo is always read
  })
})

describe('readingView', () => {
  const source = { pdfs: [], pages: 0, photos: 2, leftOut: 0, names: ['Photo 1', 'Photo 2'] }
  it('says where the current step is and what the steps before found', () => {
    const view = readingView(
      {
        step: 'notes',
        share: 0.5,
        lines: 3,
        line: 2,
        seen: [{ pages: 1, lines: [{ measures: 4, done: true }, { measures: 2 }] }, { pages: 1, lines: [{ measures: 0 }] }],
      },
      source,
    )
    expect(view.stage).toBe('Writing the notes · 50%')
    expect(view.steps.map((s) => [s.state, s.meta])).toEqual([
      ['done', '3 lines in 2 photos'],
      ['now', 'Line 2 of 3 · 2 measures so far'],
      ['waiting', ''],
    ])
  })
  it('sums up at Ready', () => {
    const view = readingView(
      { step: 'ready', share: 1, lines: 2, seen: [{ pages: 1, lines: [{ measures: 4, done: true, off: [1] }, { measures: 3, done: true, off: [] }] }] },
      source,
    )
    expect(view.stage).toBe('Ready · 2 lines, 7 measures, 1 to look at')
    expect(view.steps.every((s) => s.state === 'done')).toBe(true)
    expect(view.steps[2]!.meta).toBe('1 measure to look at')
  })
})

describe('readSource', () => {
  it('reads the pages not left out and the photos, named by their places', () => {
    const pdf = { name: 'a.pdf', pages: 2 }
    const all = [
      { pdf, page: 1 },
      { pdf, page: 2, check: { lines: [], warning: 'no-music' as const } },
      {},
      { pasted: 'Pasted screenshot' },
    ]
    const { read, source } = readSource(all)
    expect(read).toEqual([all[0], all[2], all[3]])
    expect(source).toEqual({ pdfs: ['a.pdf'], pages: 1, photos: 2, leftOut: 1, names: ['Page 1', 'Photo 1', 'Photo 2'] })
    expect(all.map((e) => entryName(e, all))).toEqual(['Page 1 of 2', 'Page 2 of 2', 'Photo 1', 'Pasted screenshot'])
  })
})

describe('keptProgress', () => {
  const seen = [
    { pages: 1, lines: [{ measures: 4, done: true }, { measures: 4, done: true }] },
    { pages: 1, lines: [{ measures: 2 }] },
  ]
  it('goes on at the line after the one just finished, on its photo', () => {
    const progress: ReadingProgress = { step: 'notes', share: 0.5, lines: 3, line: 2, photo: 1, seen, finished: { line: 2, tokens: [], confidence: 1 } }
    expect(keptProgress(progress)).toMatchObject({ line: 3, photo: 2 })
  })
  it('goes on at the first line left when a later one was finished before it', () => {
    const left = [{ pages: 1, lines: [{ measures: 1 }, { measures: 4, done: true }, { measures: 0 }] }]
    const progress: ReadingProgress = { step: 'notes', share: 0.3, lines: 3, line: 1, photo: 1, seen: left, finished: { line: 2, tokens: [], confidence: 1 } }
    expect(keptProgress(progress)).toMatchObject({ line: 1, photo: 1 })
  })
  it('keeps the line when none was finished', () => {
    const progress: ReadingProgress = { step: 'notes', share: 0.4, lines: 3, line: 2, seen }
    expect(keptProgress(progress)).toMatchObject({ line: 2, photo: 1 })
  })
})

describe('a reading that stands still', () => {
  it('says what it waits for', () => {
    const at = { step: 'photos', share: 0, lines: 0 } as const
    expect(waitingLabel(at)).toBe('')
    expect(waitingLabel({ ...at, waiting: 'connection' })).toBe('Waiting for a connection')
    expect(waitingLabel({ ...at, waiting: { ahead: 1 } })).toBe('Waiting for 1 other reading')
    expect(waitingLabel({ ...at, waiting: { ahead: 3 } })).toBe('Waiting for 3 other readings')
  })

  it('picked up, shows the wait where it was, and doesn’t keep it', () => {
    let report!: (p: ReadingProgress) => void
    const job = photoReadingJob({ read: (_n, _photos, onProgress) => ((report = onProgress), new Promise(() => {})) })
    const kept: ReadingProgress = { step: 'notes', share: 0.6, lines: 3 }
    job.start([new Blob()], 8, { progress: kept, lines: [] })
    report({ step: 'photos', share: 0, lines: 0, waiting: { ahead: 1 } })
    expect(job.current).toMatchObject({ progress: { ...kept, waiting: { ahead: 1 } }, pickedUp: { loading: true } })
    expect(keptProgress({ ...kept, waiting: 'connection' })).toEqual(kept)
  })
})

it('tells the limit of a reading, and what helps when one fails', () => {
  expect(arrangeNote(10)).toBe('Maestro can misread notes, so check the score after importing. Photos are read on our servers, then deleted.')
  expect(arrangeNote(15)).toBe('Maestro reads up to 10 at a time. Leave out 5 or more.')
  expect(failedReading(new TooLarge())).toMatchObject({ again: false, body: expect.stringContaining('too large') })
  expect(failedReading(new Error('Maestro can’t be reached'))).toMatchObject({ again: true, body: expect.stringContaining('reached') })
  expect(failedReading(new Error('The backend answered 400')).again).toBe(true)
})
