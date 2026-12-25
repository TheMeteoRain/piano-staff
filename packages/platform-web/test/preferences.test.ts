import { expect, it } from 'vitest'
import { preferencesContract } from '@piano-staff/platform-fake'
import { localStoragePreferences } from '../src/preferences'

/** A Storage over a Map, as localStorage behaves. */
function memoryStorage(): Storage {
  const items = new Map<string, string>()
  return {
    get length() {
      return items.size
    },
    clear: () => items.clear(),
    getItem: (key) => items.get(key) ?? null,
    setItem: (key, value) => void items.set(key, value),
    removeItem: (key) => void items.delete(key),
    key: (i) => [...items.keys()][i] ?? null,
  }
}

preferencesContract('localStoragePreferences', () => {
  const storage = memoryStorage()
  return () => localStoragePreferences(() => storage)
})

it('keeps a value for the visit when storage is refused', () => {
  const prefs = localStoragePreferences(() => {
    throw new DOMException('denied', 'SecurityError')
  })
  expect(prefs.get('theme')).toBe('system')
  prefs.set('theme', 'dark')
  expect(prefs.get('theme')).toBe('dark')
})
