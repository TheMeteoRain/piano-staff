import type { DeviceData } from '@piano-staff/core'
import { deleteAppDb } from './database'

/** DeviceData in the app's IndexedDB database, which holds every store: the
 * database itself is deleted, so other open tabs close it and reload first.
 * The offline files and the piano samples are in Cache Storage. */
export const indexedDbDeviceData = (name = 'musical-sight'): DeviceData => ({
  clear: () => deleteAppDb(name),
  restart: () => location.replace('/'),
})
