// The system libraries an AppImage carries, for its list of open-source
// licences: an AppImage holds copies of Ubuntu's libraries, which a .deb
// takes from the system. Run in docker/build's Ubuntu after the AppImage is
// built once (docker/build/run.sh):
//   node scripts/appimage-licences.ts <AppDir> <out>
// It names the package each library comes from, and writes the list, every
// package's licence notice and the licences they refer to, with the Tauri
// config (<out>/tauri.json) that puts them into the AppImage built next.
import { execFileSync } from 'node:child_process'
import {
  cpSync,
  mkdirSync,
  readdirSync,
  readFileSync,
  rmSync,
  writeFileSync,
} from 'node:fs'
import { basename, join, resolve } from 'node:path'
import { pathToFileURL } from 'node:url'

interface UbuntuPackage {
  name: string
  /** the project it is built from, which can make several packages */
  source: string
  version: string
}

/** One row per project, with its licence from `licences`
 * (apps/desktop/licences/appimage.json). Throws, naming them all, when a
 * project has none there. */
export function systemParts(
  packages: UbuntuPackage[],
  licences: Record<string, string>,
) {
  const versions = new Map(packages.map((p) => [p.source, p.version]))
  const missing = [...versions.keys()].filter((source) => !licences[source])
  if (missing.length)
    throw new Error(
      `Add the licences of these to apps/desktop/licences/appimage.json: ${missing.join(', ')}`,
    )
  return [...versions]
    .map(([name, version]) => ({ name, version, licence: licences[name]! }))
    .sort((a, b) => a.name.localeCompare(b.name, 'en'))
}

/** The packages the libraries in the AppDir come from; dpkg fails on a file
 * no package has. */
function packagesIn(appDir: string): UbuntuPackage[] {
  const run = (command: string, args: string[]) =>
    execFileSync(command, args, { encoding: 'utf8', maxBuffer: 1 << 26 })
  const files = ['usr/lib', 'usr/share/glib-2.0']
    .flatMap((dir) =>
      readdirSync(join(appDir, dir), { recursive: true, withFileTypes: true }),
    )
    // made while bundling
    .filter((f) => f.isFile() && !/\.(cache|compiled)$/.test(f.name))
    .map((f) => `*/${f.name}`)
  const names = run('dpkg-query', ['-S', ...new Set(files)])
    .split('\n')
    .filter((line) => line && !line.startsWith('diversion by'))
    .flatMap((line) => line.slice(0, line.indexOf(': ')).split(', '))
  const format =
    '${Package}\\t${source:Package}\\t${source:Upstream-Version}\\n'
  return run('dpkg-query', ['-W', '-f', format, ...new Set(names)])
    .trim()
    .split('\n')
    .map((line) => {
      const [name, source, version] = line.split('\t') as [
        string,
        string,
        string,
      ]
      return { name, source, version }
    })
}

if (import.meta.url === pathToFileURL(process.argv[1] ?? '').href) {
  const [appDir, to] = process.argv.slice(2) as [string, string]
  const out = resolve(to)
  const data = resolve(import.meta.dirname, '../apps/desktop/licences')
  const packages = packagesIn(appDir)
  const parts = [
    // what starts an AppImage; its notice names the libraries inside it
    { name: 'AppImage runtime', version: '', licence: 'MIT' },
    ...systemParts(
      packages,
      JSON.parse(readFileSync(join(data, 'appimage.json'), 'utf8')),
    ),
  ]

  rmSync(out, { recursive: true, force: true })
  const notice = (name: string, from: string) => {
    mkdirSync(join(out, 'doc', name), { recursive: true })
    writeFileSync(join(out, 'doc', name, 'copyright'), readFileSync(from))
  }
  for (const { name } of packages)
    notice(name, `/usr/share/doc/${name}/copyright`)
  notice('appimage-runtime', join(data, 'appimage-runtime.txt'))
  cpSync('/usr/share/common-licenses', join(out, 'common-licenses'), {
    recursive: true,
    dereference: true,
  })
  mkdirSync(join(out, 'musical-sight'))
  writeFileSync(join(out, 'musical-sight/licences.json'), JSON.stringify(parts))
  const files = Object.fromEntries(
    ['doc', 'common-licenses', 'musical-sight'].map((dir) => [
      `/usr/share/${dir}`,
      join(out, dir),
    ]),
  )
  writeFileSync(
    join(out, 'tauri.json'),
    JSON.stringify({ bundle: { linux: { appimage: { files } } } }),
  )
  console.log(`${basename(appDir)}: ${parts.length} system parts`)
}
