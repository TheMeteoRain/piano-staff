import { describe, expect, it } from 'vitest'
import {
  exportSummary,
  extension,
  fileTitle,
  exportZipName,
  readExportFormats,
  sizeLabel,
  uniqueNames,
} from '../src/export'

const day = new Date(2026, 9, 27)

describe('export file names', () => {
  it('keeps a title as the file name, without what file systems refuse', () => {
    expect(fileTitle('Clair de lune')).toBe('Clair de lune')
    expect(fileTitle('Nocturne: Op. 9/2 "easy"')).toBe('Nocturne Op. 9 2 easy')
    expect(fileTitle('  ..hidden')).toBe('hidden')
    expect(fileTitle('???')).toBe('Untitled')
  })

  it('numbers repeated names', () => {
    expect(uniqueNames(['Minuet', 'Prelude', 'minuet', 'Minuet'])).toEqual([
      'Minuet',
      'Prelude',
      'minuet (2)',
      'Minuet (3)',
    ])
  })

  it('names a .zip by the day, never by a piece', () => {
    expect(exportZipName(day)).toBe('Music export 2026-10-27.zip')
  })

  it('names what downloads before it starts', () => {
    const one = ['Clair de lune']
    expect(exportSummary(one, ['pdf'], 'png', day)).toBe('Clair de lune.pdf')
    expect(exportSummary(one, ['midi'], 'png', day)).toBe('Clair de lune.mid')
    expect(exportSummary(one, ['pdf', 'musicxml'], 'png', day)).toBe(
      'Music export 2026-10-27.zip · 2 files',
    )
    // page images are a file per page: counted once drawn
    expect(exportSummary(one, ['images'], 'svg', day)).toBe(
      'Music export 2026-10-27.zip',
    )
    expect(exportSummary(['A', 'B'], ['pdf', 'mei'], 'png', day)).toBe(
      'Music export 2026-10-27.zip · 4 files',
    )
  })

  it('gives each format its extension', () => {
    expect(extension('mxl', 'png')).toBe('mxl')
    expect(extension('images', 'svg')).toBe('svg')
  })

  it('says sizes in KB and MB', () => {
    expect(sizeLabel(4_812_000)).toBe('4.8 MB')
    expect(sizeLabel(320_400)).toBe('320 KB')
    expect(sizeLabel(12)).toBe('1 KB')
  })
})

describe('the formats chosen', () => {
  it('reads them in list order and drops unknown names', () => {
    expect(readExportFormats('mei,pdf,wav')).toEqual(['pdf', 'mei'])
    expect(readExportFormats('')).toEqual([])
  })
})
