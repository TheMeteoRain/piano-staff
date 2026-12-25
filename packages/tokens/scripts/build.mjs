// Generates src/tokens.css from the front matter of DESIGN.md, so code and
// design share one source. Run with `pnpm tokens`; a test fails when the
// committed CSS is out of date.
import { readFileSync, writeFileSync } from 'node:fs'
import { fileURLToPath } from 'node:url'
import { parse } from 'yaml'

const SCALE = /^(neutral|accent|warn|green|field-[a-z]+)-\d+$/
// White paper re-declares these light roles on notation surfaces (DESIGN.md)
const PAPER = [
  'thumb',
  'card',
  'ink',
  'ink-2',
  'hair',
  'hair-strong',
  'track',
  'staff',
  'note',
  'page-line',
  'page-ink',
  'accent',
  'on-accent',
  'accent-soft',
  'accent-soft-solid',
  'warn',
  'warn-soft',
  'warn-mark',
  'measure-hover',
]
// shadow strengths of DESIGN.md (Rest, Raised), named elevation-* in CSS
const SHADOWS = {
  light: {
    'elevation-rest':
      '0 1px 2px rgba(31, 45, 80, 0.04), 0 6px 18px -8px rgba(31, 45, 80, 0.12)',
    'elevation-raised':
      '0 2px 4px rgba(31, 45, 80, 0.05), 0 12px 28px -10px rgba(31, 45, 80, 0.2)',
  },
  dark: {
    'elevation-rest':
      '0 1px 2px rgba(0, 0, 0, 0.3), 0 8px 24px -10px rgba(0, 0, 0, 0.55)',
    'elevation-raised':
      '0 2px 4px rgba(0, 0, 0, 0.35), 0 14px 30px -10px rgba(0, 0, 0, 0.65)',
  },
}

export function buildTokens(designMd) {
  const front = designMd.match(/^---\n([\s\S]*?)\n---/)
  if (!front) throw new Error('DESIGN.md has no front matter')
  const { colors, rounded } = parse(front[1])

  const entries = Object.entries(colors)
  const scales = entries.filter(([k]) => SCALE.test(k))
  const roles = entries.filter(([k]) => !SCALE.test(k))
  const light = roles.filter(
    ([k]) => !k.endsWith('-dark') && !k.startsWith('piano-'),
  )
  const dark = roles
    .filter(([k]) => k.endsWith('-dark'))
    .map(([k, v]) => [k.slice(0, -5), v])
  const piano = roles.filter(([k]) => k.startsWith('piano-'))
  const lightValue = Object.fromEntries(light)

  // a role reference becomes its CSS variable
  const ref = (value) =>
    String(value).replace(
      /\{colors\.([\w-]+)\}/g,
      (_, name) => `var(--${name})`,
    )
  // the piano is never themed: a role it names resolves to the role's light value
  const lightRef = (value) =>
    String(value).replace(/\{colors\.([\w-]+)\}/g, (match, name) =>
      SCALE.test(name) ? `var(--${name})` : lightRef(lightValue[name] ?? match),
    )
  const decl = (pairs, indent, resolve = ref) =>
    pairs.map(([k, v]) => `${indent}--${k}: ${resolve(v)};`).join('\n')
  const darkRoles = (indent) =>
    [decl(dark, indent), decl(Object.entries(SHADOWS.dark), indent)].join('\n')

  return `/* Generated from DESIGN.md by packages/tokens/scripts/build.mjs. Do not edit; run \`pnpm tokens\`. */

/* Base scales: only the roles below use them */
:root {
${decl(scales, '  ')}
}

/* Roles, light theme */
:root {
  color-scheme: light dark;
${decl(light, '  ')}
${decl(Object.entries(SHADOWS.light), '  ')}
  --elevation-knob: 0 1px 2px rgba(27, 35, 51, 0.25);
${decl(
  Object.entries(rounded).map(([k, v]) => [`rounded-${k}`, v]),
  '  ',
)}
}

/* Roles, dark theme: follows the device unless data-theme pins a theme */
@media (prefers-color-scheme: dark) {
  :root:not([data-theme='light']) {
${darkRoles('    ')}
  }
}
:root[data-theme='dark'] {
${darkRoles('  ')}
}

/* The on-screen piano is never themed */
:root {
${decl(piano, '  ', lightRef)}
}

/* White paper: notation surfaces keep the light roles in every theme */
.paper {
${PAPER.map((k) => `  --${k}: ${lightRef(lightValue[k])};`).join('\n')}
}
`
}

/**
 * The same tokens for NativeScript, whose CSS has no media queries: it puts
 * `ns-root` and `ns-light`/`ns-dark` (from the device setting) on the root view
 * and `ns-modal` on modal roots, and variables inherit down the view tree.
 * Sizes are unitless (density-independent points).
 */
export function buildNativeTokens(designMd) {
  const web = buildTokens(designMd)
  const block = (start) => {
    const from = web.indexOf('{', web.indexOf(start)) + 1
    return (
      web
        .slice(from, web.indexOf('\n}', from))
        .replace(/^\s*color-scheme:.*\n/m, '')
        // NativeScript reads px as device pixels; unitless sizes are points
        .replace(/(\d)px\b/g, '$1')
    )
  }
  const dark = block(":root[data-theme='dark']")
  const paper = block('.paper {')
  const roots = '.ns-root,\n.ns-modal'
  return `/* Generated from DESIGN.md by packages/tokens/scripts/build.mjs. Do not edit; run \`pnpm tokens\`. */

/* Base scales, light roles and the never-themed piano */
${roots} {${block('/* Base scales')}${block('/* Roles, light theme */')}${block('/* The on-screen piano')}
}

/* Dark roles, following the device */
.ns-dark {${dark}
}

/* White paper: notation surfaces keep the light roles in every theme */
.paper {${paper}
}
`
}

if (process.argv[1] === fileURLToPath(import.meta.url)) {
  const root = new URL('../../../', import.meta.url)
  const design = readFileSync(new URL('DESIGN.md', root), 'utf8')
  writeFileSync(
    new URL('../src/tokens.css', import.meta.url),
    buildTokens(design),
  )
  writeFileSync(
    new URL('../src/tokens.native.css', import.meta.url),
    buildNativeTokens(design),
  )
  console.log('Wrote packages/tokens/src/tokens.css and tokens.native.css')
}
