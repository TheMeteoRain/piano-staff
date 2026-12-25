import { stringPreferences, type Preferences } from '@piano-staff/core'

/** Preferences in memory. Pass the same `store` to open them again, as an
 * app restart would. */
export const memoryPreferences = (
  store: Map<string, string> = new Map(),
): Preferences =>
  stringPreferences({
    get: (key) => store.get(key),
    set: (key, value) => void store.set(key, value),
    remove: (key) => void store.delete(key),
  })
