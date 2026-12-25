import { describe, expect, it } from 'vitest'
import {
  importScore,
  importSummary,
  type ImportError,
  type ImportStep,
  type LoadedScore,
  type ScoreStore,
} from '@piano-staff/core'
import { fakeNotationRenderer, memoryScoreStore } from '../src'

const score = (title: string, bars = 4): LoadedScore => ({
  title,
  composer: 'Erik Satie',
  pageCount: 1,
  parts: ['rh', 'lh'],
  onsets: [],
  playback: {
    notes: [],
    beats: [],
    durationMs: 1000,
    measures: Array.from({ length: bars }, (_, i) => ({
      index: i + 1,
      startMs: i * 250,
      id: `m${i + 1}`,
      label: String(i + 1),
    })),
  },
})
const file = (name: string) => ({
  name,
  read: async () => Uint8Array.from([1, 2, 3]).buffer,
})
const failure = (promise: Promise<unknown>) =>
  promise.then(
    () => undefined,
    (error: ImportError) => error.reason,
  )

describe('importScore', () => {
  it('reads, checks and saves the score with its title and composer', async () => {
    const scores = memoryScoreStore()
    const steps: ImportStep[] = []
    const piece = await importScore(
      { notation: fakeNotationRenderer(score('Gymnopédie No. 1')), scores },
      file('gymnopedie.mxl'),
      { onStep: (step) => steps.push(step) },
    )
    expect(steps).toEqual(['reading', 'checking', 'saving'])
    expect(piece).toMatchObject({
      title: 'Gymnopédie No. 1',
      composer: 'Erik Satie',
      bars: '4',
    })
    expect(await scores.list()).toEqual([piece])
  })

  it('saves what the preview confirms, or nothing', async () => {
    const scores = memoryScoreStore()
    const ports = { notation: fakeNotationRenderer(score('Gymnopedie')), scores }
    const piece = await importScore(ports, file('g.mxl'), {
      confirm: async ({ details }) => {
        expect(details).toEqual({ title: 'Gymnopedie', composer: 'Erik Satie' })
        return { title: 'Gymnopédie No. 1', composer: ' Satie ' }
      },
    })
    expect(piece).toMatchObject({ title: 'Gymnopédie No. 1', composer: 'Satie' })
    expect(
      await importScore(ports, file('g.mxl'), { confirm: async () => undefined }),
    ).toBeUndefined()
    expect(await scores.list()).toHaveLength(1)
  })

  it('sums up a score for the preview', () => {
    expect(importSummary(score('x', 78))).toEqual({
      bars: '78',
      bpm: undefined,
      quarters: undefined,
      parts: 'Piano · RH, LH',
    })
    const song = {
      ...score('x', 2),
      parts: ['other', 'rh', 'lh'] as LoadedScore['parts'],
    }
    song.playback.beats = [
      { timeMs: 0, downbeat: true },
      { timeMs: 909, downbeat: false },
    ]
    expect(importSummary(song)).toMatchObject({
      bpm: 66,
      quarters: 1,
      parts: 'Piano · RH, LH + 1 staff',
    })
    expect(importSummary({ ...score('x'), parts: ['other'] }).parts).toBe(
      '1 staff',
    )
    expect(
      importSummary({ ...score('x'), key: 'D major', meter: '3/4' }),
    ).toMatchObject({ key: 'D major', meter: '3/4' })
  })

  it('names an untitled score after the file', async () => {
    const piece = await importScore(
      { notation: fakeNotationRenderer(score('')), scores: memoryScoreStore() },
      file('Clair de lune.musicxml'),
    )
    expect(piece?.title).toBe('Clair de lune')
  })

  it('rejects files that are not MusicXML without reading them', async () => {
    let read = false
    const reason = await failure(
      importScore(
        {
          notation: fakeNotationRenderer(score('x')),
          scores: memoryScoreStore(),
        },
        {
          name: 'scan.pdf',
          read: async () => ((read = true), new ArrayBuffer(1)),
        },
      ),
    )
    expect(reason).toBe('unreadable')
    expect(read).toBe(false)
  })

  it('reports an unreadable score and saves nothing', async () => {
    const scores = memoryScoreStore()
    const broken = {
      load: async () => {
        throw new Error('This file is not a score Verovio can read')
      },
    }
    expect(
      await failure(
        importScore({ notation: broken, scores }, file('broken.mxl')),
      ),
    ).toBe('unreadable')
    expect(
      await failure(
        importScore(
          { notation: fakeNotationRenderer(score('Empty', 0)), scores },
          file('empty.mxl'),
        ),
      ),
    ).toBe('unreadable')
    expect(await scores.list()).toEqual([])
  })

  it('tells a full device apart from other save errors', async () => {
    const failing = (error: Error): ScoreStore => ({
      ...memoryScoreStore(),
      add: async () => {
        throw error
      },
    })
    const quota = new DOMException('full', 'QuotaExceededError')
    const notation = fakeNotationRenderer(score('A'))
    expect(
      await failure(
        importScore({ notation, scores: failing(quota) }, file('a.mxl')),
      ),
    ).toBe('storage-full')
    expect(
      await failure(
        importScore(
          { notation, scores: failing(new Error('disk on fire')) },
          file('a.mxl'),
        ),
      ),
    ).toBe('not-saved')
  })

  it('saves nothing when cancelled before saving', async () => {
    const scores = memoryScoreStore()
    const cancel = new AbortController()
    const piece = await importScore(
      {
        notation: {
          load: async () => {
            cancel.abort()
            return score('A')
          },
        },
        scores,
      },
      file('a.mxl'),
      { signal: cancel.signal },
    )
    expect(piece).toBeUndefined()
    expect(await scores.list()).toEqual([])
  })
})
