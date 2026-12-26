import { knownFolders, path, Screen } from '@nativescript/core'
import {
  guestOf,
  type Piece,
  type SnippetImage,
  type ThumbnailImages,
} from '@piano-staff/core'
import { cacheVault, documentsVault } from './file-vault'
import { base64, fromBase64, type ScoreWebView } from './score-webview-host'

// CSS px the PNG is drawn at (times the screen density), wide enough for a
// sharp 64pt-tall grand staff
const WIDTH = 320
// a piece's first line at the height a list shows it (PieceThumbnail), cut
// where no screen shows more, whichever way it is turned
const LINE_HEIGHT = 56
const { widthDIPs, heightDIPs } = Screen.mainScreen
const LINE = { height: LINE_HEIGHT, most: Math.max(widthDIPs, heightDIPs) }
const LINE_BARS = [1, 8]
// a page across a phone's screen
const PAGE_WIDTH = 400
// the most pictures of Shared left from earlier visits, at about 30 KB each
const CACHED = 500

type Drawn = Pick<Piece, 'id' | 'scoreHash' | 'edits'>

/**
 * Staff thumbnails engraved once in the hidden score WebView and kept as WebP
 * files in the documents folder, named by score hash, the piece's saved edits
 * when it has any, and paper: White Paper colours, or the dark theme's for Match theme in dark mode (DESIGN.md, The
 * White Paper Rule). Drill staves are drawn there too, on every call, and
 * not kept. `scoreFile` reads a piece as saved, or with `opening` at least its
 * first measures. Pictures of scores in Shared go in the cache
 * folder, the newest CACHED of which stay for the next visit.
 */
export function webViewThumbnailImages(
  view: ScoreWebView,
  scoreFile: (
    piece: Drawn,
    options: { opening: boolean },
  ) => Promise<ArrayBuffer | undefined>,
  folderName = 'thumbnails',
): ThumbnailImages {
  const kept = {
    vault: documentsVault(folderName),
    folder: knownFolders.documents().getFolder(folderName).path,
  }
  const cached = {
    vault: cacheVault(folderName),
    folder: knownFolders.temp().getFolder(folderName).path,
  }
  const pending = new Map<string, Promise<string>>()
  // shortcut: images of a piece's earlier edits stay until its file goes;
  // remove them on each edit if the folder ever grows large
  const nameOf = ({ id, scoreHash, edits }: Drawn, dark: boolean, page = false) =>
    `${scoreHash}${edits ? `-${id}-${edits}` : ''}${page ? '-page' : ''}-${dark ? 'dark' : 'paper'}.webp`

  async function fileOf(piece: Drawn, opening = false) {
    const file = await scoreFile(piece, { opening })
    if (!file) throw new Error(`No score file ${piece.scoreHash}`)
    return base64(file)
  }

  // once a visit, before any is shown: a list keeps the ones it has
  let tidied: Promise<void> | undefined
  async function tidy() {
    const files = await knownFolders.temp().getFolder(folderName).getEntities()
    const old = files
      .sort((a, b) => b.lastModified.getTime() - a.lastModified.getTime())
      .slice(CACHED)
    for (const { name } of old) await cached.vault.remove(name)
  }

  async function draw(name: string, piece: Drawn, dark: boolean, page: boolean) {
    const { vault, folder } = guestOf(piece.id) ? cached : kept
    if (guestOf(piece.id)) await (tidied ??= tidy().catch(() => undefined))
    if (!(await vault.exists(name))) {
      const image = await view.call<string>(
        page ? 'firstPagePicture' : 'thumbnailPicture',
        await fileOf(piece, !page),
        page ? PAGE_WIDTH : LINE,
        dark,
        ...(page ? [] : [LINE_BARS]),
      )
      if (!image) throw new Error('Nothing to draw')
      await vault.write(name, fromBase64(image))
    }
    return path.join(folder, name)
  }

  function picture(piece: Drawn, dark: boolean, page: boolean) {
    const name = nameOf(piece, dark, page)
    let image = pending.get(name)
    if (!image) {
      image = draw(name, piece, dark, page)
      pending.set(name, image)
      image.catch(() => pending.delete(name))
    }
    return image
  }

  return {
    image: (piece, { dark = false } = {}) => picture(piece, dark, false),
    page: (piece, { dark = false } = {}) => picture(piece, dark, true),
    async sheet(piece, at, { dark = false } = {}) {
      const { png, pages } = await view.call<{ png: string; pages: number }>(
        'sheetPng',
        await fileOf(piece),
        at,
        PAGE_WIDTH,
        dark,
      )
      return { src: `data:image/png;base64,${png}`, pages }
    },
    async remove(scoreHash) {
      const files = await knownFolders
        .documents()
        .getFolder(folderName)
        .getEntities()
      for (const { name } of files.filter((f) => f.name.startsWith(scoreHash))) {
        pending.delete(name)
        await kept.vault.remove(name)
      }
    },
    async preview(file, { dark = false } = {}) {
      const image = await view.call<string>(
        'thumbnailPicture',
        base64(file),
        WIDTH,
        dark,
      )
      return `data:image/webp;base64,${image}`
    },
    async snippet(mei, width, { crop = false, dark = false, heads } = {}) {
      const { png, ratio, positions } = await view.call<{
        png: string
        ratio: number
        positions: SnippetImage['positions']
      }>('snippetPng', mei, width, crop, dark, ...(heads ? [heads] : []))
      return { src: `data:image/png;base64,${png}`, ratio, positions }
    },
  }
}
