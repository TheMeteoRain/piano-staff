// /privacy.html, the address given to others (Google Play, the marketing
// page): the text of Settings › About › Privacy as a page that needs no
// scripts, so programs that check the link can read it too.
import { readFileSync } from 'node:fs'
import type { Plugin } from 'vite'
import {
  PRIVACY_CHANGED,
  PRIVACY_CONTACT,
  privacySections,
  strongParts,
} from '../../../packages/core/src/about/privacy.ts'

const escaped = (text: string) =>
  text.replaceAll('&', '&amp;').replaceAll('<', '&lt;')
const line = (text: string) =>
  strongParts(text)
    .map((p) => (p.strong ? `<b>${escaped(p.text)}</b>` : escaped(p.text)))
    .join('')
const heading = (title: string, id?: string) =>
  `<h2${id ? ` id="${id}"` : ''}>${escaped(title)}</h2>`

export function privacyHtml(monitored: boolean, tokens: string): string {
  const text = privacySections(monitored).flatMap(({ title, id, blocks }) => [
    ...(title ? [heading(title, id)] : []),
    ...blocks.map((block) =>
      typeof block === 'string'
        ? `<p>${line(block)}</p>`
        : `<ul>${block.map((point) => `<li>${line(point)}</li>`).join('')}</ul>`,
    ),
  ])
  const { title, before, email, after } = PRIVACY_CONTACT
  return `<!doctype html>
<html lang="en">
<head>
<meta charset="utf-8" />
<meta name="viewport" content="width=device-width, initial-scale=1" />
<title>Privacy · Musical Sight</title>
<link rel="icon" href="/icons/icon.svg" />
<style>
${tokens}
body { margin: 0; background: var(--ground); color: var(--ink-2); font: 16px/1.6 system-ui, sans-serif; }
main { max-width: 65ch; margin: 0 auto; padding: 24px 20px 64px; }
h1, h2, b { color: var(--ink); }
h1 { margin: 24px 0 8px; font-size: 34px; line-height: 1.1; }
h2 { margin: 32px 0 0; font-size: 18px; }
p, ul { margin: 8px 0 0; }
li { margin-top: 8px; }
a { color: var(--accent); }
</style>
</head>
<body>
<main>
<a href="/">Musical Sight</a>
<h1>Privacy</h1>
<p>${PRIVACY_CHANGED}</p>
${text.join('\n')}
${heading(title)}
<p>${escaped(before)} <a href="mailto:${email}">${email}</a> ${escaped(after)}</p>
</main>
</body>
</html>
`
}

export const privacyPage = (monitored: boolean): Plugin => ({
  name: 'privacy-page',
  apply: 'build',
  generateBundle() {
    const tokens = new URL(
      '../../../packages/tokens/src/tokens.css',
      import.meta.url,
    )
    this.emitFile({
      type: 'asset',
      fileName: 'privacy.html',
      source: privacyHtml(monitored, readFileSync(tokens, 'utf8')),
    })
  },
})
