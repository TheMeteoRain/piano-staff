import { beforeAll, expect, it } from 'vitest'
import createVerovioModule from 'verovio/wasm'
import { VerovioToolkit } from 'verovio/esm'
import { loadScore, renderPage, renderPages, renderSnippet } from '../src'
import { safeSvg } from '../src/safe-svg'
import type { VerovioToolkit as Toolkit } from '../src/toolkit'
import { PAPER_VIEW } from '@piano-staff/core'

let tk: Toolkit
beforeAll(async () => {
  tk = new VerovioToolkit(await createVerovioModule())
})

const mei = (svg: string) => `<?xml version="1.0" encoding="UTF-8"?>
<mei xmlns="http://www.music-encoding.org/ns/mei" meiversion="5.0"><music><body><mdiv><score>
<scoreDef><symbolTable><symbolDef xml:id="s1"><svg xmlns="http://www.w3.org/2000/svg" xmlns:xlink="http://www.w3.org/1999/xlink" width="100" height="100">${svg}</svg></symbolDef></symbolTable>
<staffGrp><staffDef n="1" lines="5" clef.shape="G" clef.line="2"/></staffGrp></scoreDef>
<section><measure n="1"><staff n="1"><layer n="1"><note xml:id="n1" pname="c" oct="5" dur="1"/></layer></staff>
<trill staff="1" tstamp="1" altsym="#s1"/><mordent staff="1" tstamp="1" altsym="#s1"/><fermata staff="1" tstamp="1" altsym="#s1"/></measure></section></score></mdiv></body></music></mei>`

const ATTACKS = [
  '<rect id="mine" width="9" height="9" onclick="hit()"/>',
  '<rect id="mine" width="9" height="9"><set attributeName="x" to="1" onbegin="hit()"/></rect>',
  '<rect id="mine" width="9" height="9"/><foreignObject width="9" height="9"><img xmlns="http://www.w3.org/1999/xhtml" src="x" onerror="hit()"/></foreignObject>',
  '<rect id="mine" width="9" height="9"/><script>hit()</script>',
  '<a xlink:href="javascript:hit()"><rect id="mine" width="9" height="9"/></a>',
  '<rect id="mine" width="9" height="9"/><use xlink:href="https://example.org/x.svg#a"/>',
]
const RUNS =
  /<(?:script|set|animate|foreignObject|img|a)\b|[\s"'/]on\w+\s*=|(?<!data-)href\s*=\s*["'](?!#)/i

it.each(ATTACKS)('runs nothing a file brings: %s', (svg) => {
  const bytes = new TextEncoder().encode(mei(svg)).buffer as ArrayBuffer
  loadScore(tk, bytes)
  // the file's own drawing does reach the picture
  expect(tk.renderToSVG(1)).toContain('mine')
  expect(tk.renderToSVG(1)).toMatch(RUNS)
  const drawings = [
    renderPage(tk, 1, 'page'),
    ...renderPages(tk, 'page', PAPER_VIEW),
    renderSnippet(tk, mei(svg)),
  ]
  for (const drawing of drawings) {
    expect(drawing).toContain('class="note')
    expect(drawing).not.toMatch(RUNS)
  }
})

it('leaves words and the drawing’s own links as they are', () => {
  const svg =
    '<svg><use xlink:href="#a"/><text x="1">Come on, sing on = and &lt;on&gt;</text></svg>'
  expect(safeSvg(svg)).toBe(svg.replace('on =', 'data-on ='))
  expect(safeSvg('<svg/onload=hit()>')).toBe('<svg/data-onload=hit()>')
})
