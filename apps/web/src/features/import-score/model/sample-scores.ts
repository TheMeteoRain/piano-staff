// The developer's sample scores (dev-scores/README.md):
// `virtual:sample-scores` in DEVELOPMENT_TOOLS builds; other builds get
// sample-scores-off.ts, so neither this code nor the images are emitted there.

export interface SampleScore {
  /** "My piece": the folder's name.txt, or its slug */
  name: string
  /** the photos' URLs, in page order */
  photos: string[]
}

const IMAGES = import.meta.glob<string>('/dev-scores/*/*.{png,jpg,jpeg,webp}', {
  query: '?url',
  import: 'default',
  eager: true,
})
const NAMES = import.meta.glob<string>('/dev-scores/*/name.txt', {
  query: '?raw',
  import: 'default',
  eager: true,
})

const slugOf = (path: string) => path.split('/')[2]!
const pageOf = (path: string) => Number(/(\d+)\.\w+$/.exec(path)?.[1] ?? 0)

/** One per folder of dev-scores, by name. */
export const sampleScores: SampleScore[] = [...new Set(Object.keys(IMAGES).map(slugOf))]
  .map((slug) => {
    const slugName = slug.replace(/-/g, ' ')
    return {
      name:
        NAMES[`/dev-scores/${slug}/name.txt`]?.split('\n')[0]?.trim() ||
        slugName[0]!.toUpperCase() + slugName.slice(1),
      photos: Object.keys(IMAGES)
        .filter((path) => slugOf(path) === slug)
        .sort((a, b) => pageOf(a) - pageOf(b))
        .map((path) => IMAGES[path]!),
    }
  })
  .sort((a, b) => a.name.localeCompare(b.name))

/** A sample's photos as files, the way the photo picker gives them. */
export function sampleFiles(sample: SampleScore): Promise<File[]> {
  return Promise.all(
    sample.photos.map(async (url, i) => {
      const blob = await (await fetch(url)).blob()
      return new File([blob], `${sample.name} ${i + 1}`, { type: blob.type })
    }),
  )
}
