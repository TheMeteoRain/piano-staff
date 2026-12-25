import { preferencesContract } from '@piano-staff/platform-fake'
import { settingsPreferences, type SettingsStore } from '../src/preferences'

/** ApplicationSettings as the device keeps it: getString answers undefined
 * for a key never set. */
function fakeApplicationSettings(): SettingsStore {
  const strings = new Map<string, string>()
  return {
    getString: (key) => strings.get(key),
    setString: (key, value) => void strings.set(key, value),
    remove: (key) => void strings.delete(key),
  }
}

preferencesContract('settingsPreferences', () => {
  const settings = fakeApplicationSettings()
  return () => settingsPreferences(settings)
})
