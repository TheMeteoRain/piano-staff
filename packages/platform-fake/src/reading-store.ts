import { NoRoom, type KeptReading, type LoadedReading, type ReadingStore } from '@piano-staff/core'

export interface FakeReadingStore extends ReadingStore {
  /** Forgets the photos only, as a browser clearing them would. */
  clearPhotos(): void
}

/** ReadingStore in memory; `room: false` has no room to keep a reading. */
export function memoryReadingStore({ room = true } = {}): FakeReadingStore {
  let kept: LoadedReading | undefined
  // a copy one level down: the caller may change its arrays and objects later
  const copy = (r: LoadedReading): LoadedReading => ({ ...r, photos: r.photos && [...r.photos], lines: [...r.lines] })
  return {
    async load() {
      return kept && copy(kept)
    },
    async keep(reading: KeptReading) {
      kept = undefined
      if (!room) throw new NoRoom('There is no room to keep this reading')
      kept = copy(reading)
    },
    async update(changes) {
      if (kept) kept = copy({ ...kept, ...changes })
    },
    async remove() {
      kept = undefined
    },
    clearPhotos() {
      if (kept) kept = { ...kept, photos: undefined }
    },
  }
}
