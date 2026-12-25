import {
  NoRoom,
  type KeptPhoto,
  type KeptReading,
  type LoadedReading,
  type ReadingStore,
} from '@piano-staff/core'
import type { FileVault, SqlDatabase } from './score-store'

/** A kept photo as loaded back on the phone: with the file it is kept in,
 * for its thumbnail. */
export type KeptPhotoFile = KeptPhoto & { path: string }

/** A ReadingStore whose loaded photos carry their files. */
export interface PhotoFileReadingStore extends ReadingStore {
  load(): Promise<
    | (Omit<LoadedReading, 'photos'> & { photos: KeptPhotoFile[] | undefined })
    | undefined
  >
}

/** The reading's record: the photos by their file name and type. */
type Stored = Omit<KeptReading, 'photos'> & {
  version: 1
  photos: (Omit<KeptPhoto, 'image'> & { file: string; type: string })[]
}

/** ReadingStore in SQL (the reading as one JSON row, the same shape as on
 * web) with its photos as files in a vault, so photos lost alone are told
 * apart. `pathOf` names the file a vault entry is kept in. */
export function sqlReadingStore(
  db: SqlDatabase,
  vault: FileVault,
  pathOf: (name: string) => string = (name) => name,
): PhotoFileReadingStore {
  let ready: Promise<unknown> | undefined
  const open = () =>
    (ready ??= db.execute(
      'CREATE TABLE IF NOT EXISTS readings (id INTEGER PRIMARY KEY, record TEXT NOT NULL)',
    ))
  const stored = async () => {
    await open()
    const [row] = await db.select('SELECT record FROM readings WHERE id = 1')
    return row && (JSON.parse(row.record as string) as Stored)
  }
  const save = (record: Stored) =>
    db.execute('INSERT OR REPLACE INTO readings (id, record) VALUES (1, ?)', [
      JSON.stringify(record),
    ])

  return {
    async load() {
      const record = await stored()
      // a kept reading of a schema this build doesn't know is not picked up
      if (!record || record.version !== 1) return undefined
      const { version: _, photos: files, ...reading } = record
      const photos: KeptPhotoFile[] = []
      for (const { file, type, ...photo } of files) {
        const data = await vault.read(file).catch(() => undefined)
        if (!data) return { ...reading, photos: undefined }
        photos.push({ ...photo, image: new Blob([data], { type }), path: pathOf(file) })
      }
      return { ...reading, photos: photos.length ? photos : undefined }
    },

    async keep({ photos, ...reading }) {
      await this.remove()
      const files: Stored['photos'] = []
      try {
        for (const [i, { image, ...photo }] of photos.entries()) {
          const file = `photo-${i}`
          await vault.write(file, await image.arrayBuffer())
          files.push({ ...photo, file, type: image.type })
        }
        await save({ ...reading, photos: files, version: 1 })
      } catch (error) {
        // nothing is kept then
        for (const { file } of files) await vault.remove(file).catch(() => {})
        if (/ENOSPC|SQLITE_FULL|no space/i.test(String(error)))
          throw new NoRoom('There is no room to keep this reading', { cause: error })
        throw error
      }
    },

    async update(changes) {
      const record = await stored()
      if (record) await save({ ...record, ...changes, version: 1 })
    },

    async remove() {
      const record = await stored()
      await db.execute('DELETE FROM readings')
      for (const { file } of record?.photos ?? []) await vault.remove(file)
    },
  }
}
