// Maestro at work's illustration on the phone (FEATURES.md › Maestro at
// work), in a WebView as web draws it: one A4 paper per photo in a fanned
// pile, every step working on the top paper and sliding it to the back,
// driven by core's stack timeline from what the real reading reports. The
// app calls window.atWork.start(photos, fresh) when the view opens and
// window.atWork.report(progress) on each report. The view scales to the
// WebView's width; its motion always plays.
import {
  CIPHER,
  MEASURES,
  PILE_SCALE,
  SLOT_HEIGHT,
  SLOTS,
  SPACE,
  slotTop,
  stackTimeline,
  system,
  topX,
  type Frame,
  type LineFrame,
} from '@piano-staff/core/at-work'
import type { ReadingProgress } from '@piano-staff/core'

declare global {
  interface Window {
    atWork: {
      start(photos: number, fresh: boolean, theme: 'light' | 'dark'): void
      report(progress: ReadingProgress): void
    }
  }
}

const NS = 'http://www.w3.org/2000/svg'
const WIDTH = 184
// each photo lies at its own slight tilt until straightened
const TILTS = [-3.2, 2.4, -1.6, 2.8]
const CORNERS = [
  'left:-4px;top:-4px;border-width:2.5px 0 0 2.5px;--dx:-3px;--dy:-3px',
  'right:-4px;top:-4px;border-width:2.5px 2.5px 0 0;--dx:3px;--dy:-3px',
  'left:-4px;bottom:-4px;border-width:0 0 2.5px 2.5px;--dx:-3px;--dy:3px',
  'right:-4px;bottom:-4px;border-width:0 2.5px 2.5px 0;--dx:3px;--dy:3px',
]
const draw = (u: number) => (u < 0.5 ? 2 * u * u : 1 - (2 - 2 * u) ** 2 / 2)

function el<K extends keyof HTMLElementTagNameMap>(tag: K, className = '', parent?: Element) {
  const node = document.createElement(tag)
  node.className = className
  parent?.append(node)
  return node
}
const glyphPath = (d: string, x: number, y: number, k: number) =>
  `<path d="${d}" transform="translate(${x} ${y}) scale(${k} ${-k})"/>`
const rect = (r: { x: number; y: number; w: number; h: number }, cls = '') =>
  `<rect x="${r.x}" y="${r.y}" width="${r.w}" height="${r.h}"${cls ? ` class="${cls}"` : ''}/>`

/** a small integer hash: the same symbols on every visit */
const hash = (a: number, b: number) => {
  let x = (a * 374761393 + b * 668265263) | 0
  x = Math.imul(x ^ (x >>> 13), 1274126177)
  return (x ^ (x >>> 16)) >>> 0
}

/** A paper's scrambled symbols before its photo is detected. */
function cipher(parent: Element) {
  const svg = document.createElementNS(NS, 'svg')
  svg.setAttribute('viewBox', '0 0 212 300')
  svg.setAttribute('class', 'cipher')
  parent.append(svg)
  const places: { i: number; y: number; path: SVGPathElement }[] = []
  for (let y = 26, i = 0; y < 286; y += 13)
    for (let x = 18; x < 200; x += 12, i++) {
      if (hash(i, 0) % 10 > 6) continue
      const path = document.createElementNS(NS, 'path')
      path.setAttribute('transform', `translate(${x} ${y + 9}) scale(${13 / 1000} ${-13 / 1000})`)
      svg.append(path)
      places.push({ i, y, path })
    }
  let last = ''
  return (found: boolean, shuffle: number, decrypted: number, clear: boolean) => {
    const key = `${found}${shuffle}${decrypted}${clear}`
    if (key === last) return
    last = key
    for (const { i, y, path } of places) {
      const band = found
        ? (Array.from({ length: SLOTS }, (_, k) => k).find(
            (k) => y >= slotTop(k) - 4 && y < slotTop(k) + SLOT_HEIGHT + 14,
          ) ?? -1)
        : -1
      path.setAttribute('d', CIPHER[hash(i, shuffle ? shuffle + 2 : 1) % CIPHER.length]!)
      path.classList.toggle('off', clear || (band >= 0 && band < decrypted))
    }
  }
}

/** One generated line of the minuet on a paper, made once per slot and
 * updated from its LineFrame. */
function line(parent: Element, k: number) {
  const box = el('div', 'sys', parent)
  box.style.top = `${slotTop(k)}px`
  let index = -1
  let final = false
  let measures: SVGGElement[] = []
  let music = system([0, 1, 2, 3], SPACE, WIDTH)
  const bads: HTMLElement[] = []
  const ol = el('div', 'ol')
  const caret = el('i', 'caret')
  const badge = el('b', 'badge', ol)
  badge.innerHTML = '<svg viewBox="-9 -9 18 18" width="18" height="18"><path/></svg>'

  function build(i: number, last: boolean) {
    index = i
    final = last
    music = system(i % 2 ? [4, 5, 6, 7] : [0, 1, 2, 3], SPACE, WIDTH, last)
    const head = music.staff.map((r) => rect(r, 'staff')).join('') + rect(music.open)
    const prefix = music.prefix.map((h) => glyphPath(h.d, h.x, h.y, h.k)).join('')
    const all = music.measures
      .map((m) => m.heads.map((h) => glyphPath(h.d, h.x, h.y, h.k)).join('') + m.boxes.map((r) => rect(r)).join(''))
    box.innerHTML =
      `<svg width="${WIDTH}" height="${music.height}" class="printed">${head}${prefix}${all.join('')}</svg>` +
      `<svg width="${WIDTH}" height="${music.height}" class="written">${head}${prefix}${all
        .map((m) => `<g class="measure">${m}</g>`)
        .join('')}</svg>`
    measures = [...box.querySelectorAll<SVGGElement>('.measure')]
    box.style.height = `${music.height}px`
    ol.style.height = `${music.height + 12}px`
    bads.length = 0
    box.append(ol)
  }

  return (frame: LineFrame | undefined, writing: boolean) => {
    box.style.display = frame ? '' : 'none'
    if (!frame) return
    if (frame.index !== index || frame.final !== final) build(frame.index, frame.final)
    box.classList.toggle('hid', !frame.shown)
    box.classList.toggle('writing', writing)
    box.classList.toggle('wave', frame.wave)
    box.dataset.state = frame.check ?? (frame.done ? 'done' : frame.outline !== undefined ? 'found' : '')
    measures.forEach((m, j) => {
      m.classList.toggle('got', j < frame.written)
      m.classList.toggle('fresh', j === frame.fresh)
    })
    // the measures to look at, as ember bands
    while (bads.length > frame.marks.length) bads.pop()!.remove()
    frame.marks.forEach((j, n) => {
      const bad = (bads[n] ??= el('i', 'bad'))
      if (!bad.parentElement) box.insertBefore(bad, ol)
      Object.assign(bad.style, {
        left: `${music.start + j * music.measure}px`,
        width: `${music.measure}px`,
        top: `${1.8 * SPACE}px`,
        height: `${7.9 * SPACE}px`,
      })
    })
    ol.classList.toggle('on', frame.outline !== undefined)
    ol.classList.toggle('done', frame.done)
    ol.style.clipPath =
      frame.outline !== undefined && frame.outline < 1
        ? `inset(-4px ${((1 - draw(frame.outline)) * 100).toFixed(1)}% -4px -4px)`
        : ''
    if (frame.caret !== undefined && frame.caret < MEASURES) {
      if (!caret.parentElement) ol.prepend(caret)
      caret.style.left = `${10 + music.start + frame.caret * music.measure}px`
    } else caret.remove()
    badge.classList.toggle('on', !!frame.check)
    badge.classList.toggle('off', frame.check === 'off')
    badge.querySelector('path')!.setAttribute('d', frame.check === 'off' ? 'M0 -4.5V1M0 4.2v.1' : 'M-3.5 0.2l2.4 2.4 4.6-4.8')
  }
}

/** One paper of the pile. */
function paper(well: Element, p: number) {
  const sheet = el('div', 'paper sheet', well)
  const symbols = cipher(sheet)
  const corners = CORNERS.map((style) => {
    const corner = el('i', 'corner', sheet)
    corner.style.cssText = style
    return corner
  })
  const lines = Array.from({ length: SLOTS }, (_, k) => line(sheet, k))
  const stamp = el('b', 'stamp', sheet)
  stamp.innerHTML = '<svg viewBox="0 0 26 26" width="26" height="26"><path d="M6 13.5l4.5 4.5 9.5-10"/></svg>'
  return (frame: Frame['papers'][number]) => {
    const { x, lift, scale, level } = frame
    const k = 1 - level
    sheet.style.transform = [
      `translate(${x.toFixed(1)}px, ${(-10 * lift).toFixed(1)}px)`,
      `scale(${scale.toFixed(4)})`,
      `perspective(800px) rotateX(${(9 * k).toFixed(2)}deg) rotateY(${((p % 2 ? -7 : 7) * k).toFixed(2)}deg)`,
      `rotate(${(TILTS[p % TILTS.length]! * 1.6 * k).toFixed(2)}deg)`,
    ].join(' ')
    sheet.style.zIndex = String(frame.z)
    sheet.style.opacity = String(frame.opacity)
    symbols(frame.lines.length > 0, frame.shuffle, frame.decrypted, frame.clear)
    for (const c of corners) {
      c.classList.toggle('on', frame.corners !== 'off')
      c.classList.toggle('look', frame.corners === 'look')
    }
    lines.forEach((update, n) => update(frame.lines[n], frame.writing))
    stamp.style.opacity = frame.stamp.toFixed(3)
    stamp.style.transform = `scale(${(0.6 + 0.4 * Math.min(1, frame.stamp)).toFixed(3)})`
  }
}

let timeline: ReturnType<typeof stackTimeline> | undefined
let raf = 0

window.atWork = {
  start(photos, fresh, theme) {
    cancelAnimationFrame(raf)
    document.documentElement.dataset.theme = theme
    const view = document.getElementById('view')!
    view.innerHTML = ''
    const well = el('div', 'well', view)
    // the whole view scales down to the WebView's width
    const fit = () => (well.style.transform = `scale(${Math.min(1, innerWidth / 440)})`)
    fit()
    addEventListener('resize', fit)
    timeline = stackTimeline(photos, fresh)
    const papers = Array.from({ length: photos }, (_, p) => paper(well, p))
    const guides = el('div', 'guides', well)
    guides.innerHTML = '<i style="top: 33%"></i><i style="top: 66%"></i>'
    guides.style.transform = `translate(${topX(photos)}px, 0) scale(${PILE_SCALE})`
    const tick = () => {
      const now = timeline!.frame(performance.now())
      now.papers.forEach((frame, p) => papers[p]?.(frame))
      guides.classList.toggle('on', now.guides)
      raf = requestAnimationFrame(tick)
    }
    raf = requestAnimationFrame(tick)
  },
  report(progress) {
    timeline?.report(progress, performance.now())
  },
}
