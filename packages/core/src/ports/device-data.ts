/** Everything the app's stores keep on the device, as one. */
export interface DeviceData {
  /** Deletes every record and file: pieces with all kept for them,
   * collections, drill results, practice records, a kept photo reading and
   * what sync remembers. The Maestro models and the app's own files stay.
   * From this call on nothing still running, here or in another tab, writes
   * to the stores: their calls no longer finish, until `restart`. If it
   * rejects, the stores work again. */
  clear(): Promise<void>
  /** Starts the app again, on the Library. */
  restart(): void
}
