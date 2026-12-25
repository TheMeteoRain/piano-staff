import { existsSync, readFileSync } from 'node:fs'
import { describe, expect, it } from 'vitest'
// @ts-expect-error -- plain JavaScript build script
import { buildNativeTokens, buildTokens } from '../scripts/build.mjs'

// DESIGN.md is only on the developer's machine; elsewhere there is nothing to
// compare the committed CSS with
const file = new URL('../../../DESIGN.md', import.meta.url)
const design = existsSync(file) ? readFileSync(file, 'utf8') : ''
const css: string = design && buildTokens(design)
const block = (selector: string) =>
  css.slice(css.indexOf(selector)).split('\n}')[0]!

describe.runIf(design)('tokens.css', () => {
  it('matches DESIGN.md (run `pnpm tokens` after changing it)', () => {
    expect(
      readFileSync(new URL('../src/tokens.css', import.meta.url), 'utf8'),
    ).toBe(css)
  })

  it('switches roles in dark mode', () => {
    expect(css).toMatch(/--accent: var\(--accent-600\);/)
    expect(block('@media (prefers-color-scheme: dark)')).toContain(
      '--accent: var(--accent-300);',
    )
    expect(block(":root[data-theme='dark']")).toContain(
      '--ground: var(--neutral-950);',
    )
  })

  it('keeps the piano and white paper on light values in every theme', () => {
    expect(css).toContain('--piano-correct: var(--accent-600);')
    expect(block('.paper')).toContain('--accent: var(--accent-600);')
    expect(block('.paper')).toContain('--card: var(--neutral-0);')
  })
})

describe.runIf(design)('tokens.native.css', () => {
  const native: string = design && buildNativeTokens(design)

  it('matches DESIGN.md (run `pnpm tokens` after changing it)', () => {
    expect(
      readFileSync(
        new URL('../src/tokens.native.css', import.meta.url),
        'utf8',
      ),
    ).toBe(native)
  })

  it('puts light roles on the root view and dark roles on .ns-dark', () => {
    const dark = native.slice(native.indexOf('.ns-dark {'))
    expect(native.slice(0, native.indexOf('.ns-dark {'))).toContain(
      '--accent: var(--accent-600);',
    )
    expect(dark.split('\n}')[0]).toContain('--accent: var(--accent-300);')
    expect(native).not.toContain('@media')
    // sizes in points: NativeScript reads px as device pixels
    expect(native).not.toMatch(/\dpx/)
    expect(native).toContain('--rounded-card: 12;')
  })
})
