import { expect, it } from 'vitest'
import {
  dismissGuide,
  mayShowGuide,
  resetGuides,
  resetSettings,
  stringPreferences,
} from '../src'

const memory = () => {
  const stored = new Map<string, string>()
  return {
    stored,
    preferences: stringPreferences({
      get: (key) => stored.get(key),
      set: (key, value) => stored.set(key, value),
      remove: () => {},
    }),
  }
}

it('shows each guide until it is dismissed, then never again', () => {
  const { preferences, stored } = memory()
  expect(mayShowGuide(preferences, 'photos-and-pdfs')).toBe(true)
  dismissGuide(preferences, 'photos-and-pdfs')
  dismissGuide(preferences, 'photos-and-pdfs')
  expect(mayShowGuide(preferences, 'photos-and-pdfs')).toBe(false)
  expect(mayShowGuide(preferences, 'new-piece-empty-library')).toBe(true)
  expect(stored.get('preferences.seenGuides')).toBe('photos-and-pdfs')
  // remembered on the device
  const again = stringPreferences({ get: (key) => stored.get(key), set: () => {}, remove: () => {} })
  expect(mayShowGuide(again, 'photos-and-pdfs')).toBe(false)
})

it('never shows two at once, nor during playback or a drill', () => {
  const { preferences } = memory()
  expect(
    mayShowGuide(preferences, 'write-notes', { showing: 'photos-and-pdfs' }),
  ).toBe(false)
  expect(mayShowGuide(preferences, 'write-notes', { busy: true })).toBe(false)
})

it('shows none while Tips and guides is off', () => {
  const { preferences } = memory()
  preferences.set('tipsAndGuides', false)
  expect(mayShowGuide(preferences, 'new-piece-empty-library')).toBe(false)
  resetSettings(preferences)
  expect(mayShowGuide(preferences, 'new-piece-empty-library')).toBe(true)
})

it('Show tips again brings every dismissed guide back', () => {
  const { preferences } = memory()
  dismissGuide(preferences, 'new-piece-empty-library')
  dismissGuide(preferences, 'write-notes')
  expect(preferences.get('seenGuides')).toBe('new-piece-empty-library,write-notes')
  resetGuides(preferences)
  expect(mayShowGuide(preferences, 'write-notes')).toBe(true)
  expect(mayShowGuide(preferences, 'new-piece-empty-library')).toBe(true)
})
