// Gathers what a desktop release puts on GitHub:
//   node scripts/desktop-release.mjs <version> <systems> <folder with the built bundles> <out>
// copies the installers there (without spaces: GitHub changes them in names)
// and writes ./latest.json, which installed apps read to find a new version.
// The Mac app is built apart from the others: a latest.json that is already
// there keeps its other systems.
import {
  cpSync,
  existsSync,
  mkdirSync,
  readdirSync,
  readFileSync,
  writeFileSync,
} from 'node:fs'
import { basename, join } from 'node:path'
import { pathToFileURL } from 'node:url'

const RELEASES = 'https://github.com/TheMeteoRain/piano-staff/releases/download'
// only these can replace themselves; a .deb or .rpm finds nothing
const SELF_UPDATING = {
  'linux-x86_64-appimage': '.AppImage',
  'windows-x86_64-nsis': '-setup.exe',
  // one build for both kinds of Mac
  'darwin-aarch64-app': '.app.tar.gz',
  'darwin-x86_64-app': '.app.tar.gz',
}
const ATTACHED = [
  '.AppImage',
  '-setup.exe',
  '.dmg',
  '.app.tar.gz',
  '.deb',
  '.rpm',
]
const assetName = (path) => basename(path).replaceAll(' ', '-')

/**
 * @param {string} version
 * @param {string[]} systems the ones that were built: linux, windows, darwin
 * @param {{ path: string, signature?: string }[]} files
 * @param {{ platforms: object }} [released] the release's latest.json so far
 */
export function manifest(version, systems, files, released) {
  const built = Object.entries(SELF_UPDATING).filter(([platform]) =>
    systems.includes(platform.split('-')[0]),
  )
  const platforms = Object.fromEntries(
    built.map(([platform, ending]) => {
      const file = files.find(
        (f) => f.path.endsWith(ending) && f.path.includes(`_${version}_`),
      )
      if (!file?.signature)
        throw new Error(`No signed ${ending} of version ${version}`)
      return [
        platform,
        {
          signature: file.signature,
          url: `${RELEASES}/v${version}/${assetName(file.path)}`,
        },
      ]
    }),
  )
  return { version, platforms: { ...released?.platforms, ...platforms } }
}

if (import.meta.url === pathToFileURL(process.argv[1] ?? '').href) {
  const [version, systems, from, out] = process.argv.slice(2)
  const all = readdirSync(from, { recursive: true }).map((f) => join(from, f))
  const files = all
    .filter((path) => ATTACHED.some((ending) => path.endsWith(ending)))
    .map((path) => ({
      path,
      signature: all.includes(`${path}.sig`)
        ? readFileSync(`${path}.sig`, 'utf8').trim()
        : undefined,
    }))
  const released = existsSync('latest.json')
    ? JSON.parse(readFileSync('latest.json', 'utf8'))
    : undefined
  const latest = manifest(version, systems.split(' '), files, released)
  mkdirSync(out, { recursive: true })
  for (const { path } of files) cpSync(path, join(out, assetName(path)))
  writeFileSync('latest.json', JSON.stringify(latest, null, 2))
}
