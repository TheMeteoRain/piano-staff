import { describe, expect, it } from 'vitest'
import type { PhotoReading } from '@piano-staff/core'
import { captureId, captureManifest, type CaptureSession } from './capture-manifest'

const T = Date.UTC(2026, 9, 26, 10, 15, 0, 123)
const crop = (n: number) => new Blob([`crop ${n}`], { type: 'image/png' })

const reading: PhotoReading = {
  musicxml: '<score-partwise/>',
  lines: [
    { photo: 1, line: 1, bars: [1, 2], crop: crop(1), confidence: 0.93 },
    { photo: 2, line: 2, bars: [3, 4], crop: crop(2), confidence: 0.42 },
  ],
  repeated: 1,
  trace: {
    reader: 'Maestro 3 · omr-v3',
    steps: [
      { step: 'lines', photo: 1, start: T + 100, end: T + 900 },
      { step: 'notes', photo: 2, start: T + 900, end: T + 4900 },
    ],
    pages: [{ photo: 1, page: 1, tilt: 1.3, straightened: true, staves: 4, systems: [2, 2] }],
    lines: [
      { photo: 1, line: 1, tokens: ['S1', '|'], confidence: 0.93, repeated: false },
      { photo: 2, line: 1, tokens: ['S1', '|'], confidence: 0.9, repeated: true },
      { photo: 2, line: 2, tokens: ['S1', 'p:C5', 'd:1', '|'], confidence: 0.42, repeated: false },
    ],
  },
}

const session: CaptureSession = {
  id: captureId(T, () => 0.5),
  traceId: '0af7651916cd43dd8448eb211c80319c',
  startedAt: T,
  endedAt: T + 9000,
  photos: [
    { name: 'Photo 1', blob: new Blob(['jpeg'], { type: 'image/jpeg' }), check: { lines: [], warning: 'blurry' }, checked: [T - 2000, T - 800] },
    { name: 'Pasted screenshot', blob: new Blob(['png'], { type: 'image/png' }) },
  ],
  pdfs: [],
  steps: [],
  reading,
  outcome: 'added',
  preview: { bars: [{ bar: 4, beats: 3, of: 4, meter: '4/4' }], unsure: [reading.lines[1]!] },
  added: { title: 'Sonata', composer: 'Mozart', pieceId: 'p-1' },
  device: { userAgent: 'test', cores: 8, screen: { width: 390, height: 844, pixelRatio: 3 } },
  appVersion: '0.8.1',
}

describe('the capture of one photo import', () => {
  it('names its folder by start time and a short id', () => {
    expect(captureId(T, () => 0.5)).toBe('2026-10-26T10-15-00-123Z-iiiiii')
  })

  it('lists photos, every line read, the timings and the outcome', () => {
    const { manifest, files } = captureManifest(session)
    expect(manifest).toMatchObject({
      capture: '2026-10-26T10-15-00-123Z-iiiiii',
      traceId: session.traceId,
      totalMs: 9000,
      outcome: 'added',
      app: { version: '0.8.1', reader: 'Maestro 3 · omr-v3' },
      photos: [
        { file: 'photos/photo-1.jpg', name: 'Photo 1', check: { warning: 'blurry', ms: 1200 } },
        { file: 'photos/photo-2.png', name: 'Pasted screenshot' },
      ],
      steps: [
        { step: 'lines', photo: 1, ms: 800 },
        { step: 'notes', photo: 2, ms: 4000 },
      ],
      pages: [{ tilt: 1.3, straightened: true }],
      lines: [
        { photo: 1, line: 1, repeated: false, tokenCount: 2, confidence: 0.93, bars: [1, 2], crop: 'crops/p1-l1.png' },
        { photo: 2, line: 1, repeated: true, tokenCount: 2 },
        { photo: 2, line: 2, repeated: false, tokenCount: 4, confidence: 0.42, crop: 'crops/p2-l2.png' },
      ],
      repeated: 1,
      preview: { barsOff: [{ bar: 4 }], unsureLines: [{ photo: 2, line: 2 }] },
      result: { file: 'result.musicxml', title: 'Sonata', composer: 'Mozart', pieceId: 'p-1' },
    })
    expect(manifest.lines[1]).not.toHaveProperty('crop')
    expect(files.map((f) => f.path)).toEqual([
      'photos/photo-1.jpg',
      'photos/photo-2.png',
      'crops/p1-l1.png',
      'crops/p2-l2.png',
      'result.musicxml',
    ])
  })

  it('keeps what is known when the reading stopped before a result', () => {
    const { manifest, files } = captureManifest({
      ...session,
      reading: undefined,
      preview: undefined,
      added: undefined,
      outcome: 'stopped',
      steps: [{ step: 'lines', photo: 1, start: T, end: T + 300 }],
    })
    expect(manifest).toMatchObject({ outcome: 'stopped', steps: [{ step: 'lines', ms: 300 }], lines: [] })
    expect(manifest).not.toHaveProperty('result')
    expect(files.map((f) => f.path)).toEqual(['photos/photo-1.jpg', 'photos/photo-2.png'])
  })
})

describe('the capture of a PDF import', () => {
  const page = (n: number) => new Blob([`page ${n}`], { type: 'image/png' })
  const pdf = new Blob(['%PDF-1.7'], { type: 'application/pdf' })
  const blank = { lines: [], warning: 'no-music' as const }

  it('keeps the PDF, the pages read as photos and the pages left out', () => {
    const { manifest, files } = captureManifest({
      ...session,
      photos: [
        { name: 'Page 2 of 3', blob: page(2), pdf: 1, page: 2 },
        { name: 'Page 3 of 3', blob: page(3), pdf: 1, page: 3 },
        { name: 'Photo 1', blob: new Blob(['jpeg'], { type: 'image/jpeg' }) },
      ],
      pdfs: [
        {
          name: 'Clair de lune.pdf',
          file: pdf,
          width: 2000,
          height: 2829,
          opened: [T - 3000, T - 1800],
          pages: [
            { page: 1, image: page(1), leftOut: true, included: false, check: blank },
            { page: 2, image: page(2), leftOut: false, included: false },
            { page: 3, image: page(3), leftOut: false, included: true, check: blank },
          ],
        },
      ],
    })
    expect(manifest.photos[0]).toMatchObject({ file: 'photos/photo-1.png', name: 'Page 2 of 3', pdf: 1, page: 2 })
    expect(manifest.pdfs).toEqual([
      {
        file: 'source/Clair de lune.pdf',
        name: 'Clair de lune.pdf',
        bytes: 8,
        pages: 3,
        render: { width: 2000, height: 2829, ms: 1200 },
        pageList: [
          { page: 1, leftOut: true, included: false, file: 'pages/pdf-1-page-1.png', check: blank },
          { page: 2, leftOut: false, included: false, photo: 1 },
          { page: 3, leftOut: false, included: true, photo: 2, check: blank },
        ],
      },
    ])
    expect(files.map((f) => f.path)).toEqual(
      expect.arrayContaining(['source/Clair de lune.pdf', 'pages/pdf-1-page-1.png', 'photos/photo-3.jpg']),
    )
  })
})
