import { expect, it } from 'vitest'
import { linkedCrates } from './crates'

it('lists what is linked into the app, not what only builds it', () => {
  const crate = (id: string, kind = 'lib') => ({
    id,
    name: id,
    version: '1.0.0',
    license: 'MIT',
    repository: null,
    manifest_path: '',
    targets: [{ kind: [kind] }],
  })
  const dep = (pkg: string, kind: string | null = null) => ({
    pkg,
    dep_kinds: [{ kind }],
  })
  const packages = [
    crate('app'),
    crate('tauri'),
    crate('wry'),
    crate('cc'),
    crate('serde_derive', 'proc-macro'),
    crate('syn'),
  ]
  const nodes = [
    { id: 'app', deps: [dep('tauri'), dep('cc', 'build')] },
    { id: 'tauri', deps: [dep('wry'), dep('serde_derive')] },
    { id: 'wry', deps: [dep('tauri')] },
    { id: 'serde_derive', deps: [dep('syn')] },
  ]
  expect(
    linkedCrates({ packages, resolve: { root: 'app', nodes } }).map(
      (p) => p.name,
    ),
  ).toEqual(['tauri', 'wry'])
})
