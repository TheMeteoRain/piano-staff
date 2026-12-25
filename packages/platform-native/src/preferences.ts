import { stringPreferences, type Preferences } from '@piano-staff/core'

/** The part of NativeScript's ApplicationSettings the preferences use. */
export interface SettingsStore {
  getString(key: string): string | undefined
  setString(key: string, value: string): void
  remove(key: string): void
}

/** Preferences in ApplicationSettings (iOS and Android), every value kept
 * as a string. */
export const settingsPreferences = (settings: SettingsStore): Preferences =>
  stringPreferences({
    get: (key) => settings.getString(key) ?? undefined,
    set: (key, value) => settings.setString(key, value),
    remove: (key) => settings.remove(key),
  })
