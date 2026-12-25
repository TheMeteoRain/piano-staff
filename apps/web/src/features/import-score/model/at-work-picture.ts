// Draws Maestro at work on a canvas (FEATURES.md › Maestro at work): a pile
// of white pages whose scrambled symbols gather onto the staves and are
// turned into notes at the caret. What it shows is core's Picture.
import { CIPHER, SLOT_HEIGHT, SLOTS, slotTop, SPACE, system, type Box, type Glyph, type Picture } from '@piano-staff/core/at-work'

export const WIDTH = 440
export const HEIGHT = 370

const PAPER = { w: 212, h: 300 }
const LEFT = 14
const LINE = 184
/** the pile at 112%, fanned 18px apart, each page deeper 3.5% smaller; the
 * pages past the fourth hide behind the bottom one */
const SCALE = 1.12
const FAN = 18
const SHOWN = 4
/** the symbols waiting on a line */
const PER_LINE = 30

export type Colours = Record<'card' | 'ink-2' | 'accent' | 'on-accent' | 'page-ink' | 'page-line' | 'warn-mark', string>

const clamp = (v: number) => Math.min(1, Math.max(0, v))
const mix = (a: number, b: number, t: number) => a + (b - a) * t
const easeOut = (v: number) => 1 - (1 - clamp(v)) ** 3
const easeInOut = (v: number) => {
  const u = clamp(v)
  return u < 0.5 ? 4 * u ** 3 : 1 - (2 - 2 * u) ** 3 / 2
}
/** 0–1, the same on every visit */
const hash = (a: number, b: number) => {
  let x = (a * 374761393 + b * 668265263) | 0
  x = Math.imul(x ^ (x >>> 13), 1274126177)
  return ((x ^ (x >>> 16)) >>> 0) / 2 ** 32
}

function pathOf(glyphs: Glyph[], boxes: Box[]) {
  const path = new Path2D()
  for (const g of glyphs) path.addPath(new Path2D(g.d), new DOMMatrix([g.k, 0, 0, -g.k, g.x, g.y]))
  for (const b of boxes) path.rect(b.x, b.y, b.w, b.h)
  return path
}

/** The drawing on a 2D context whose unit is the view's pixel. */
export function atWorkPicture(ctx: CanvasRenderingContext2D) {
  const line = (index: number, final = false) => {
    const m = system(index % 2 ? [4, 5, 6, 7] : [0, 1, 2, 3], SPACE, LINE, final)
    return {
      staff: pathOf([], m.staff),
      signs: pathOf(m.prefix, [m.open]),
      notes: pathOf(m.measures.flatMap((x) => x.heads), m.measures.flatMap((x) => x.boxes)),
      start: m.start,
      measure: m.measure,
    }
  }
  const lines = [line(0), line(1)] as const
  const last = line(1, true)
  const { start, measure } = last
  const cipher = CIPHER.map((d) => new Path2D(d))
  // each symbol: its place scrambled over the page, and on a staff
  const count = PER_LINE * SLOTS
  const cells = Array.from({ length: count }, (_, i) => i).sort((a, b) => hash(a, 7) - hash(b, 7))
  const symbols = cells.map((cell, i) => {
    const slot = Math.floor(i / PER_LINE)
    return {
      i,
      slot,
      from: { x: 14 + (cell % 10) * 18.4 + hash(i, 1) * 11, y: 28 + Math.floor(cell / 10) * 21 + hash(i, 2) * 15 },
      to: {
        x: LEFT + start + 2 + ((i % PER_LINE) / PER_LINE) * (LINE - start - 4),
        y: slotTop(slot) + SPACE * (3.7 + Math.floor(hash(i, 3) * 8) / 2),
      },
      late: hash(i, 4),
      beat: hash(i, 5),
    }
  })
  /** where the caret is on a line written this far (0–1) */
  const caretAt = (written: number) => mix(start - 2, LINE, clamp(written))

  function page(p: Picture, now: number, c: Colours, index: number, written: number, top: boolean, hidden: boolean) {
    ctx.save()
    ctx.shadowColor = 'rgba(10, 16, 32, 0.24)'
    ctx.shadowBlur = 24 * devicePixelRatio
    ctx.shadowOffsetY = 9 * devicePixelRatio
    ctx.fillStyle = c.card
    ctx.beginPath()
    ctx.roundRect(0, 0, PAPER.w, PAPER.h, 2)
    ctx.fill()
    ctx.restore()
    if (hidden) return
    const level = easeInOut(p.gather)
    const done = written * SLOTS

    for (let k = 0; k < SLOTS; k++) {
      const music = index === p.pages - 1 && k === SLOTS - 1 ? last : lines[(k % 2) as 0 | 1]
      const x = caretAt(done - k)
      ctx.save()
      ctx.translate(LEFT, slotTop(k))
      ctx.globalAlpha = level
      ctx.fillStyle = c['page-line']
      ctx.fill(music.staff)
      ctx.fillStyle = c['page-ink']
      ctx.fill(music.signs)
      if (p.ready !== undefined && top) {
        ctx.globalAlpha = easeOut((now - p.ready) / 350)
        ctx.fillStyle = c['warn-mark']
        for (const m of p.marks[k] ?? []) {
          ctx.beginPath()
          ctx.roundRect(start + m * measure, 1.8 * SPACE, measure, 7.9 * SPACE, 3)
          ctx.fill()
        }
        ctx.globalAlpha = 1
      }
      if (done > k) {
        ctx.beginPath()
        ctx.rect(0, -8, x, SLOT_HEIGHT + 16)
        ctx.clip()
        // fresh ink: the accent at the caret, page ink 46px behind it
        const wet = ctx.createLinearGradient(x - 46, 0, x, 0)
        wet.addColorStop(0, c['page-ink'])
        wet.addColorStop(1, c.accent)
        ctx.fillStyle = done < k + 1 ? wet : c['page-ink']
        ctx.fill(music.notes)
      }
      ctx.restore()
    }

    for (const s of symbols) {
      const ahead = s.to.x - LEFT - caretAt(done - s.slot)
      if (done > s.slot && ahead < 2) continue
      const g = easeOut(level * 1.5 - s.late * 0.5)
      // the caret's next symbols lift, quicken and take its colour
      const near = top && p.gather === 1 && done >= s.slot && done < s.slot + 1 ? clamp(1 - ahead / 30) : 0
      const turn = top ? Math.floor(now / (near ? 90 : 520) + s.beat) : 0
      const size = (mix(16, 8.5, g) / 1000) * (1 + near * 0.25)
      ctx.save()
      ctx.globalAlpha = mix(0.62, 0.5, g) + near * 0.4
      ctx.fillStyle = near > 0.25 ? c.accent : c['ink-2']
      ctx.translate(mix(s.from.x, s.to.x, g), mix(s.from.y, s.to.y, g) - near * 3)
      ctx.scale(size, -size)
      ctx.fill(cipher[Math.floor(hash(s.i, 11 + turn) * cipher.length)]!)
      ctx.restore()
    }

    if (top && p.gather === 1 && p.ready === undefined) {
      const k = Math.min(SLOTS - 1, Math.floor(done))
      const x = LEFT + caretAt(done - k)
      const y = slotTop(k)
      const from = Math.max(LEFT, x - 56)
      const wash = ctx.createLinearGradient(x - 56, 0, x, 0)
      wash.addColorStop(0, `color-mix(in srgb, ${c.accent} 0%, transparent)`)
      wash.addColorStop(1, `color-mix(in srgb, ${c.accent} 16%, transparent)`)
      ctx.fillStyle = wash
      ctx.fillRect(from, y + 2, x - from, SLOT_HEIGHT - 2)
      ctx.globalAlpha = p.still === undefined ? 1 : 0.65 + 0.35 * Math.cos((now - p.still) / 190)
      ctx.fillStyle = c.accent
      ctx.beginPath()
      ctx.roundRect(x - 1, y, 2.25, SLOT_HEIGHT + 2, 1)
      ctx.fill()
      ctx.globalAlpha = 1
    }
  }

  return function draw(p: Picture, now: number, c: Colours) {
    ctx.clearRect(0, 0, WIDTH, HEIGHT)
    const shown = Math.min(p.pages, SHOWN)
    const deep = (d: number) => Math.min(d, shown - 1)
    const placeX = (d: number) => WIDTH / 2 + ((shown - 1) / 2 - deep(d)) * FAN
    const papers = Array.from({ length: p.pages }, (_, i) => {
      const written = i < p.page ? 1 : i === p.page ? p.written : 0
      if (i === p.page && p.slide) {
        // out to the left over the pile, then in at the bottom
        const out = placeX(0) - 205 * easeInOut(p.slide * 2)
        const over = p.slide < 0.5
        return {
          i,
          written,
          depth: over ? 0 : p.pages - 1,
          x: over ? out : mix(out, placeX(p.pages - 1), easeInOut(p.slide * 2 - 1)),
          lift: 10 * Math.sin(Math.PI * p.slide),
          z: over ? -1 : p.pages,
        }
      }
      const depth = Math.max(0, (i - p.page + p.pages) % p.pages - easeInOut(p.slide))
      return { i, written, depth, x: placeX(depth), lift: 0, z: depth }
    }).sort((a, b) => b.z - a.z)

    for (const { i, written, depth, x, lift } of papers) {
      ctx.save()
      ctx.translate(x, HEIGHT / 2 - lift)
      // a photo lies a little askew until its symbols are on their staves
      ctx.rotate((((i % 2 ? 1 : -1) * 1.7 * Math.PI) / 180) * (1 - easeInOut(p.gather)))
      const size = SCALE * 0.965 ** deep(depth)
      ctx.scale(size, size)
      ctx.translate(-PAPER.w / 2, -PAPER.h / 2)
      page(p, now, c, i, written, i === p.page && !p.slide, depth > SHOWN - 1)
      ctx.restore()
    }

    if (p.ready === undefined) return
    // the one stamp, on the last page's corner
    const u = clamp((now - p.ready - 120) / 380)
    ctx.save()
    ctx.translate(placeX(0) + (PAPER.w / 2) * SCALE - 14, HEIGHT / 2 + (PAPER.h / 2) * SCALE - 20)
    const pop = 1 + 2.7 * (u - 1) ** 3 + 1.7 * (u - 1) ** 2
    ctx.scale(pop, pop)
    ctx.globalAlpha = clamp(u * 3)
    for (const [colour, radius] of [[c.card, 28], [c.accent, 24]] as const) {
      ctx.fillStyle = colour
      ctx.beginPath()
      ctx.arc(0, 0, radius, 0, 2 * Math.PI)
      ctx.fill()
    }
    ctx.strokeStyle = c['on-accent']
    ctx.lineWidth = 3.2
    ctx.lineCap = ctx.lineJoin = 'round'
    ctx.stroke(new Path2D('M-9 0.5L-3 6.5L9 -6.5'))
    ctx.restore()
  }
}
