import { describe, expect, it } from 'vitest'
import {
  addedLabel,
  baseName,
  continueLine,
  factsLine,
  fileLabel,
  isScoreFileName,
  isStorageFull,
  keyName,
  librarySummary,
  libraryStorageLabel,
  libraryView,
  matchesSearch,
  newPiece,
  pieceDetails,
  pieceMeta,
  stageCounts,
  stageSort,
  rowFact,
  type LibraryQuery,
  type PracticeRecord,
} from '../src'

const piece = (title: string, composer: string, at: string) =>
  newPiece({ title, composer, scoreHash: title, source: 'new', bars: '1' }, new Date(at))

const elise = piece('Für Elise', 'Ludwig van Beethoven', '2026-10-01')
const prelude = piece('Prelude in C major, BWV 846', 'J. S. Bach', '2026-10-03')
const minuet = piece('Minuet in G', 'Christian Petzold', '2026-10-02')
const pieces = [elise, prelude, minuet]
const query = (q: Partial<LibraryQuery>): LibraryQuery => ({
  search: '',
  stage: 'all',
  sort: 'added',
  ...q,
})

describe('matchesSearch', () => {
  it('matches title and composer without case or accents', () => {
    expect(matchesSearch(elise, 'fur')).toBe(true)
    expect(matchesSearch(elise, 'BEETHOVEN')).toBe(true)
    expect(matchesSearch(elise, 'Rachmaninoff')).toBe(false)
  })

  it('needs every word, in any order and field', () => {
    expect(matchesSearch(prelude, 'bach prelude')).toBe(true)
    expect(matchesSearch(prelude, 'bach minuet')).toBe(false)
  })

  it('matches everything on an empty or blank search', () => {
    expect(matchesSearch(elise, '')).toBe(true)
    expect(matchesSearch(elise, '   ')).toBe(true)
  })
})

describe('stageCounts', () => {
  it('starts a written piece in Learning, an imported or read one in Backlog', () => {
    expect(stageCounts(pieces)).toEqual({
      all: 3,
      learning: 3,
      backlog: 0,
      done: 0,
    })
    const imported = newPiece({ title: 'A', composer: '', scoreHash: 'a', source: 'file', bars: '1' })
    const read = newPiece({ title: 'B', composer: '', scoreHash: 'b', source: { maestro: 8 }, bars: '1' })
    expect([imported.stage, read.stage]).toEqual(['backlog', 'backlog'])
  })

  it('counts each piece in its own stage', () => {
    expect(
      stageCounts([{ ...elise, stage: 'done' }, { ...prelude, stage: 'backlog' }, minuet]),
    ).toEqual({ all: 3, learning: 1, backlog: 1, done: 1 })
  })
})

describe('libraryView', () => {
  it('sorts newest first by default', () => {
    expect(libraryView(pieces, query({}))).toEqual([prelude, minuet, elise])
  })

  it('sorts by title and by composer', () => {
    expect(libraryView(pieces, query({ sort: 'title' }))).toEqual([
      elise,
      minuet,
      prelude,
    ])
    expect(libraryView(pieces, query({ sort: 'composer' }))).toEqual([
      // by surname: Bach, Beethoven, Petzold
      prelude,
      elise,
      minuet,
    ])
  })

  it('filters by search and stage', () => {
    expect(libraryView(pieces, query({ search: 'bwv' }))).toEqual([prelude])
    expect(libraryView(pieces, query({ stage: 'done' }))).toEqual([])
    expect(libraryView(pieces, query({ stage: 'learning' }))).toHaveLength(3)
    const later = { ...minuet, stage: 'backlog' as const }
    expect(libraryView([elise, later], query({ stage: 'backlog' }))).toEqual([later])
  })

  it('sorts Backlog newest first and the other stages by last practised', () => {
    expect(stageSort('backlog')).toBe('added')
    expect(stageSort('learning')).toBe('practised')
    expect(stageSort('all')).toBe('practised')
  })

  it('leaves the input order alone', () => {
    libraryView(pieces, query({ sort: 'title' }))
    expect(pieces).toEqual([elise, prelude, minuet])
  })
})

const practised = (p: { id: string }, at: Date) =>
  [p.id, { pieceId: p.id, practisedAt: at.toISOString() } as PracticeRecord] as const

describe('last practised', () => {
  const now = new Date(2026, 9, 24, 9, 30)
  const records = new Map([
    practised(elise, new Date(2026, 9, 20)),
    practised(minuet, new Date(2026, 9, 24, 8)),
  ])

  it('sorts the most recently practised first, then the rest newest first', () => {
    expect(libraryView(pieces, query({ sort: 'practised' }), records)).toEqual([
      minuet,
      elise,
      prelude,
    ])
  })

  it('sums up the library from the data it has', () => {
    expect(librarySummary([elise], new Map(), now)).toBe('1 score · 1 learning')
    expect(librarySummary(pieces, new Map([records.get(elise.id)!].map((r) => [r.pieceId, r])), now)).toBe(
      '3 scores · 3 learning',
    )
    expect(librarySummary(pieces, records, now)).toBe(
      '3 scores · 3 learning · practised today',
    )
    const done = pieces.map((p) => ({ ...p, stage: 'done' as const }))
    expect(librarySummary(done, records, now)).toBe('3 scores · practised today')
  })

  it('counts the backlog in Backlog', () => {
    const later = [{ ...elise, stage: 'backlog' as const }, prelude, minuet]
    expect(librarySummary(later, records, now, 'backlog')).toBe(
      '3 scores · 1 in backlog',
    )
    expect(librarySummary(pieces, records, now, 'backlog')).toBe('3 scores')
  })
})

describe('pieceMeta', () => {
  it('names the composer and the measures', () => {
    expect(pieceMeta({ ...elise, bars: '103' })).toBe(
      'Ludwig van Beethoven · 103\u00a0measures',
    )
    expect(pieceMeta({ ...elise, composer: '', bars: '1' })).toBe('1\u00a0measure')
    expect(pieceMeta({ ...elise, bars: '9', arranger: 'Bo Ek', facts: { keys: [], arranger: 'Ann Lee' } })).toContain('arr.\u00a0Bo Ek')
    expect(pieceMeta({ ...elise, bars: '9', arranger: '', facts: { keys: [], arranger: 'Ann Lee' } })).not.toContain('arr.')
    expect(pieceMeta({ ...elise, bars: '9', facts: { keys: [], arranger: 'Ann Lee' } })).toBe(
      'Ludwig van Beethoven · arr.\u00a0Ann Lee · 9\u00a0measures',
    )
  })
})

describe('factsLine', () => {
  const facts = { keys: ['E♭ major', 'C minor'], time: '3/4', tempo: { bpm: 72, quarters: 1 } }
  it('joins the key, time and tempo the score states', () => {
    expect(factsLine(facts)).toBe('E♭ major · 3/4 · 72 bpm')
    expect(factsLine(facts, { tempo: false })).toBe('E♭ major · 3/4')
    expect(factsLine({ keys: [], time: '4/4' })).toBe('4/4')
    expect(factsLine({ keys: [] })).toBe('')
    expect(factsLine(undefined)).toBe('')
  })
})

describe('rowFact', () => {
  const now = new Date(2026, 9, 24, 9, 30)
  const record = {
    practisedAt: new Date(2026, 9, 23, 18).toISOString(),
    loop: null,
  } as PracticeRecord
  it('names the last loop, short', () => {
    expect(
      rowFact({ ...record, loop: { from: 8, to: 11, label: '9–12' } }, now),
    ).toBe('loop 9–12')
  })
  it('names the day the piece was practised when it has no loop, never the time', () => {
    const at = (d: number, h = 18) =>
      rowFact({ ...record, practisedAt: new Date(2026, 9, d, h).toISOString() }, now)
    expect(at(24, 8)).toBe('today')
    expect(at(23)).toBe('yesterday')
    expect(at(19)).toBe('Mon')
    expect(at(12)).toBe('12 Oct')
  })
})

describe('continueLine', () => {
  const now = new Date(2026, 9, 24, 9, 30)
  const at = (d: number, h: number, m = 0) =>
    continueLine(
      {
        bar: '16',
        lastBar: '78',
        practisedAt: new Date(2026, 9, d, h, m).toISOString(),
      } as PracticeRecord,
      now,
    )
  it('names the measure and the day, and the time when it was today', () => {
    expect(at(24, 8, 5)).toEqual({
      detail: 'measure 16 of 78 · today',
      time: ', 08:05',
    })
    expect(at(23, 18)).toEqual({
      detail: 'measure 16 of 78 · yesterday',
      time: '',
    })
    expect(at(21, 18).detail).toBe('measure 16 of 78 · 3 days ago')
    expect(at(12, 18).detail).toBe('measure 16 of 78 · 12 Oct')
  })
})

describe('addedLabel', () => {
  const now = new Date(2026, 9, 24, 9, 30)
  it('names today and yesterday by calendar day', () => {
    expect(addedLabel(new Date(2026, 9, 24, 0, 5).toISOString(), now)).toBe(
      'Added today',
    )
    expect(addedLabel(new Date(2026, 9, 23, 23, 50).toISOString(), now)).toBe(
      'Added yesterday',
    )
  })

  it('gives the date, with the year only when it differs', () => {
    expect(addedLabel(new Date(2026, 9, 12).toISOString(), now)).toBe(
      'Added 12 Oct',
    )
    expect(addedLabel(new Date(2025, 11, 3).toISOString(), now)).toBe(
      'Added 3 Dec 2025',
    )
  })
})

describe('import helpers', () => {
  it('accepts MusicXML file names only', () => {
    expect(isScoreFileName('Clair de lune.MXL')).toBe(true)
    expect(isScoreFileName('a.musicxml')).toBe(true)
    expect(isScoreFileName('a.xml')).toBe(true)
    expect(isScoreFileName('a.pdf')).toBe(false)
    expect(isScoreFileName('mxl')).toBe(false)
  })

  it('describes the chosen file', () => {
    expect(fileLabel('a.musicxml', 48 * 1024)).toBe('48 KB · MusicXML')
    expect(fileLabel('a.mxl', 200)).toBe('1 KB · compressed MusicXML')
    expect(fileLabel('a.MXL', 1.25 * 1024 * 1024)).toBe(
      '1.3 MB · compressed MusicXML',
    )
  })

  it('names an untitled score after its file', () => {
    expect(baseName('Clair de lune.mxl')).toBe('Clair de lune')
    expect(baseName('op.28.no.4.musicxml')).toBe('op.28.no.4')
    expect(pieceDetails({ title: ' ', composer: '' }, 'Nocturne.mxl')).toEqual({
      title: 'Nocturne',
      composer: '',
    })
    expect(
      pieceDetails({ title: 'Nocturne', composer: ' Chopin ' }, 'x.mxl'),
    ).toEqual({ title: 'Nocturne', composer: 'Chopin' })
    expect(
      pieceDetails(
        { title: 'Clair de Lune', composer: 'Claude  Debussy(1862 – 1918)' },
        'x.mxl',
      ).composer,
    ).toBe('Claude Debussy (1862 – 1918)')
  })

  it('recognises a full device in each adapter', () => {
    const quota = new Error('quota')
    quota.name = 'QuotaExceededError'
    expect(isStorageFull(quota)).toBe(true)
    expect(isStorageFull(new Error('write failed: ENOSPC'))).toBe(true)
    expect(isStorageFull(new Error('No space left on device'))).toBe(true)
    expect(isStorageFull(new Error('Permission denied'))).toBe(false)
    expect(isStorageFull('ENOSPC')).toBe(false)
  })

  it('names the key of a signature', () => {
    expect(keyName(2, 'major')).toBe('D major')
    expect(keyName(2, 'minor')).toBe('B minor')
    expect(keyName(-1)).toBe('F major or D minor')
    expect(keyName(0)).toBe('C major or A minor')
    expect(keyName(6, 'major')).toBe('F♯ major')
    expect(keyName(-7, 'minor')).toBe('A♭ minor')
    expect(keyName(7, 'minor')).toBe('A♯ minor')
    expect(keyName(8)).toBeUndefined()
    expect(keyName(Number.NaN)).toBeUndefined()
  })
})

describe('libraryStorageLabel', () => {
  it('counts the pieces and their files', () => {
    expect(libraryStorageLabel(0, 0)).toBe('0 pieces')
    expect(libraryStorageLabel(1, 48 * 1024)).toBe('1 piece · 48 KB')
    expect(libraryStorageLabel(14, 3.4 * 1024 * 1024)).toBe('14 pieces · 3.4 MB')
  })
})
