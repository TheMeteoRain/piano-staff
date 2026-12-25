// The Rust crates in the desktop app, for its list of open-source licences
// (scripts/licences.ts): what Cargo.lock resolves for one system, without
// what only builds the app (build scripts, macros, tests).
import { execFileSync } from 'node:child_process'
import { dirname } from 'node:path'
import { licenceTexts, repositoryUrl, type Package } from './licences.ts'

interface Metadata {
  packages: {
    id: string
    name: string
    version: string
    license: string | null
    repository: string | null
    manifest_path: string
    targets: { kind: string[] }[]
  }[]
  resolve: {
    root: string
    nodes: {
      id: string
      deps: { pkg: string; dep_kinds: { kind: string | null }[] }[]
    }[]
  }
}

/** The crates linked into the program of `metadata`, which itself is left out. */
export function linkedCrates({ packages, resolve }: Metadata) {
  const byId = new Map(packages.map((p) => [p.id, p]))
  const deps = new Map(resolve.nodes.map((n) => [n.id, n.deps]))
  const found = new Set([resolve.root])
  // a Set's walk includes what is added on the way
  for (const id of found)
    for (const { pkg, dep_kinds } of deps.get(id) ?? []) {
      const macro = byId
        .get(pkg)!
        .targets.some((t) => t.kind[0] === 'proc-macro')
      if (!macro && dep_kinds.some((d) => d.kind === null)) found.add(pkg)
    }
  found.delete(resolve.root)
  return [...found].map((id) => byId.get(id)!)
}

/** `target` is a Rust target triple; this computer's without one. */
export function crates(manifest: string, target?: string): Package[] {
  const run = (command: string, args: string[]) =>
    execFileSync(command, args, { encoding: 'utf8', maxBuffer: 1 << 28 })
  // Tauri's name for the Mac app of both processors
  const triple =
    target === 'universal-apple-darwin'
      ? 'aarch64-apple-darwin'
      : (target ?? /^host: (.+)$/m.exec(run('rustc', ['-vV']))![1]!)
  const metadata: Metadata = JSON.parse(
    run('cargo', [
      'metadata',
      '--format-version=1',
      '--locked',
      '--manifest-path',
      manifest,
      '--filter-platform',
      triple,
    ]),
  )
  return linkedCrates(metadata).map((p) => {
    // older crates write "MIT/Apache-2.0"
    const licence = p.license?.replace(/\s*\/\s*/g, ' OR ')
    const files = licenceTexts(dirname(p.manifest_path))
    // of a choice of licences, MIT's short text is enough
    const mit = licence?.includes(' AND ')
      ? undefined
      : files.find((f) => /mit$|mit\./i.test(f.name))
    return {
      name: p.name,
      version: p.version,
      licence,
      url: p.repository ? repositoryUrl(p.repository) : undefined,
      texts: (mit ? [mit] : files).map((f) => f.text),
    }
  })
}
