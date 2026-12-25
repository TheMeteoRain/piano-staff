import type { ThumbnailImages } from '@piano-staff/core'

// thumbnails engraved once per visit, by width, colours and MEI
const cache = new Map<string, Promise<string>>()

/** The image source of a drill thumbnail, trimmed to the music. */
export function thumbnailImage(
  thumbnails: ThumbnailImages,
  mei: string,
  width: number,
  dark: boolean,
): Promise<string> {
  const key = `${width}:${dark}:${mei}`
  let image = cache.get(key)
  if (!image) {
    image = thumbnails
      .snippet(mei, width, { crop: true, dark })
      .then((s) => s.src)
    cache.set(key, image)
    image.catch(() => cache.delete(key))
  }
  return image
}
