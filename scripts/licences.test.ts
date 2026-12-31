import { existsSync, mkdirSync, mkdtempSync, readFileSync, symlinkSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { dirname, join, resolve } from 'node:path'
import { fileURLToPath } from 'node:url'
import { describe, expect, it } from 'vitest'
import { crates } from './crates'
import {
  licenceParts,
  packageDir,
  repositoryUrl,
  type PartsFile,
} from './licences'

const partsFile = fileURLToPath(new URL('../apps/web/licences/parts.json', import.meta.url))

describe('packageDir', () => {
  it('finds the package folder of a bundled file', () => {
    expect(
      packageDir('/w/node_modules/.pnpm/vue@3/node_modules/vue/dist/vue.js'),
    ).toBe('/w/node_modules/.pnpm/vue@3/node_modules/vue')
    expect(packageDir('\0/w/node_modules/@vue/shared/x.js?commonjs')).toBe(
      '/w/node_modules/@vue/shared',
    )
    expect(packageDir('/w/packages/core/src/index.ts')).toBeUndefined()
  })
})

describe('repositoryUrl', () => {
  it('turns a repository field into a web address', () => {
    expect(repositoryUrl('git+https://github.com/vuejs/core.git')).toBe(
      'https://github.com/vuejs/core',
    )
    expect(repositoryUrl('github:lukeed/clsx')).toBe(
      'https://github.com/lukeed/clsx',
    )
    expect(repositoryUrl('jakearchibald/idb')).toBe(
      'https://github.com/jakearchibald/idb',
    )
  })
})

function fakePackage(root: string, json: object, licence?: string) {
  const dir = join(root, 'node_modules', (json as { name: string }).name)
  mkdirSync(dir, { recursive: true })
  writeFileSync(join(dir, 'package.json'), JSON.stringify(json))
  if (licence) writeFileSync(join(dir, 'LICENSE'), licence)
  return dir
}

describe('licenceParts', () => {
  const none: PartsFile = { parts: [], packageTexts: {} }

  it('makes one part per package with its version, licence and text', () => {
    const root = mkdtempSync(join(tmpdir(), 'licences-'))
    const repo = { type: 'git', url: 'git+https://github.com/vuejs/core.git' }
    const mit = 'MIT\n\nCopyright (c) 2018-present, Yuxi (Evan) You\n'
    const dirs = [
      // no licence file: takes the one of a package from the same source
      fakePackage(root, {
        name: '@vue/shared',
        version: '3.5.44',
        license: 'MIT',
        repository: repo,
      }),
      fakePackage(
        root,
        {
          name: 'vue',
          version: '3.5.44',
          license: 'MIT',
          repository: 'github:vuejs/core',
          description: 'The framework',
        },
        mit,
      ),
      fakePackage(
        root,
        {
          name: 'idb',
          version: '8.0.3',
          license: 'ISC',
          repository: 'jakearchibald/idb',
        },
        'ISC',
      ),
    ]
    expect(licenceParts(dirs, none, root)).toEqual([
      {
        name: '@vue/shared',
        version: '3.5.44',
        licence: 'MIT',
        text: mit.trim(),
        keywords: [],
      },
      {
        name: 'idb',
        version: '8.0.3',
        licence: 'ISC',
        text: 'ISC',
        keywords: [],
      },
      {
        name: 'vue',
        version: '3.5.44',
        licence: 'MIT',
        text: mit.trim(),
        keywords: [],
      },
    ])
  })

  it('lists a package reached by two paths once', () => {
    const root = mkdtempSync(join(tmpdir(), 'licences-'))
    const dir = fakePackage(root, { name: 'idb', version: '8.0.3', license: 'ISC' }, 'ISC')
    symlinkSync(dir, join(root, 'idb-link'))
    expect(licenceParts([dir, join(root, 'idb-link')], none, root)).toHaveLength(1)
  })

  it('fails, naming each one, when a licence or its text is missing', () => {
    const root = mkdtempSync(join(tmpdir(), 'licences-'))
    const dirs = [
      fakePackage(root, { name: 'no-file', license: 'MIT' }),
      fakePackage(root, { name: 'no-licence' }, 'text'),
    ]
    const parts: PartsFile = {
      parts: [{ name: 'Font', licence: 'OFL-1.1', texts: ['gone.txt'] }],
      packageTexts: {},
    }
    expect(() => licenceParts(dirs, parts, root)).toThrowErrorMatchingInlineSnapshot(`
      [Error: Open-source licences: add these to the app's licences/parts.json:
        no-licence: no licence in package.json
        no-file: no licence file
        Font: no file gone.txt]
    `)
  })

  it('gives a package without a licence file the text the parts file names', () => {
    const root = mkdtempSync(join(tmpdir(), 'licences-'))
    writeFileSync(join(root, 'smplr.txt'), 'MIT License')
    const dirs = [fakePackage(root, { name: 'smplr', license: 'MIT' })]
    const [part] = licenceParts(dirs, { parts: [], packageTexts: { smplr: 'smplr.txt' } }, root)
    expect(part!.text).toBe('MIT License')
  })
})

describe('licences/parts.json', () => {
  const file: PartsFile = JSON.parse(readFileSync(partsFile, 'utf8'))

  it('gives every part that is not a package a licence and its text', () => {
    const parts = licenceParts([], file, dirname(partsFile))
    expect(parts.map((p) => p.name)).toEqual(file.parts.map((p) => p.name).sort((a, b) => a.localeCompare(b, 'en', { sensitivity: 'base' })))
    for (const part of parts) {
      expect(part.licence, part.name).not.toBe('')
      expect(part.version, part.name).toBe(file.parts.find((p) => p.name === part.name)?.version ?? '')
      expect(part.text.length, part.name).toBeGreaterThan(100)
    }
  })

  it('names a licence text that exists for each package listed', () => {
    for (const [name, path] of Object.entries(file.packageTexts))
      expect(existsSync(resolve(dirname(partsFile), path)), name).toBe(true)
  })

  // each system links other crates, and only a release builds for them all;
  // Cargo may first have to download them
  it.each(['x86_64-unknown-linux-gnu', 'x86_64-pc-windows-msvc', 'universal-apple-darwin'])(
    'has the licence of every crate in the desktop app for %s',
    { timeout: 120_000 },
    (target) => {
      const cargo = fileURLToPath(new URL('../apps/desktop/src-tauri/Cargo.toml', import.meta.url))
      const found = crates(cargo, target)
      expect(licenceParts([], file, dirname(partsFile), found).length).toBeGreaterThan(found.length)
    },
  )
})
