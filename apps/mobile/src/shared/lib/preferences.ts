import { onScopeDispose, ref, watch, type Ref } from 'nativescript-vue'
import type { PreferenceKey, PreferenceValues } from '@piano-staff/core'
import { useAdapters } from '../adapters'

/** One preference as a ref: setting it saves it through the Preferences
 * port, and a change made anywhere else in the app shows up in it. */
export function usePreference<K extends PreferenceKey>(
  key: K,
): Ref<PreferenceValues[K]> {
  const { preferences } = useAdapters()
  const value = ref(preferences.get(key)) as Ref<PreferenceValues[K]>
  onScopeDispose(preferences.watch(key, (next) => (value.value = next)))
  watch(value, (next) => preferences.set(key, next))
  return value
}
