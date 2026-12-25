import { stringPreferences, type Preferences } from '@piano-staff/core'

/** Preferences in localStorage (web and Tauri). Private windows may refuse
 * storage; then a value lasts for this visit. */
export function localStoragePreferences(
  storage: () => Storage = () => localStorage,
): Preferences {
  return stringPreferences({
    get(key) {
      try {
        return storage().getItem(key) ?? undefined
      } catch {
        return undefined
      }
    },
    set(key, value) {
      try {
        storage().setItem(key, value)
      } catch {
        // kept in memory for this visit
      }
    },
    remove(key) {
      try {
        storage().removeItem(key)
      } catch {
        // storage that is refused holds nothing
      }
    },
  })
}
