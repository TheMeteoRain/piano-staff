// The first lines and first pages of scores, engraved once per visit. They
// are drawn one at a time so a score opened meanwhile never waits behind a
// list: what scrolled into sight last comes first, in its own order, and only
// what is still wanted.
import type { NotationRenderer } from '@piano-staff/core'
import { staffWindow } from '@piano-staff/engine'
import type { Music } from './music'

interface Job {
  wanted: () => boolean
  run: () => Promise<void>
}
/** the jobs asked for together, the latest such group last */
const waiting: Job[][] = []
let open = false
let running = false
function ask(job: Job) {
  if (open) return void waiting.at(-1)!.push(job)
  waiting.push([job])
  open = true
  setTimeout(() => {
    open = false
    void work()
  })
}
async function work() {
  if (running) return
  running = true
  for (let group = waiting.at(-1); group; group = waiting.at(-1)) {
    const job = group.shift()
    if (!job) waiting.splice(waiting.indexOf(group), 1)
    else if (job.wanted()) await job.run()
  }
  running = false
}

/** The most pictures of a kind kept; a list shows a few dozen at once. */
const KEPT = 120
/** The most whole scores kept: one is shown at a time. */
const WHOLES_KEPT = 6

/** Pictures by their music's key, the least recently used dropped first. */
function pictures<T extends string | string[]>(
  none: T,
  draw: (music: Music, notation: NotationRenderer) => Promise<T>,
  dropped: (picture: T) => void = () => {},
  most = KEPT,
) {
  const made = new Map<string, T>()
  return {
    has: (music: Music) => made.get(music.key),
    /** Resolves with `none` when the score can't be drawn, and never when it is
     * no longer wanted. */
    get: (music: Music, notation: NotationRenderer, wanted: () => boolean) =>
      new Promise<T>((resolve) => {
        const kept = made.get(music.key)
        if (kept !== undefined) {
          made.delete(music.key)
          made.set(music.key, kept)
          return resolve(kept)
        }
        ask({
          wanted,
          run: async () => {
            const again = made.get(music.key)
            if (again !== undefined) return resolve(again)
            try {
              const picture = await draw(music, notation)
              if (picture.length) made.set(music.key, picture)
              if (made.size > most) {
                const [oldest, old] = made.entries().next().value!
                made.delete(oldest)
                dropped(old)
              }
              resolve(picture)
            } catch (error) {
              console.warn('Could not draw a score', error)
              resolve(none)
            }
          },
        })
      }),
  }
}

/** The first line of music as an SVG cropped to its staves, without the
 * stylesheet Verovio puts in each: the browser would test every notehead on
 * the page against every one (StaffThumbnail has its rules). */
export const lines = pictures('', async (music, notation) => {
  const file = await music.opening()
  if (!file) return ''
  const svg = await notation.thumbnail(file)
  return staffWindow(svg.replace(/<style[\s\S]*?<\/style>/, ''))
})

const imageOf = (svg: string) =>
  URL.createObjectURL(new Blob([svg], { type: 'image/svg+xml' }))

/** How long a score plays, in ms as text; '' when it can't be read. */
const durations = pictures('', async (music, notation) => {
  const file = await music.score()
  return file ? String(await notation.duration(file)) : ''
})
export const durationOf = async (...of: Parameters<typeof durations.get>) =>
  Number(await durations.get(...of)) || undefined

const firstPageBars = new Map<string, number>()
/** How many measures a score's first page holds, once it is drawn. */
export const onFirstPage = (music: Music) => firstPageBars.get(music.key)

/** The first page as the address of an SVG image: thousands of shapes, which
 * the page then holds as one element. */
export const pages = pictures(
  '',
  async (music, notation) => {
    const file = await music.score()
    if (!file) return ''
    const svg = await notation.firstPage(file)
    firstPageBars.set(music.key, svg.match(/class="measure\b/g)?.length ?? 0)
    return imageOf(svg)
  },
  (url) => URL.revokeObjectURL(url),
)

/** Every page of a score, as `pages` has its first.
 * shortcut: engraved in one go, which holds up playing or opening a piece for
 * about 2 s at 12 pages and 18 s at 75; go page by page if long scores get
 * common. */
export const wholes = pictures<string[]>(
  [],
  async (music, notation) => {
    const file = await music.score()
    return file ? (await notation.printed(file)).pages.map(imageOf) : []
  },
  (urls) => urls.forEach((url) => URL.revokeObjectURL(url)),
  WHOLES_KEPT,
)
