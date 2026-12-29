// The score page inside the app's WebView: the engine and Verovio run here
// and engrave straight into the page, which CSS recolours with the tokens.
// The app calls window.score through the WebView's JavaScript bridge; score
// files arrive as base64, since the bridge carries only strings.
import createVerovioModule from 'verovio/wasm'
import { VerovioToolkit } from 'verovio/esm'
import {
  clip,
  type ExportFormat,
  type Layout,
  type NotationRenderer,
  type PageImageType,
  type PageView,
  type Player,
  type SnippetHead,
} from '@piano-staff/core'
import {
  drawn,
  engraver,
  loadScore,
  notePositions,
  renderPage,
} from '@piano-staff/engine'
import { smplrNoteSound, smplrPlayer } from '@piano-staff/engine/player'
import { browserScoreExporter } from '@piano-staff/platform-web/score-exporter'
import { base64 as toBase64 } from '../score-webview-host'
import { practiceSheet } from './practice'

const started = performance.now()
// one toolkit holds the loaded score, the other draws thumbnails and drill
// staves beside it (engine, engraver)
const toolkits = createVerovioModule().then((m) => ({
  score: new VerovioToolkit(m),
  sketch: new VerovioToolkit(m),
}))
const engrave = toolkits.then((t) => engraver(t.score, t.sketch))
const sheet = practiceSheet(engrave)
const noteSound = smplrNoteSound('piano')
// the browser exporter needs only the printed score from the renderer
const exporter = browserScoreExporter({
  printed: async (file: ArrayBuffer) => (await engrave).printed(file),
} as NotationRenderer)
// a piece's formats come one after another with the same file; the same
// buffer lets the exporter engrave it once for them
let exported: { base64: string; file: ArrayBuffer } | undefined
// a score's printed pages, turned one at a time in the Library's preview
let printed: { base64: string; pages: string[] } | undefined
// plays a score's opening in the Library
let listening: Player | undefined
// clicks for calibrating the sound
let clicker: Player | undefined
let clicks: ReturnType<NonNullable<Player['clickTrack']>>
let verovioMs = 0
void toolkits.then(() => (verovioMs = performance.now() - started))

const bytes = (base64: string) =>
  Uint8Array.from(atob(base64), (c) => c.charCodeAt(0)).buffer

// Verovio's staff space is 18 units at scale 100; laying the page out this
// wide puts the staff space at about 7 CSS pixels on any screen width
const pageWidth = () => Math.round((innerWidth * 18) / 7)

const score = {
  /** Practice on the visible score WebView (practice.ts). */
  practice: sheet.practice,
  player: sheet.player,
  /** Asks for every frame, for the app's steadyFrames adapter. */
  steadyFrames: sheet.steadyFrames,

  /** Single notes and chords outside a score, for the app's NoteSound
   * adapter. Loading answers at once and goes on here, so it never holds
   * up the calls queued behind it; a note not loaded yet sounds as soon as
   * its sample is in. */
  sound: {
    load(sounds?: number[][]) {
      noteSound.load(sounds).catch((error: unknown) => {
        console.warn('Could not load the piano', error)
      })
    },
    play: (pitches: number[]) => noteSound.play(pitches),
  },

  /** The start of a score, for the app's Listening adapter: `start` plays its
   * first `ms` and answers with how long that is. */
  listen: {
    async start(base64: string, ms: number) {
      const { playback } = (await engrave).load(bytes(base64))
      const part = clip(playback, ms)
      listening ??= smplrPlayer('piano')
      await listening.load(part)
      listening.play(0)
      return part.durationMs
    },
    state: () => ({
      position: listening?.position() ?? 0,
      playing: listening?.playing() ?? false,
    }),
    stop: () => listening?.stop(),
  },

  /** A steady click for calibrating the sound, for the app's clicks adapter.
   * A reading is how long ago the first was heard, `at` a time of the device's
   * clock. */
  clicks: {
    start(beatMs: number) {
      score.clicks.stop()
      clicker ??= smplrPlayer('piano')
      clicks = clicker.clickTrack!(beatMs)
      return score.clicks.read()
    },
    read: () => clicks && { heardMs: clicks.heardMs(), at: Date.now() },
    stop() {
      clicks?.stop()
      clicks = undefined
    },
  },

  /** Engraves page 1 of a score into the page. */
  async show(base64: string, theme: 'light' | 'dark') {
    document.documentElement.dataset.theme = theme
    const tk = (await toolkits).score
    const t0 = performance.now()
    tk.setOptions({ pageWidth: pageWidth() })
    const loaded = loadScore(tk, bytes(base64))
    const t1 = performance.now()
    document.getElementById('score')!.innerHTML = renderPage(tk, 1, 'page')
    const t2 = performance.now()
    return {
      pageCount: loaded.pageCount,
      verovioMs: Math.round(verovioMs),
      loadMs: Math.round(t1 - t0),
      renderMs: Math.round(t2 - t1),
    }
  },

  /** Staff thumbnails: `count` snippets of three bars each, engraved in the
   * thumbnail colours and drawn to PNG (base64) `width` CSS px wide, so the
   * app shows them as plain images. */
  async thumbnails(
    base64: string,
    count: number,
    theme: 'light' | 'dark',
    width: number,
  ) {
    document.documentElement.dataset.theme = theme
    const tk = (await toolkits).sketch
    const t0 = performance.now()
    const { playback } = loadScore(tk, bytes(base64))
    tk.setOptions({ breaks: 'none' })
    const role = (name: string) =>
      getComputedStyle(document.documentElement).getPropertyValue(name).trim()
    const [note, staff] = [role('--note'), role('--staff')]
    // shortcut: playback bars count repeated bars again, so a score with
    // repeats can ask for bars past its end; count written bars from the MEI
    // when thumbnails pick real passages
    const bars = playback.measures.length
    const svgs: string[] = []
    for (let i = 0; i < count; i++) {
      const first = (i % Math.max(bars - 2, 1)) + 1
      tk.select({
        measureRange: `${first}-${Math.min(first + 2, bars)}`,
      })
      tk.redoLayout()
      svgs.push(coloured(drawn(tk, 1), note, staff))
    }
    const t1 = performance.now()
    const thumbnails = await Promise.all(svgs.map((s) => toPng(s, width)))
    return {
      thumbnails,
      engraveMs: Math.round(t1 - t0),
      rasterMs: Math.round(performance.now() - t1),
    }
  },

  /** A score's files in an export format, for the app's ScoreExporter
   * adapter (webViewScoreExporter); each file's bytes as base64. */
  async export(
    base64: string,
    format: ExportFormat,
    options: { name: string; image: PageImageType },
  ) {
    if (exported?.base64 !== base64) exported = { base64, file: bytes(base64) }
    const files = await exporter.export(exported.file, format, options)
    return files.map((f) => ({
      name: f.name,
      type: f.type,
      data: toBase64(f.data.slice().buffer),
    }))
  },

  // The NotationRenderer port, for the app's adapter (webViewNotationRenderer)
  async load(base64: string) {
    return (await engrave).load(bytes(base64))
  },
  async page(page: number, layout: Layout) {
    return (await engrave).page(page, layout)
  },
  async pages(layout: Layout, view: PageView) {
    return (await engrave).pages(layout, view)
  },
  async notesAt(timeMs: number) {
    return (await engrave).notesAt(timeMs)
  },
  async thumbnail(base64: string) {
    return (await engrave).thumbnail(bytes(base64))
  },
  async firstPage(base64: string) {
    return (await engrave).firstPage(bytes(base64))
  },
  async duration(base64: string) {
    return (await engrave).duration(bytes(base64))
  },
  async snippet(mei: string) {
    return (await engrave).snippet(mei)
  },

  /** The staff thumbnail on white paper (or in the dark theme's colours),
   * as WebP (base64), for the app's ThumbnailImages adapter. */
  async thumbnailPicture(
    base64: string,
    size: Size,
    dark = false,
    bars?: [number, number],
  ) {
    const [note, staff] = notationRoles(dark, '--note', '--staff')
    const svg = (await engrave).thumbnail(bytes(base64), bars)
    return toPng(coloured(svg, note, staff), size, 'image/webp')
  },

  /** The first page as printed, the same way. */
  async firstPagePicture(base64: string, width: number, dark = false) {
    const [note, staff] = notationRoles(dark, '--note', '--staff')
    const svg = (await engrave).firstPage(bytes(base64))
    return toPng(coloured(svg, note, staff), width, 'image/webp')
  },
  /** Page `at` (from 0) as printed, the same way, and how many there are. */
  async sheetPng(base64: string, at: number, width: number, dark = false) {
    if (printed?.base64 !== base64)
      printed = {
        base64,
        pages: (await engrave).printed(bytes(base64)).pages,
      }
    const [note, staff] = notationRoles(dark, '--note', '--staff')
    const { pages } = printed
    return {
      png: await toPng(coloured(pages[Math.min(at, pages.length - 1)]!, note, staff), width),
      pages: pages.length,
    }
  },

  /** A drill staff (an MEI snippet) on white paper (or in the dark theme's
   * colours) as a PNG (base64)
   * `width` CSS px wide, each note coloured by its state class as the web
   * app's drill staff does. `crop` trims it to the music (thumbnails);
   * otherwise it keeps the game's fixed room and says where each note sits,
   * as fractions of the image. `heads` take the noteheads' place, and their
   * names go under the staff. */
  async snippetPng(
    mei: string,
    width: number,
    crop: boolean,
    dark = false,
    heads?: SnippetHead[],
  ) {
    const svg = (await engrave).snippet(mei)
    const [note, staff, accent, warn] = notationRoles(
      dark,
      '--note',
      '--staff',
      '--accent',
      '--warn',
    )
    const id = svg.match(/<svg[^>]*\bid="([^"]+)"/)![1]
    const states =
      `#${id} g.note.slot{visibility:hidden}` +
      `#${id} g.note.right,#${id} g.note.landmark{color:${accent};fill:${accent}}` +
      `#${id} g.note.wrong{color:${warn};fill:${warn}}` +
      `#${id} g.note.next{opacity:.32}#${id} g.note.later{opacity:.14}`
    let drawn = coloured(svg, note, staff).replace(
      '</style>',
      `${states}</style>`,
    )
    const [, , fullW, fullH] = viewBox(drawn)
    const at = Object.fromEntries(
      Object.entries(notePositions(svg)).map(([id, p]) => [
        id,
        { x: p.x * fullW, y: p.y * fullH },
      ]),
    )
    if (heads) {
      const [paper, onAccent] = notationRoles(dark, '--thumb', '--on-accent')
      const over = heads.map((head) => {
        const place = at[head.id]
        if (!place) return ''
        const ink = head.landmark ? accent : note
        return headSvg(head, place.x, place.y, { ink, paper, onAccent })
      })
      drawn = drawn
        .replace(
          '</style>',
          `#${id} .notehead,#${id} .flag{visibility:hidden}</style>`,
        )
        .replace(/<\/svg>\s*$/, `${over.join('')}</svg>`)
    }
    if (crop) drawn = cropped(drawn)
    if (heads?.some((head) => head.name))
      drawn = namesUnder(drawn, heads, at, dark)
    const [x0, y0, w, h] = viewBox(drawn)
    const positions = Object.fromEntries(
      Object.entries(at).map(([id, p]) => [
        id,
        { x: (p.x - x0) / w, y: (p.y - y0) / h },
      ]),
    )
    return { png: await toPng(drawn, width), ratio: h / w, positions }
  },
}

// the engraving's units in a staff space
const SPACE = 18

/** A notehead that can hold its letter, as the web app's LetteredNotes draws
 * it: it fits between two lines. Lines are drawn in the current colour, as
 * the engraving's own style has them. */
function headSvg(
  { look, up, landmark, letter }: SnippetHead,
  x: number,
  y: number,
  { ink, paper, onAccent }: { ink: string; paper: string; onAccent: string },
) {
  const filled = look === 'quarter' || landmark
  const stem =
    look === 'quarter'
      ? `<path d="${up ? 'M9 -2V-44' : 'M-9 2V44'}" stroke="currentColor" stroke-width="1.4"/>`
      : ''
  const text = letter
    ? `<text text-anchor="middle" dominant-baseline="central" font-family="sans-serif" font-size="10.5" font-weight="700" fill="${landmark ? onAccent : filled ? paper : ink}">${letter}</text>`
    : ''
  return `<g color="${ink}" transform="translate(${x} ${y}) scale(${SPACE / 14.5})">${stem}<ellipse rx="9.2" ry="6.2" transform="rotate(-16)" stroke="currentColor" stroke-width="1.6" fill="${filled ? ink : paper}"/>${text}</g>`
}

/** The SVG with a row under it for the names of the notes that show one, the
 * landmarks' in the accent. */
function namesUnder(
  svg: string,
  heads: SnippetHead[],
  at: Record<string, { x: number; y: number }>,
  dark: boolean,
) {
  const [ink, ink2, accent] = notationRoles(dark, '--ink', '--ink-2', '--accent')
  const [x0, y0, w, h] = viewBox(svg)
  const xs = heads.flatMap((head) => at[head.id]?.x ?? [])
  const size = ((Math.max(...xs) - Math.min(...xs)) / (xs.length - 1)) * 0.42
  const names = heads.map(({ id, name, landmark }) =>
    name && at[id]
      ? `<text x="${at[id].x}" y="${y0 + h + size}" text-anchor="middle" font-family="sans-serif" font-size="${size}" font-weight="700" fill="${landmark ? accent : ink}">${name[0]}<tspan font-size="${size * 0.72}" font-weight="600" fill="${ink2}">${name.slice(1)}</tspan></text>`
      : '',
  )
  return svg
    .replace(/viewBox="[^"]+"/, `viewBox="${x0} ${y0} ${w} ${h + size * 1.3}"`)
    .replace(/<\/svg>\s*$/, `${names.join('')}</svg>`)
}

/** Role colours as White Paper declares them (DESIGN.md), or as the dark
 * theme does. */
function notationRoles<T extends string[]>(dark: boolean, ...names: T) {
  document.documentElement.dataset.theme = dark ? 'dark' : 'light'
  const probe = document.createElement('div')
  if (!dark) probe.className = 'paper'
  document.body.append(probe)
  const style = getComputedStyle(probe)
  const values = names.map((n) => style.getPropertyValue(n).trim())
  probe.remove()
  return values as { [K in keyof T]: string }
}

const viewBox = (svg: string): [number, number, number, number] =>
  svg
    .match(/viewBox="([^"]+)"/)![1]!
    .split(' ')
    .map(Number) as [number, number, number, number]

/** The SVG trimmed to what is drawn: its view box shrinks to the music, the
 * engraving inside keeping its size. */
function cropped(svg: string) {
  const host = document.createElement('div')
  host.style.cssText = 'position:absolute;left:-10000px;width:1000px'
  host.innerHTML = svg
  document.body.append(host)
  const el = host.querySelector('svg')!
  const [, , w, h] = viewBox(svg)
  el.querySelector('svg')?.setAttribute('width', String(w))
  el.querySelector('svg')?.setAttribute('height', String(h))
  const b = el.getBBox()
  el.setAttribute(
    'viewBox',
    `${b.x - 4} ${b.y - 4} ${b.width + 8} ${b.height + 8}`,
  )
  const out = el.outerHTML
  host.remove()
  return out
}

/** Verovio's SVG with its notation in `note` and its staff lines in `staff`
 * (an image cannot take the page's CSS). */
function coloured(svg: string, note: string, staff: string) {
  const id = svg.match(/<svg[^>]*\bid="([^"]+)"/)![1]
  return svg
    .replace('<svg ', `<svg color="${note}" fill="${note}" `)
    .replace('</style>', `#${id} g.staff > path {stroke:${staff}}</style>`)
}

/** In CSS px: a width, or a height with the most of the width that is kept. */
type Size = number | { height: number; most: number }

async function toPng(svg: string, size: Size, type = 'image/png') {
  const [, , w, h] = viewBox(svg)
  const canvas = document.createElement('canvas')
  const scale =
    ((typeof size === 'number' ? size / w! : size.height / h!) *
      devicePixelRatio)
  const width = Math.round(w! * scale)
  const height = Math.round(h! * scale)
  canvas.width =
    typeof size === 'number'
      ? width
      : Math.min(width, Math.round(size.most * devicePixelRatio))
  canvas.height = height
  const img = new Image()
  img.src = `data:image/svg+xml;charset=utf-8,${encodeURIComponent(
    svg.replace(
      '<svg ',
      `<svg width="${width}" height="${height}" `,
    ),
  )}`
  await img.decode()
  canvas.getContext('2d')!.drawImage(img, 0, 0, width, height)
  // WebP at quality 1 is lossless, and a quarter of the PNG's size
  return canvas.toDataURL(type, 1).replace(/^data:[^,]*,/, '')
}

declare global {
  interface Window {
    score: typeof score
  }
}
window.score = score
