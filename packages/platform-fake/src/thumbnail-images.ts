import type { ThumbnailImages } from '@piano-staff/core'

/** ThumbnailImages that names an image per score or snippet without drawing
 * one. */
export function fakeThumbnailImages(): ThumbnailImages {
  return {
    image: async (piece) =>
      `fake://thumbnails/${piece.scoreHash}-${piece.edits}.png`,
    remove: async () => {},
    preview: async (file) => `fake://previews/${file.byteLength}.png`,
    snippet: async (mei) => ({
      src: `fake://snippets/${mei.length}.png`,
      ratio: 0.5,
      positions: {},
    }),
  }
}
