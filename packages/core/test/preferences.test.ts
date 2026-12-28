import { describe, expect, it } from 'vitest'
import {
  DEFAULT_PREFERENCES,
  initials,
  resetSettings,
  stringPreferences,
} from '../src'

const over = (stored: Record<string, string>) =>
  stringPreferences({ get: (key) => stored[key], set: () => {}, remove: () => {} })

it('reads stored strings as typed values', () => {
  const prefs = over({
    'preferences.theme': 'dark',
    'preferences.whitePaper': 'false',
    'preferences.weightMisses': 'true',
    'preferences.noteTravelSeconds': '7',
  })
  expect(prefs.get('theme')).toBe('dark')
  expect(prefs.get('whitePaper')).toBe(false)
  expect(prefs.get('weightMisses')).toBe(true)
  expect(prefs.get('noteTravelSeconds')).toBe(7)
})

it('falls back to the default for a value it does not know', () => {
  const prefs = over({
    'preferences.theme': 'sepia',
    'preferences.barNumbers': 'some',
    'preferences.noteWaitSeconds': 'soon',
    'preferences.noteTravelSeconds': '99',
    'preferences.roundLength': '4',
  })
  expect(prefs.get('theme')).toBe('system')
  expect(prefs.get('barNumbers')).toBe('lines')
  expect(prefs.get('noteWaitSeconds')).toBe(1)
  expect(prefs.get('noteTravelSeconds')).toBe(3)
  expect(prefs.get('roundLength')).toBe(20)
})

it('plays note sounds unless turned off, and listens to MIDI only when turned on', () => {
  expect(over({}).get('noteSounds')).toBe(true)
  expect(over({}).get('useMidi')).toBe(false)
  expect(over({ 'preferences.noteSounds': 'false' }).get('noteSounds')).toBe(
    false,
  )
})

it('makes initials from a name', () => {
  expect(initials('Akash Singh')).toBe('AS')
  expect(initials('  akash ')).toBe('AK')
  expect(initials('Anna Maria Lind')).toBe('AL')
  expect(initials('')).toBe('')
})

describe('resetSettings', () => {
  it('puts every setting back to its default and keeps the name and Help improve Musical Sight', () => {
    const stored: Record<string, string> = {}
    const prefs = stringPreferences({
      get: (key) => stored[key],
      set: (key, value) => (stored[key] = value),
      remove: () => {},
    })
    prefs.set('theme', 'dark')
    prefs.set('noteTravelSeconds', 7)
    prefs.set('profileName', 'Akash')
    prefs.set('sendReports', false)
    resetSettings(prefs)
    expect(prefs.get('theme')).toBe(DEFAULT_PREFERENCES.theme)
    expect(prefs.get('noteTravelSeconds')).toBe(3)
    expect(prefs.get('profileName')).toBe('Akash')
    expect(prefs.get('sendReports')).toBe(false)
  })
})
