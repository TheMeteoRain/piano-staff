import { ApplicationSettings, File } from '@nativescript/core'
import { bytesOf, importFolder } from './pictures'

/** A photo or a PDF's page waiting in the import, and the file it is in. */
export interface DraftPhoto {
  image: Blob
  path: string
  pdf?: { id: number; name: string; pages: number; width: number; height: number }
  page?: number
  included?: boolean
}

/** Remembers which files the import holds until they are transcribed, as
 * Android may end the app while the camera, a picker or the browser is in
 * front. Their files are in the cache: when it was cleared, there is none. */
export interface PhotoDraft {
  load(): Promise<DraftPhoto[]>
  /** in place of any kept before; an empty list forgets it */
  keep(photos: readonly DraftPhoto[]): void
}

const KEY = 'import-draft'

export const nativePhotoDraft = (): PhotoDraft => ({
  async load() {
    const kept = JSON.parse(
      ApplicationSettings.getString(KEY, '[]'),
    ) as (Omit<DraftPhoto, 'image'> & { type: string })[]
    if (!kept.length || kept.some(({ path }) => !File.exists(path))) {
      ApplicationSettings.remove(KEY)
      // files no import has any more
      await importFolder().clear()
      return []
    }
    const photos: DraftPhoto[] = []
    for (const { type, ...photo } of kept)
      photos.push({
        ...photo,
        image: new Blob([await bytesOf(photo.path)], { type }),
      })
    return photos
  },
  keep(photos) {
    if (!photos.length) return ApplicationSettings.remove(KEY)
    ApplicationSettings.setString(
      KEY,
      JSON.stringify(
        photos.map(({ image, path, pdf, page, included }) => ({
          type: image.type,
          path,
          pdf: pdf && {
            id: pdf.id,
            name: pdf.name,
            pages: pdf.pages,
            width: pdf.width,
            height: pdf.height,
          },
          page,
          included,
        })),
      ),
    )
  },
})
