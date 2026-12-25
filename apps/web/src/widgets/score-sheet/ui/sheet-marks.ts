// Edit mode's marks on the engraving (DESIGN.md, Score editor › Marks):
// which mark is under a point, where a line's two ends are drawn, and a
// mark lifted to be dragged (it moves with the pointer while a copy at 25%
// stays where it was).
import { SHEET_MARKS } from '../model/caret'

const SELECTOR = SHEET_MARKS.map((c) => `g.${c}`).join(', ')

/** An element's box relative to the element the pages are in. */
export function boxIn(root: Element, el: Element) {
  const r = el.getBoundingClientRect()
  const o = root.getBoundingClientRect()
  return { x: r.left - o.left, y: r.top - o.top, w: r.width, h: r.height }
}

/** The mark under a point (its element id): the smallest whose box, grown
 * by `slack` and to at least `min` each way, holds it. */
export function markAt(root: Element, x: number, y: number, slack: number, min = 0) {
  let best: { id: string; area: number } | undefined
  for (const g of root.querySelectorAll(SELECTOR)) {
    if (!g.id || g.classList.contains('mark-source')) continue
    const b = boxIn(root, g)
    if (!b.w && !b.h) continue
    const padX = Math.max(slack, (min - b.w) / 2)
    const padY = Math.max(slack, (min - b.h) / 2)
    if (x < b.x - padX || x > b.x + b.w + padX || y < b.y - padY || y > b.y + b.h + padY)
      continue
    const area = b.w * b.h
    if (!best || area < best.area) best = { id: g.id, area }
  }
  return best?.id
}

/** Where a line's ends are drawn: the start at its first element's left,
 * the stop at its last element's right, each halfway down. */
export function lineEnds(root: Element, ids: string[]) {
  const els = ids.flatMap((id) => {
    const el = root.ownerDocument.getElementById(id)
    return el ? [el] : []
  })
  if (!els.length) return undefined
  const first = boxIn(root, els[0]!)
  const last = boxIn(root, els.at(-1)!)
  return {
    start: { x: first.x, y: first.y + first.h / 2 },
    stop: { x: last.x + last.w, y: last.y + last.h / 2 },
  }
}

/** A mark's elements lifted to be dragged: `move` shifts them on screen,
 * `drop` puts everything back as it was. */
export function liftMark(root: Element, ids: string[]) {
  const lifted = ids.flatMap((id) => {
    const el = root.ownerDocument.getElementById(id)
    if (!(el instanceof SVGGraphicsElement)) return []
    const copy = el.cloneNode(true) as SVGGraphicsElement
    for (const x of [copy, ...copy.querySelectorAll('[id]')]) x.removeAttribute('id')
    copy.classList.remove('just-added', 'hover-target')
    copy.classList.add('mark-source')
    el.before(copy)
    return [{ el, copy, transform: el.getAttribute('transform') }]
  })
  return {
    move(dx: number, dy: number) {
      for (const { el, transform } of lifted) {
        const ctm = (el.parentNode as SVGGraphicsElement).getScreenCTM()
        if (!ctm) continue
        el.setAttribute(
          'transform',
          `translate(${dx / ctm.a} ${dy / ctm.d})${transform ? ` ${transform}` : ''}`,
        )
      }
    },
    drop() {
      for (const { el, copy, transform } of lifted) {
        copy.remove()
        if (transform) el.setAttribute('transform', transform)
        else el.removeAttribute('transform')
      }
    },
  }
}
