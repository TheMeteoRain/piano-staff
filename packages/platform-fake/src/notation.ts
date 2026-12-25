import type { LoadedScore, NotationRenderer } from '@piano-staff/core'

/** NotationRenderer that returns a given score and empty pages. The editor's
 * engraving is one page with one line holding every measure. */
export function fakeNotationRenderer(score: LoadedScore): NotationRenderer {
  return {
    load: async () => score,
    page: async (page) => `<svg data-page="${page}"></svg>`,
    pages: async () =>
      Array.from(
        { length: score.pageCount },
        (_, i) => `<svg data-page="${i + 1}"></svg>`,
      ),
    notesAt: async () => [],
    thumbnail: async () => '<svg data-thumbnail></svg>',
    firstPage: async () => '<svg data-first-page></svg>',
    duration: async () => score.playback.durationMs,
    snippet: async () => '<svg data-snippet></svg>',
    printed: async () => ({
      pages: ['<svg data-page="1"></svg>'],
      mei: '<mei></mei>',
      midi: new Uint8Array([0x4d, 0x54, 0x68, 0x64]),
    }),
    engrave: async (musicxml) => {
      const part = musicxml.match(/<part\b[\s\S]*?<\/part>/)?.[0] ?? ''
      const ids = [...part.matchAll(/<measure\b[^>]*\bid="([^"]+)"/g)].map(
        (m) => m[1]!,
      )
      return {
        pages: [
          `<svg data-page="1">${ids.map((id) => `<g id="${id}" class="measure"></g>`).join('')}</svg>`,
        ],
        bars: Object.fromEntries(ids.map((id) => [id, { line: 0, page: 1 }])),
      }
    },
  }
}
