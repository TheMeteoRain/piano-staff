import { memoryPreferences, preferencesContract } from '../src'

preferencesContract('memoryPreferences', () => {
  const store = new Map<string, string>()
  return () => memoryPreferences(store)
})
