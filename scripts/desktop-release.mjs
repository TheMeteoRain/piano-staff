// Gathers what a desktop release puts on GitHub:
//   node scripts/desktop-release.mjs <folder with the built bundles> <out>
// copies the installers there (without spaces: GitHub changes them in names)
// and writes latest.json, which installed apps read to find a new version.
import {
  cpSync,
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

/** @param {string} version @param {{ path: string, signature?: string }[]} files */
export function manifest(version, files) {
  const platforms = Object.fromEntries(
    Object.entries(SELF_UPDATING).map(([platform, ending]) => {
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
  return { version, platforms }
}

if (import.meta.url === pathToFileURL(process.argv[1] ?? '').href) {
  const [from, out] = process.argv.slice(2)
  const { version } = JSON.parse(readFileSync('package.json', 'utf8'))
  const all = readdirSync(from, { recursive: true }).map((f) => join(from, f))
  const files = all
    .filter((path) => ATTACHED.some((ending) => path.endsWith(ending)))
    .map((path) => ({
      path,
      signature: all.includes(`${path}.sig`)
        ? readFileSync(`${path}.sig`, 'utf8').trim()
        : undefined,
    }))
  const latest = manifest(version, files)
  mkdirSync(out, { recursive: true })
  for (const { path } of files) cpSync(path, join(out, assetName(path)))
  writeFileSync(join(out, 'latest.json'), JSON.stringify(latest, null, 2))
}
