import { describe, expect, it } from 'vitest'
import { level } from '../../packages/core/src/level'
import { alike, cleanTitle, dates, fingerprint, group, setTitle, versionName, type Entry } from './catalogue'

const tune = Array.from({ length: 40 }, (_, i) => ((i * 7) % 11) - 5)
const other = Array.from({ length: 40 }, (_, i) => ((i * 5) % 13) - 6)
const entry = (id: string, more: Partial<Entry>): Entry => ({
  id, title: 'Für Elise', subtitle: '', composer: 'Ludwig van Beethoven', style: 'Classical',
  also: [], bars: 10, level: 1, known: 1, tune, from: 'pdmx', ...more,
})

describe('the Shared catalogue', () => {
  it('fingerprints a file by the start of its SHA-256', () => {
    expect(fingerprint(new TextEncoder().encode('abc'))).toBe('ba7816bf8f')
  })
  it('dates a score by when its file last changed, which a rebuild keeps', () => {
    const packed = (hash: string, updated: number) => ['k:1', 1, 24, 'pdmx', 0, 9, 0, 9, '', hash, updated]
    const before = { pieces: [['A', 'B', 'Folk', '', '', [], [packed('abc', 100)]]] }
    const dateOf = dates(before, 200)
    expect(dateOf('k:1', 'abc')).toBe(100)
    expect(dateOf('k:1', 'def')).toBe(200)
    expect(dateOf('k:2', 'abc')).toBe(200)
    expect(dates(undefined, 200)('k:1', 'abc')).toBe(200)
  })
  it('cleans titles', () => {
    expect(cleanTitle('the entertainer')).toBe('The Entertainer')
    expect(cleanTitle('Sonatina Op.36 No.3')).toBe('Sonatina Op. 36 No. 3')
    expect(cleanTitle('Nocturne in C-sharp minor')).toBe('Nocturne in C♯ minor')
    expect(setTitle('Waltzes Op.64 — Op 64 No 1')).toBe('Waltzes, Op. 64 No. 1')
    expect(versionName({ subtitle: 'WoO 59', composer: 'x' }, 'Für Elise WoO 59')).toBe('')
    expect(versionName({ subtitle: 'Beginner version', composer: 'x' }, 'Für Elise')).toBe('Beginner version')
  })
  it('puts scores of one tune together and keeps movements apart', () => {
    expect(alike(tune, tune)).toBe(1)
    const groups = group([
      entry('a', {}),
      entry('b', { known: 5, title: 'Bagatelle' }),
      entry('movement', { tune: other }),
      entry('someone else', { composer: 'Clara Schumann' }),
    ])
    expect(groups.map((g) => g.map((e) => e.id))).toEqual([['b', 'a'], ['movement'], ['someone else']])
  })
  it('rates a beginner piece below an étude', () => {
    expect(level([1, 0, 0, 0, 0, 1, 1])).toBe(0)
    expect(level([4.17, 0.22, 0.5, 0.11, 0.57, 3.4, 1])).toBe(4)
  })
})
