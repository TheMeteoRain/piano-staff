// Builds apps/web for the end-to-end tests, unless nothing it bundles changed
// since the last build in this worktree. The stamp (sizes and modification
// times of the sources, the lockfile and the build switches) is kept next to
// the build in apps/web/dist.
import { execFileSync } from 'node:child_process'
import { createHash } from 'node:crypto'
import { readdirSync, readFileSync, statSync, writeFileSync } from 'node:fs'
import { join } from 'node:path'

const root = new URL('..', import.meta.url).pathname
const stampFile = join(root, 'apps/web/dist/.e2e-build')
const skip = new Set(['node_modules', 'dist', 'dist-tauri', 'test'])

function* files(dir) {
  for (const entry of readdirSync(dir, { withFileTypes: true })) {
    if (skip.has(entry.name)) continue
    const path = join(dir, entry.name)
    if (entry.isDirectory()) yield* files(path)
    else yield path
  }
}

function stamp() {
  const hash = createHash('sha256')
  hash.update(`${process.env.DEVELOPMENT_TOOLS}\n`)
  const sources = [
    ...files(join(root, 'apps/web')),
    ...files(join(root, 'packages')),
    ...['pnpm-lock.yaml', 'tsconfig.json', 'tsconfig.packages.json'].map((f) =>
      join(root, f),
    ),
  ].sort()
  for (const file of sources) {
    const { size, mtimeMs } = statSync(file)
    hash.update(`${file}|${size}|${mtimeMs}\n`)
  }
  return hash.digest('hex')
}

// GitHub's test jobs get the build another job made (application.yml)
if (process.env.E2E_BUILT) {
  statSync(join(root, 'apps/web/dist/index.html'))
  console.log('Using the build made before.')
  process.exit()
}

const now = stamp()
let last
try {
  last = readFileSync(stampFile, 'utf8')
} catch {
  last = undefined
}
if (last === now) {
  console.log(
    'apps/web is unchanged since its last build; reusing apps/web/dist.',
  )
} else {
  execFileSync('pnpm', ['build'], { cwd: root, stdio: 'inherit' })
  writeFileSync(stampFile, now)
}
