// Settings › About › Open-source licences: the list maker both apps' builds
// use (the web's Vite plugin in apps/web/build/licences.ts, the phone's
// webpack plugin in apps/mobile/webpack.config.js). Given the package
// folders a build's bundles hold, and the desktop app's Rust crates
// (scripts/crates.ts), it makes one part per package, adds the
// parts that are not packages (fonts, samples, models: the app's
// licences/parts.json) and returns the list with each part's licence text.
// A package or part with no licence or licence text fails the build, naming
// it, so it can be added to licences/parts.json.
import { existsSync, readdirSync, readFileSync } from 'node:fs'
import { join, resolve } from 'node:path'

/** One row of the list: a package, or a part that is not a package (a
 * font, samples, a model). */
export interface LicencePart {
  name: string
  /** the package's version; a part's when its source names one, else '' */
  version: string
  /** SPDX style: "MIT", "Apache-2.0", "OFL-1.1" */
  licence: string
  /** the full licence text, which ships with the app */
  text: string
  /** further names a part is found by in search */
  keywords: string[]
}

/** licences/parts.json: the parts that are not packages, and the licence
 * texts of packages that ship without one (by package name, or by repository
 * for all of its packages); text paths are relative to the data file */
export interface PartsFile {
  parts: (Omit<LicencePart, 'version' | 'text' | 'keywords'> & {
    /** only when its source names one */
    version?: string
    texts: string[]
    keywords?: string[]
  })[]
  packageTexts: Record<string, string>
}

export interface Package {
  name: string
  version: string
  licence?: string
  url?: string
  texts: string[]
}

/** The folder of the package in node_modules that holds `file`. */
export function packageDir(file: string): string | undefined {
  const path = file.replace(/^\0/, '').split('?')[0]!.replaceAll('\\', '/')
  const at = path.lastIndexOf('/node_modules/')
  if (at < 0) return undefined
  const parts = path.slice(at + '/node_modules/'.length).split('/')
  const name = parts[0]!.startsWith('@') ? parts.slice(0, 2) : parts.slice(0, 1)
  if (name.some((p) => !p)) return undefined
  return path.slice(0, at) + '/node_modules/' + name.join('/')
}

const LICENCE_FILE = /^(licen[cs]e|copying|unlicense)/i

/** The licence files in a package's folder. */
export const licenceTexts = (dir: string) =>
  readdirSync(dir, { withFileTypes: true })
    .filter((f) => f.isFile() && LICENCE_FILE.test(f.name))
    .map((f) => f.name)
    .sort()
    .map((name) => ({ name, text: readFileSync(join(dir, name), 'utf8') }))

function readPackage(dir: string): Package {
  const json = JSON.parse(readFileSync(join(dir, 'package.json'), 'utf8'))
  const raw = json.license ?? json.licenses
  const licence = Array.isArray(raw)
    ? raw.map((l) => l.type ?? l).join(' OR ')
    : typeof raw === 'object'
      ? raw?.type
      : raw
  const repo =
    typeof json.repository === 'string' ? json.repository : json.repository?.url
  return {
    name: json.name,
    version: json.version ?? '',
    licence: licence?.replace(/^\((.*)\)$/, '$1'),
    url: repo ? repositoryUrl(repo) : json.homepage,
    texts: licenceTexts(dir).map((f) => f.text),
  }
}

/** A repository field as a web address: `git+https://…/x.git`,
 * `github:owner/x` and `owner/x` become `https://github.com/owner/x`. */
export function repositoryUrl(repo: string): string {
  const url = repo
    .replace(/^git\+/, '')
    .replace(/^git:\/\//, 'https://')
    .replace(/^git@github\.com:/, 'https://github.com/')
    .replace(/^github:/, 'https://github.com/')
    .replace(/^([\w.-]+\/[\w.-]+)$/, 'https://github.com/$1')
    .replace(/#.*$/, '')
    .replace(/\.git$/, '')
    .replace(/\/$/, '')
  return url.replace(/^http:\/\//, 'https://')
}

const unique = (texts: string[]) => [...new Set(texts.map((t) => t.trim()))]

/** The parts for a set of package folders, the parts file and `crates`, one
 * per package. Throws, naming them all, when a package has no licence or
 * a licence text, or a part's text file is missing. */
export function licenceParts(
  dirs: Iterable<string>,
  file: PartsFile,
  fileDir: string,
  crates: Package[] = [],
): LicencePart[] {
  const missing: string[] = []
  const text = (path: string, of: string) => {
    const full = resolve(fileDir, path)
    if (existsSync(full)) return readFileSync(full, 'utf8')
    missing.push(`${of}: no file ${path}`)
    return ''
  }
  const groups = new Map<string, Package[]>()
  // one package can be reached by two paths (a link and its target)
  const seen = new Set<string>()
  for (const p of [...[...new Set(dirs)].map(readPackage), ...crates]) {
    if (seen.has(`${p.name}@${p.version}`)) continue
    seen.add(`${p.name}@${p.version}`)
    const extra =
      file.packageTexts[p.name] ?? (p.url && file.packageTexts[p.url])
    if (!p.texts.length && extra) p.texts.push(text(extra, p.name))
    if (!p.licence) missing.push(`${p.name}: no licence in package.json`)
    const key = `${p.url ?? p.name}|${p.licence}`
    groups.set(key, [...(groups.get(key) ?? []), p])
  }
  const parts: LicencePart[] = [...groups.values()].flatMap((members) => {
    // a package without a licence file takes its group's: same source, same licence
    const shared = unique(members.flatMap((m) => m.texts))
    return members.map((m) => {
      const texts = m.texts.length ? unique(m.texts) : shared
      if (!texts.length) missing.push(`${m.name}: no licence file`)
      return {
        name: m.name,
        version: m.version,
        licence: m.licence ?? '',
        text: texts.join('\n\n'),
        keywords: [],
      }
    })
  })
  for (const part of file.parts) {
    const texts = unique(part.texts.map((t) => text(t, part.name)))
    parts.push({
      name: part.name,
      version: part.version ?? '',
      licence: part.licence,
      text: texts.join('\n\n'),
      keywords: part.keywords ?? [],
    })
  }
  if (missing.length)
    throw new Error(
      `Open-source licences: add these to the app's licences/parts.json:\n  ${missing.join('\n  ')}`,
    )
  return parts.sort(
    (a, b) =>
      a.name.localeCompare(b.name, 'en', { sensitivity: 'base' }) ||
      a.version.localeCompare(b.version, 'en', { numeric: true }),
  )
}
