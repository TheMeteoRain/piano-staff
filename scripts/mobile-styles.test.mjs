import { globSync, readFileSync } from 'node:fs'
import { expect, test } from 'vitest'

// Styles in a phone component reach the whole app, so a name styled by two
// components changes both.
test('no two phone components style the same class name', () => {
  const src = new URL('../apps/mobile/src/', import.meta.url).pathname
  const owners = new Map()
  for (const file of globSync('**/*.vue', { cwd: src })) {
    const text = readFileSync(src + file, 'utf8')
    for (const [, css] of text.matchAll(/<style[^>]*>([\s\S]*?)<\/style>/g))
      for (const [, selectors] of css
        .replace(/\/\*[\s\S]*?\*\//g, '')
        .matchAll(/([^{}]+)\{/g))
        for (const selector of selectors.split(',')) {
          const name = selector.trim().match(/^\.([\w-]+)$/)?.[1]
          if (name)
            owners.set(name, (owners.get(name) ?? new Set()).add(file))
        }
  }
  expect(owners.size).toBeGreaterThan(100)
  const shared = [...owners].filter(([, files]) => files.size > 1)
  expect(shared.map(([name, files]) => [name, ...files])).toEqual([])
})
