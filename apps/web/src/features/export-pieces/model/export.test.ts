import { describe, expect, it, vi } from 'vitest'
import {
  newPiece,
  type ExportFile,
  type SavedFile,
  type ScoreExporter,
} from '@piano-staff/core'
import { exportPieces, shareReady, stopExport, useExportJob } from './export'

/** `sharing`: what the share panel does with a file */
function fakeExporter(
  fail: string[] = [],
  sharing: 'takes' | 'closed' | 'expired' | 'refuses' = 'takes',
) {
  const saved: SavedFile[] = []
  const shared: SavedFile[] = []
  const zipped: ExportFile[][] = []
  const exporter: ScoreExporter = {
    async export(_file, format, { name }) {
      if (fail.includes(format)) throw new Error('no')
      return [{ name: `${name}.${format}`, data: new Uint8Array(3), type: 'x' }]
    },
    async zip(name, files) {
      zipped.push(files)
      return { name, data: new Uint8Array(10), type: 'application/zip' }
    },
    save: async (file) => void saved.push(file),
    canShare: () => true,
    async share(file) {
      if (sharing === 'expired') throw new DOMException('too late', 'NotAllowedError')
      if (sharing === 'refuses') throw new DOMException('no', 'DataError')
      if (sharing === 'closed') throw new DOMException('closed', 'AbortError')
      shared.push(file)
    },
  }
  return { exporter, saved, shared, zipped }
}

async function library(...titles: string[]) {
  const pieces = titles.map((title) =>
    newPiece({ title, composer: '', scoreHash: title, bars: '1', source: 'file' }),
  )
  const scores = { file: async () => new ArrayBuffer(1), patches: async () => [] }
  return { scores, pieces }
}

const day = new Date(2026, 9, 27)

const countUsage = vi.fn()

describe('exporting pieces', () => {
  it('downloads one piece in one format as that file', async () => {
    const { scores, pieces } = await library('Clair de lune')
    const { exporter, saved, zipped } = fakeExporter()
    await exportPieces({ scores, exporter, countUsage }, pieces, ['pdf'], 'png', { today: day })
    expect(saved.map((f) => f.name)).toEqual(['Clair de lune.pdf'])
    expect(zipped).toEqual([])
  })

  it('packs one piece in several formats into its .zip', async () => {
    const { scores, pieces } = await library('Clair de lune')
    const { exporter, saved, zipped } = fakeExporter()
    await exportPieces(
      { scores, exporter, countUsage },
      pieces,
      ['pdf', 'musicxml'],
      'png',
      { today: day },
    )
    expect(saved.map((f) => f.name)).toEqual(['Music export 2026-10-27.zip'])
    expect(zipped[0]!.map((f) => f.name)).toEqual([
      'Clair de lune.pdf',
      'Clair de lune.musicxml',
    ])
  })

  it('puts each of several pieces in its own folder, and a failure never stops the others', async () => {
    const { scores, pieces } = await library('Minuet', 'Prelude', 'Minuet')
    const { exporter, saved, zipped } = fakeExporter(['pdf'])
    vi.spyOn(console, 'warn').mockImplementation(() => {})
    const job = await exportPieces(
      { scores, exporter, countUsage },
      pieces,
      ['pdf', 'mei'],
      'png',
      { today: day },
    )
    expect(zipped[0]!.map((f) => f.name)).toEqual([
      'Minuet/Minuet.mei',
      'Prelude/Prelude.mei',
      'Minuet (2)/Minuet (2).mei',
    ])
    expect(saved[0]!.name).toBe('Music export 2026-10-27.zip')
    expect(job.failures.map((f) => [f.piece.title, f.format])).toEqual([
      ['Minuet', 'pdf'],
      ['Prelude', 'pdf'],
      ['Minuet', 'pdf'],
    ])
    expect(job.saved).toEqual({
      name: 'Music export 2026-10-27.zip',
      files: 3,
      bytes: 10,
    })
  })

  it('downloads the formats that worked for one piece and lists the failed ones', async () => {
    const { scores, pieces } = await library('Clair de lune')
    const { exporter, saved, zipped } = fakeExporter(['midi'])
    vi.spyOn(console, 'warn').mockImplementation(() => {})
    const job = await exportPieces(
      { scores, exporter, countUsage },
      pieces,
      ['pdf', 'midi'],
      'png',
      { today: day },
    )
    expect(saved.map((f) => f.name)).toEqual(['Clair de lune.pdf'])
    expect(job.failures.map((f) => f.format)).toEqual(['midi'])

    await exportPieces(
      { scores, exporter, countUsage },
      pieces,
      ['pdf', 'musicxml', 'midi'],
      'png',
      { today: day },
    )
    expect(saved.at(-1)!.name).toBe('Music export 2026-10-27.zip')
    expect(zipped.at(-1)!.map((f) => f.name)).toEqual([
      'Clair de lune.pdf',
      'Clair de lune.musicxml',
    ])
  })

  it('downloads nothing when every format fails', async () => {
    const { scores, pieces } = await library('Clair de lune')
    const { exporter, saved } = fakeExporter(['midi'])
    vi.spyOn(console, 'warn').mockImplementation(() => {})
    const job = await exportPieces({ scores, exporter, countUsage }, pieces, ['midi'], 'png')
    expect(saved).toEqual([])
    expect(job.saved).toBeUndefined()
  })

  it('hands the file to the share panel, and downloads it where the panel won’t take it', async () => {
    const { scores, pieces } = await library('Clair de lune')
    const sharing = fakeExporter()
    const job = await exportPieces({ scores, exporter: sharing.exporter, countUsage }, pieces, ['pdf'], 'png', {
      share: true,
    })
    expect(sharing.shared.map((f) => f.name)).toEqual(['Clair de lune.pdf'])
    expect(sharing.saved).toEqual([])
    expect(job.saved?.shared).toBe(true)

    // closing the panel is the learner's choice: nothing downloads
    const closed = fakeExporter([], 'closed')
    await exportPieces({ scores, exporter: closed.exporter, countUsage }, pieces, ['pdf'], 'png', { share: true })
    expect(closed.saved).toEqual([])

    vi.spyOn(console, 'warn').mockImplementation(() => {})
    const refused = fakeExporter([], 'refuses')
    const downloaded = await exportPieces({ scores, exporter: refused.exporter, countUsage }, pieces, ['pdf'], 'png', {
      share: true,
    })
    expect(refused.saved.map((f) => f.name)).toEqual(['Clair de lune.pdf'])
    expect(downloaded.saved?.shared).toBeUndefined()
  })

  it('keeps the file ready to share when the tap is too long ago, and shares it on the next', async () => {
    const { scores, pieces } = await library('A', 'B')
    const expired = fakeExporter([], 'expired')
    const job = await exportPieces({ scores, exporter: expired.exporter, countUsage }, pieces, ['pdf'], 'png', {
      share: true,
      today: day,
    })
    expect(expired.saved).toEqual([])
    expect(job.saved).toBeUndefined()
    expect(job.ready?.files).toBe(2)
    expect(job.ready?.file.name).toBe('Music export 2026-10-27.zip')

    const { exporter, shared } = fakeExporter()
    await shareReady(exporter)
    expect(shared.map((f) => f.name)).toEqual(['Music export 2026-10-27.zip'])
    expect(useExportJob().value).toMatchObject({
      ready: undefined,
      saved: { files: 2, shared: true },
    })
  })

  it('stops between files and downloads nothing', async () => {
    const { scores, pieces } = await library('A', 'B')
    const { exporter, saved } = fakeExporter()
    const running = exportPieces(
      { scores, exporter, countUsage },
      pieces,
      ['pdf'],
      'png',
      { today: day },
    )
    expect(useExportJob().value?.status).toBe('exporting')
    stopExport()
    expect((await running).status).toBe('stopped')
    expect(saved).toEqual([])
    expect(useExportJob().value).toBeUndefined()
  })
})
