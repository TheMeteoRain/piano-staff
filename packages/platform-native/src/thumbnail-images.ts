import { knownFolders, path } from '@nativescript/core'
import type {
  Piece,
  ScoreExporter,
  ScoreStore,
  SnippetImage,
  ThumbnailImages,
} from '@piano-staff/core'
import { pieceFile } from '@piano-staff/core/score-edit'
import { documentsVault } from './file-vault'
import { base64, fromBase64, type ScoreWebView } from './score-webview-host'

// CSS px the PNG is drawn at (times the screen density), wide enough for a
// sharp 64pt-tall grand staff
const WIDTH = 320

/**
 * Staff thumbnails engraved once in the hidden score WebView and kept as PNG
 * files in the documents folder, named by score hash, the piece's saved edits
 * when it has any, and paper: White Paper colours, or the dark theme's for Match theme in dark mode (DESIGN.md, The
 * White Paper Rule). Drill staves are drawn there too, on every call, and
 * not kept.
 */
export function webViewThumbnailImages(
  view: ScoreWebView,
  scores: ScoreStore,
  exporter: ScoreExporter,
  folderName = 'thumbnails',
): ThumbnailImages {
  const vault = documentsVault(folderName)
  const folder = knownFolders.documents().getFolder(folderName).path
  const pending = new Map<string, Promise<string>>()
  type Drawn = Pick<Piece, 'id' | 'scoreHash' | 'edits'>
  // shortcut: images of a piece's earlier edits stay until its file goes;
  // remove them on each edit if the folder ever grows large
  const nameOf = ({ id, scoreHash, edits }: Drawn, dark: boolean) =>
    `${scoreHash}${edits ? `-${id}-${edits}` : ''}-${dark ? 'dark' : 'paper'}.png`

  async function draw(name: string, piece: Drawn, dark: boolean) {
    if (!(await vault.exists(name))) {
      const file = await pieceFile(piece, { scores, exporter })
      if (!file) throw new Error(`No score file ${piece.scoreHash}`)
      const png = await view.call<string>(
        'thumbnailPng',
        base64(file),
        WIDTH,
        dark,
      )
      await vault.write(name, fromBase64(png))
    }
    return path.join(folder, name)
  }

  return {
    image(piece, { dark = false } = {}) {
      const name = nameOf(piece, dark)
      let image = pending.get(name)
      if (!image) {
        image = draw(name, piece, dark)
        pending.set(name, image)
        image.catch(() => pending.delete(name))
      }
      return image
    },
    async remove(scoreHash) {
      const files = await knownFolders
        .documents()
        .getFolder(folderName)
        .getEntities()
      for (const { name } of files.filter((f) => f.name.startsWith(scoreHash))) {
        pending.delete(name)
        await vault.remove(name)
      }
    },
    async preview(file, { dark = false } = {}) {
      const png = await view.call<string>(
        'thumbnailPng',
        base64(file),
        WIDTH,
        dark,
      )
      return `data:image/png;base64,${png}`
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
