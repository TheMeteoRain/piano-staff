// Settings › About › Open-source licences: the list of every open-source
// part that ships in the app, made by the build. A build collects the
// packages from node_modules that its bundles hold (the app, its workers,
// the service worker's imports and the stylesheet's @imports) and writes
// the list scripts/licences.ts makes from them to licences.json, which the
// service worker precaches, so the texts ship with the app. The desktop
// app's list has its Rust crates too. The
// development server bundles nothing and lists only the parts that are not
// packages.
import { readFileSync } from 'node:fs'
import { createRequire } from 'node:module'
import { dirname } from 'node:path'

import type { Plugin, Rolldown } from 'vite'
import {
  licenceParts,
  packageDir,
  type PartsFile,
} from '../../../scripts/licences.ts'
import { crates } from '../../../scripts/crates.ts'

export const LICENCES_FILE = 'licences.json'

/** The packages a module or stylesheet imports by name (`from 'x'`,
 * `import 'x'`, `@import 'x'`). */
function importedPackages(entry: string): string[] {
  const require = createRequire(entry)
  const source = readFileSync(entry, 'utf8')
  return [...source.matchAll(/(?:from|import)\s+['"]([^'"./][^'"]*)['"]/g)]
    .map((m) => packageDir(require.resolve(m[1]!)))
    .filter((d): d is string => !!d)
}

/**
 * The plugins: `app` for the app build, `worker` for its workers' builds;
 * `imports` are files whose imports the bundle doesn't show: the service
 * worker's entry, bundled by a build of its own, and the stylesheet, whose
 * packages (Tailwind CSS's preflight) are inlined as CSS (only their direct
 * imports are read: shortcut, the packages' own dependencies are not
 * followed; they are Workbox's own today, and Tailwind's CSS has none).
 * `cargo` is the desktop app's manifest, when the build is for it.
 */
export function licences(options: {
  partsFile: string
  imports: string[]
  cargo?: string
}) {
  const dirs = new Set<string>()
  const file = (): PartsFile =>
    JSON.parse(readFileSync(options.partsFile, 'utf8'))
  const fileDir = dirname(options.partsFile)
  // the chunks' modules, and the files assets were copied from (fonts a
  // stylesheet imports)
  const add = (bundle: Rolldown.OutputBundle) => {
    for (const out of Object.values(bundle))
      for (const file of out.type === 'chunk'
        ? out.moduleIds
        : out.originalFileNames) {
        const dir = packageDir(file)
        if (dir) dirs.add(dir)
      }
  }
  // a worker's build ends before the app's, which bundles its URL
  const worker: Plugin = {
    name: 'licences-worker',
    apply: 'build',
    generateBundle: (_, bundle) => add(bundle),
  }
  const app: Plugin = {
    name: 'licences',
    apply: 'build',
    generateBundle(_, bundle) {
      add(bundle)
      for (const entry of options.imports)
        for (const d of importedPackages(entry)) dirs.add(d)
      this.emitFile({
        type: 'asset',
        fileName: LICENCES_FILE,
        source: JSON.stringify(
          licenceParts(
            dirs,
            file(),
            fileDir,
            // the Tauri command names the system it builds for
            options.cargo
              ? crates(options.cargo, process.env.TAURI_ENV_TARGET_TRIPLE)
              : [],
          ),
        ),
      })
    },
  }
  const serve: Plugin = {
    name: 'licences-serve',
    apply: 'serve',
    configureServer(server) {
      server.middlewares.use((req, res, next) => {
        if (req.url?.split('?')[0] !== `/${LICENCES_FILE}`) return next()
        res.setHeader('Content-Type', 'application/json')
        res.end(JSON.stringify(licenceParts([], file(), fileDir)))
      })
    },
  }
  return { app: [app, serve], worker }
}
