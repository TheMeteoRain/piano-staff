import { expect, it } from 'vitest'
import { SETTINGS as ALL, SETTINGS_CATEGORIES, searchSettings, type SearchableSetting } from '../src'

const SETTINGS: SearchableSetting<'drills' | 'sound' | 'appearance'>[] = [
  {
    id: 'travel',
    category: 'drills',
    label: 'Note travel time',
    help: 'How long a note takes to reach the answer line.',
  },
  {
    id: 'own-pace',
    category: 'drills',
    label: 'Answer at your own pace',
    help: 'Note drills: no time limit, answer the next note right away.',
  },
  {
    id: 'note-sounds',
    category: 'sound',
    label: 'Note sounds',
    help: 'Play a piano sound when you answer in a drill.',
  },
  {
    id: 'theme',
    category: 'appearance',
    label: 'Theme',
    help: 'System follows your device’s light or dark setting.',
    options: ['System', 'Light', 'Dark'],
  },
  {
    id: 'paper',
    category: 'appearance',
    label: 'Music in dark mode',
    options: ['White paper', 'Match theme'],
  },
]

const ids = (query: string) => [
  ...searchSettings(SETTINGS, query).matches.keys(),
]

it('matches labels, help lines and option labels', () => {
  expect(ids('travel')).toEqual(['travel'])
  expect(ids('right away')).toEqual(['own-pace'])
  expect(ids('white')).toEqual(['paper'])
})

it('counts the matches in each category', () => {
  const { counts } = searchSettings(SETTINGS, 'note')
  expect(ids('note')).toEqual(['travel', 'own-pace', 'note-sounds'])
  expect(counts).toEqual({ drills: 2, sound: 1 })
  expect(searchSettings(SETTINGS, 'dark').counts).toEqual({ appearance: 2 })
  expect(ids('volume')).toEqual([])
})

it('marks the first match in the label, else in the help line', () => {
  const { matches } = searchSettings(SETTINGS, 'NOTE')
  expect(matches.get('travel')).toEqual({ in: 'label', start: 0, end: 4 })
  expect(matches.get('own-pace')).toEqual({ in: 'help', start: 0, end: 4 })
  // only an option matched: nothing to highlight
  const paper = searchSettings(SETTINGS, 'match').matches
  expect(paper.has('paper')).toBe(true)
  expect(paper.get('paper')).toBeUndefined()
})

it('needs every word, in any order, and ignores accents', () => {
  expect(ids('line answer')).toEqual(['travel'])
  expect(ids('dévice')).toEqual(['theme'])
  expect(ids('  ')).toEqual([])
})

it('finds a setting by a keyword it does not show, with nothing to highlight', () => {
  const settings: SearchableSetting<'app'>[] = [
    { id: 'reader-piano', category: 'app', label: 'Piano', keywords: ['music reader', 'PDF'] },
  ]
  const found = searchSettings(settings, 'pdf')
  expect([...found.matches]).toEqual([['reader-piano', undefined]])
  expect(found.counts).toEqual({ app: 1 })
})

it('every category and setting is called by its label', () => {
  const others = [...SETTINGS_CATEGORIES, ...ALL].filter(
    ({ id, label }) => id !== label.toLowerCase().replaceAll(' ', '-'),
  )
  // the paper is what it changes; the label says when
  expect(others.map(({ id, label }) => [id, label])).toEqual([
    ['paper-theme', 'Music in dark mode'],
  ])
})
