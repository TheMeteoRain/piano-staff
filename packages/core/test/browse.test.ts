import { describe, expect, it } from 'vitest'
import {
  facetChoices, fileLetter, find, fitting, levelRange, marked, matchReason, searchWords,
  type Findable,
} from '../src/browse'

const elise: Findable = { title: 'Für Elise', composer: 'Ludwig van Beethoven', keys: ['A minor', 'C major'], style: 'Classical', versions: [{ level: 1, bars: 24 }, { level: 3, bars: 103 }] }
const nocturne: Findable = { title: 'Nocturne in E♭ major', composer: 'Frédéric Chopin', keys: ['E♭ major'], style: 'Romantic', versions: [{ level: 3, bars: 34 }], also: ['Recital'] }
const prelude: Findable = { title: 'Prelude', composer: 'Frédéric Chopin', keys: ['C♯ minor'], style: 'Romantic', versions: [{}] }
const all = [elise, nocturne, prelude]
const titles = (list: Findable[]) => list.map((p) => p.title)

describe('search', () => {
  it('ignores accents and takes half words in any order', () => {
    expect(titles(find(all, 'elis beeth'))).toEqual(['Für Elise'])
    expect(titles(find(all, 'fur'))).toEqual(['Für Elise'])
    expect(find(all, 'lise')).toEqual([])
    expect(find(all, '  ')).toHaveLength(3)
  })
  it('takes keys as they are typed or printed', () => {
    for (const s of ['c# minor', 'C♯ minor', 'c sharp min']) expect(titles(find(all, s))).toEqual(['Prelude'])
    for (const s of ['eb major', 'e flat', 'E♭']) expect(titles(find(all, s))).toEqual([nocturne.title])
    expect(titles(find(all, 'a minor'))).toEqual(['Für Elise'])
    expect(searchWords('chopin c# minor')).toEqual(['c sharp minor', 'chopin'])
  })
  it('finds by collection and says why', () => {
    expect(titles(find(all, 'recital'))).toEqual([nocturne.title])
    expect(matchReason(nocturne, searchWords('recital'))).toBe('Recital')
    expect(matchReason(nocturne, searchWords('chopin'))).toBeUndefined()
  })
  it('marks the matches in the text as written', () => {
    expect(marked('Für Elise', ['fur', 'eli'])).toEqual([
      { text: 'Für', hit: true }, { text: ' ', hit: false }, { text: 'Eli', hit: true }, { text: 'se', hit: false },
    ])
  })
})

describe('filters', () => {
  it('wants one version to fit both level and length', () => {
    expect(find([elise], '', { level: ['1'], length: ['long'] })).toEqual([])
    expect(find([elise], '', { level: ['3'], length: ['long'] })).toEqual([elise])
    expect(fitting(elise.versions, { level: ['1'] })).toEqual([{ level: 1, bars: 24 }])
    expect(find([prelude], '', { level: ['0'] })).toEqual([])
  })
  it('fits one of several choices of a filter, and one of every other', () => {
    expect(find(all, '', { level: ['1', '3'] })).toEqual([elise, nocturne])
    expect(find(all, '', { composer: ['Ludwig van Beethoven', 'Frédéric Chopin'], level: ['1'] })).toEqual([elise])
    expect(facetChoices(all, '', { level: ['0', '1'] }, 'level').map((c) => [c.label, c.count])).toEqual([['Beginner', 0], ['Easy', 1], ['Hard', 2]])
  })
  it('counts what each choice leaves, the other filters kept', () => {
    expect(facetChoices(all, '', { style: ['Romantic'] }, 'composer')).toEqual([
      { value: 'Frédéric Chopin', label: 'Frédéric Chopin', count: 2 },
    ])
    expect(facetChoices(all, '', {}, 'composer').map((c) => c.value)).toEqual(['Ludwig van Beethoven', 'Frédéric Chopin'])
    expect(facetChoices(all, '', {}, 'level').map((c) => [c.label, c.count])).toEqual([['Easy', 1], ['Hard', 2]])
    // each count is what choosing it leaves
    for (const facet of ['level', 'style', 'composer', 'key', 'length'] as const)
      for (const c of facetChoices(all, 'chopin', { level: ['3'] }, facet))
        expect(find(all, 'chopin', { level: ['3'], [facet]: [c.value] })).toHaveLength(c.count)
  })
  it('names levels and letters', () => {
    expect(levelRange(elise.versions)).toBe('Easy to hard')
    expect(levelRange([{}])).toBe('')
    expect(fileLetter({ ...elise, title: '“Élégie”' }, 'title')).toBe('E')
    expect(fileLetter({ ...elise, title: '12 Variations' }, 'title')).toBe('#')
  })
})
