import type { VerovioToolkit } from './toolkit'

// A score file can bring its own SVG (an MEI `symbolDef`), which Verovio copies
// into the drawing as it is, scripts and all.

/** What Verovio itself draws with. */
const DRAWN = 'svg|g|defs|symbol|use|path|polygon|polyline|line|rect|circle|ellipse|text|tspan|style|title|desc'

const FOREIGN_TAG = new RegExp(`<(?!/?(?:${DRAWN})[\\s/>])`, 'gi')
const HANDLER = /(?<=[\s"'/])on(?=[\w:.-]*\s*=)/gi
const OUTSIDE_LINK = /\bhref(?=\s*=(?!\s*["']#))/gi

/** A drawing that can't run anything: only drawing elements, no event
 * handlers, and links only to its own parts. */
export const safeSvg = (svg: string) =>
  svg
    .replace(FOREIGN_TAG, '&lt;')
    .replace(HANDLER, 'data-on')
    .replace(OUTSIDE_LINK, 'data-href')

/** One page of the loaded score as an SVG that is safe to put in a page. The
 * only way to draw: nothing else calls `renderToSVG`. */
export const drawn = (tk: VerovioToolkit, page = 1) => safeSvg(tk.renderToSVG(page))
