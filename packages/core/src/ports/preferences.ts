import type { PreferenceValues } from '../preferences'

export type PreferenceKey = keyof PreferenceValues

/** Small settings kept on the device: a fixed set of typed keys, each with
 * a default (DEFAULT_PREFERENCES). */
export interface Preferences {
  get<K extends PreferenceKey>(key: K): PreferenceValues[K]
  set<K extends PreferenceKey>(key: K, value: PreferenceValues[K]): void
  /** Forgets every value: each key reads as its default, also after a
   * restart. */
  clear(): void
  /** Calls `listener` with each new value of `key`; returns a function that
   * stops it. */
  watch<K extends PreferenceKey>(
    key: K,
    listener: (value: PreferenceValues[K]) => void,
  ): () => void
}
