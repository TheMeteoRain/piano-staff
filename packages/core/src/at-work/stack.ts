// Maestro at work's stack (FEATURES.md › Maestro at work): what the view
// draws, as a timeline built from what the real reading reports. One paper
// per photo lies in one pile; each step works on the top paper, and when it
// is done with it the paper slides to the back. A paper's turn starts once
// the turn before has ended and the real reading has reached that photo,
// lasts at least about a second, and ends no sooner than the real work on
// it, so the view never rushes and never runs ahead of the reading. Every
// paper shows 4 lines, its slots: while transcribing, the photo's real lines
// go into them in rounds (1–4, then 1–4 again), each new round cleared by a
// reset wave, and slots the last round doesn't use write themselves in a
// closing flourish. Verifying is one pass over the top page. The texts
// follow the real reading on their own. A view opened as the reading
// starts (`fresh`) plays everything the reading reports; one opened
// mid-reading draws what came before as it stands, without playing it
// again. `frame(t)` is the view at time t (ms, the clock `report` was given).
import type { ReadingProgress } from '../ports/photo-reader'

const STEPS: ReadingProgress['step'][] = ['photos', 'lines', 'straighten', 'notes', 'checking', 'ready']

/** a photo landing on the pile while preparing, and the time each takes */
const LAND = 450
const PREP = 1100
/** sliding to the back: out to the left over the pile, then in at the bottom */
export const SLIDE = 800
/** the stamp pops in this long before a turn ends */
const STAMP = 350
/** detecting: the corner marks breathe at least this long; then the lines'
 * outlines start one after another within LAY, each drawing in DRAW */
const SEARCH = 1000
const LAY = 300
const DRAW = 350
/** straightening: the frame and corners, the turn into the frame, the stamp */
const STRAIGHTEN = 1600
const FRAME = 1450
/** the least a paper's turn lasts in a step */
const TURN = 1000
/** verifying, on the top page only: its first badge this long after the
 * step starts (once the last page has slid to the back), then a line every
 * VER_LINE; Ready follows VER_END after the last */
const VER_LEAD = 600
const VER_LINE = 200
const VER_END = 250
/** an illustrated line: four measures of the minuet */
export const MEASURES = 4
/** every paper shows 4 lines, its slots, whatever its photo holds: 63px
 * apart from 30px down, at staff space 2.8 */
export const SLOTS = 4
export const SPACE = 2.8
export const slotTop = (k: number) => 30 + k * 63
export const SLOT_HEIGHT = 10.6 * SPACE
/** a new round's reset wave: each slot clears in WAVE, WAVE_GAP after the one above */
export const WAVE = 300
const WAVE_GAP = 90
/** the closing flourish: slots the last round doesn't use write a measure
 * every FLOURISH, from FLOURISH_LEAD before the page's transcribing ends */
const FLOURISH = 30
const FLOURISH_LEAD = 500

/** the pile at 112%, fanned 18px apart, each paper deeper 3.5% smaller;
 * papers past the fourth hide behind the bottom one */
const SCALE = 1.12
const FAN = 18
const SHOWN = 4
const PAPER_W = 212

/** When the real reading reported each thing, by photo and by line (ms;
 * -Infinity: before the view opened). */
interface Facts {
  /** the k-th photo ready */
  prepared: number[]
  looking: number[]
  /** each photo's lines known, and how many */
  found: number[]
  lines: number[]
  straightening: number[]
  straightened: number[]
  /** the reading reached the photo's lines */
  transcribing: number[]
  /** per line, when each illustrated measure was written */
  measures: number[][]
  written: number[]
  /** the real check is done, and the score's share of measures that don't add up */
  verified?: number
  share: number
}

const ease = (u: number) => (u < 0.5 ? 2 * u * u : 1 - (2 - 2 * u) ** 2 / 2)
const clamp = (v: number) => Math.min(1, Math.max(0, v))
const when = (v: number | undefined) => v ?? Infinity

/** The 16 measures an illustrated page shows that get an ember mark, slot
 * by slot: the score's share of measures that don't add up, at least one
 * when there are any, spread evenly. */
export function marksFor(share: number) {
  const n = share > 0 ? Math.max(1, Math.round(SLOTS * MEASURES * Math.min(1, share))) : 0
  const spread = (i: number) => (i * 7 + 5) % 16
  const order = Array.from({ length: SLOTS * MEASURES }, (_, i) => i).sort((a, b) => spread(a) - spread(b))
  const marks: number[][] = Array.from({ length: SLOTS }, () => [])
  for (const i of order.slice(0, n)) marks[Math.floor(i / MEASURES)]!.push(i % MEASURES)
  return marks.map((m) => m.sort((a, b) => a - b))
}

/** One slot of a paper at time t: the real line it shows in the page's
 * current round, or, in a slot the last round doesn't use, the flourish. */
export interface LineFrame {
  /** where its music comes from: odd lines draw the minuet's second half */
  index: number
  /** it shows the piece's last line */
  final: boolean
  /** the round it shows (0 the first), and the line it shows on its page
   * (undefined: a slot the last round doesn't use) */
  round: number
  line?: number
  /** the reset wave is clearing what the round before left */
  wave: boolean
  /** its music shows (it is decrypted) */
  shown: boolean
  /** its outline: undefined before it is found, then how far it has drawn (0–1) */
  outline?: number
  /** the measures written so far (0–4) */
  written: number
  /** the measure written last, while it is still in the accent */
  fresh?: number
  /** every measure written */
  done: boolean
  /** verified (the top page only): all adds up, or measures to look at */
  check?: 'ok' | 'off'
  /** its measures (0–3) with an ember mark, once verified */
  marks: number[]
  /** the caret, after this many measures */
  caret?: number
}

export interface PaperFrame {
  /** from the pile's place: x and the lift (px) */
  x: number
  lift: number
  scale: number
  z: number
  opacity: number
  /** 0 a tilted, keystoned photo; 1 level */
  level: number
  /** the stamp: 0 gone, 1 shown */
  stamp: number
  corners: 'off' | 'on' | 'look'
  /** its lines are being written: the transcribed layer shows */
  writing: boolean
  /** which shuffle the scrambled symbols show */
  shuffle: number
  /** the symbols in the bands of the lines found so far are gone; `clear`:
   * all of them */
  decrypted: number
  clear: boolean
  /** its 4 slots, once its photo is detected */
  lines: LineFrame[]
}

export interface Frame {
  /** the step the view is on: 0 preparing … 4 verifying, 5 settled */
  step: number
  papers: PaperFrame[]
  /** the straightening frame shows */
  guides: boolean
}

/** The view's timeline for a reading of `papers` photos; `fresh`: the view
 * opened as the reading started. */
export function stackTimeline(papers: number, fresh = false) {
  const N = Math.max(1, papers)
  const f: Facts = {
    prepared: [],
    looking: [],
    found: [],
    lines: [],
    straightening: [],
    straightened: [],
    transcribing: [],
    measures: [],
    written: [],
    share: 0,
  }
  let opened = fresh
  /** a fresh view's first report: the press, when the photos start landing */
  let start: number | undefined
  let checking: number | undefined

  /** Notes what the reading reports now that it hadn't before. */
  function report(progress: ReadingProgress, now: number) {
    const at = opened ? now : -Infinity
    opened = true
    if (fresh) start ??= now
    const set = (list: number[], i: number, yes: boolean) => {
      if (yes && list[i] === undefined) list[i] = at
    }
    const step = Math.max(0, STEPS.indexOf(progress.step))
    const photo = progress.photo ?? 0
    const seen = progress.seen ?? []
    const ready = Math.min(N, step ? N : Math.max(0, photo - 1))
    for (let k = 0; k < ready; k++) set(f.prepared, k, true)
    const all = seen.flatMap((p, i) => p.lines.map((line) => ({ line, photo: i })))
    const reading = progress.line ? all[progress.line - 1]?.photo : undefined
    for (let p = 0; p < N; p++) {
      set(f.looking, p, (step === 1 && photo >= p + 1) || step > 1)
      if (seen[p] && f.found[p] === undefined) {
        f.found[p] = at
        f.lines[p] = seen[p]!.lines.length
      }
      set(f.straightening, p, (step === 2 && photo >= p + 1) || step > 2)
      set(f.straightened, p, (step === 2 && photo > p + 1) || step > 2)
      set(f.transcribing, p, (step === 3 && reading !== undefined && reading >= p) || step > 3)
    }
    if (step >= 4) checking ??= at
    all.forEach(({ line }, g) => {
      const done = !!line.done || step > 3
      // a line moves a measure at a time; its last illustrated measure waits for its end
      const written = done ? MEASURES : Math.min(MEASURES - 1, line.measures)
      const times = (f.measures[g] ??= [])
      for (let m = 0; m < written; m++) times[m] ??= at
      set(f.written, g, done)
    })
    const checked = all.every(({ line }) => line.off !== undefined || line.repeated)
    if (f.verified === undefined && step >= 4 && (step === 5 || checked)) {
      f.verified = at
      const kept = all.map(({ line }) => line).filter((line) => !line.repeated)
      const measures = kept.reduce((sum, line) => sum + line.measures, 0)
      f.share = measures ? kept.reduce((sum, line) => sum + (line.off?.length ?? 0), 0) / measures : 0
    }
  }

  /** The turns, from the facts so far: when each starts and ends. */
  function plan() {
    const count = (p: number) => f.lines[p] ?? 0
    const firstLine = (p: number) => Array.from({ length: p }, (_, q) => count(q)).reduce((a, b) => a + b, 0)
    // preparing: the photos land last to first, so photo 1 is on top when it's done. A fresh
    // view lands them from the press, as the photos are already chosen; each stamp waits
    // for its photo to be prepared. A view opened mid-reading lands each as it is prepared.
    const land: number[] = []
    for (let k = 0; k < N; k++)
      land.push(Math.max(when(fresh ? start : f.prepared[k]), k ? land[k - 1]! + PREP : -Infinity))
    const landE = land.map((t0, k) => Math.max(t0 + LAND, when(f.prepared[k])) + STAMP)
    let free = Math.max(land[N - 1]! + PREP, ...landE)
    const det = { S: [] as number[], L: [] as number[], E: [] as number[] }
    for (let p = 0; p < N; p++) {
      const S = Math.max(free, when(f.looking[p]))
      const L = Math.max(S + SEARCH, when(f.found[p]))
      det.S.push(S)
      det.L.push(L)
      det.E.push((free = L + LAY + DRAW + STAMP))
    }
    const str = { S: [] as number[], E: [] as number[] }
    for (let p = 0; p < N; p++) {
      const S = Math.max(free, when(f.straightening[p]))
      str.S.push(S)
      str.E.push((free = Math.max(S + STRAIGHTEN, when(f.straightened[p]) + STAMP)))
    }
    const notes = { S: [] as number[], E: [] as number[] }
    for (let p = 0; p < N; p++) {
      const S = Math.max(free, when(f.transcribing[p]))
      const lines = Array.from({ length: count(p) }, (_, k) => when(f.written[firstLine(p) + k]))
      notes.S.push(S)
      notes.E.push((free = Math.max(S + TURN, Math.max(when(f.transcribing[p]), ...lines) + STAMP)))
    }
    // verifying: one pass over the top page once the real check is done; no slide and no stamp
    const verS = Math.max(free, when(checking))
    const badge = Math.max(verS + (N > 1 ? VER_LEAD : 0), when(f.verified))
    const turns = [det, str, notes]
    // every later step's turn ends with the paper sliding to the back, unless it is alone
    const ops = [
      ...land.map((t0, k) => ({ kind: 'land' as const, p: N - 1 - k, t0, dur: LAND })),
      ...(N > 1 ? turns.flatMap((s) => s.E.map((t0, p) => ({ kind: 'back' as const, p, t0, dur: SLIDE }))) : []),
    ]
      .filter((o) => o.t0 < Infinity)
      .sort((a, b) => a.t0 - b.t0)
    const settled = badge + SLOTS * VER_LINE + VER_END
    return { land, landE, det, str, notes, verS, badge, turns, ops, settled, firstLine, count }
  }

  const apply = (order: number[], op: { kind: 'land' | 'back'; p: number }) =>
    op.kind === 'land' ? [op.p, ...order] : [...order.filter((q) => q !== op.p), op.p]
  const fanX = (d: number) => ((Math.min(N, SHOWN) - 1) * FAN) / 2 - Math.min(d, SHOWN - 1) * FAN
  const away = { x: fanX(0) + 260, d: 0, z: 0, lift: 0, o: 0 }

  /** each paper's place in the pile at time t */
  function pile(ops: ReturnType<typeof plan>['ops'], t: number) {
    let order: number[] = []
    for (const op of ops) {
      if (t >= op.t0 + op.dur) {
        order = apply(order, op)
        continue
      }
      if (t < op.t0) break
      // under way: the moving paper has its own path, the others move between their places
      const after = apply(order, op)
      const u = (t - op.t0) / op.dur
      const k = ease(u)
      const at: Record<number, typeof away> = {}
      for (const q of after)
        if (q !== op.p) {
          const d0 = order.indexOf(q)
          const d1 = after.indexOf(q)
          at[q] = { x: fanX(d0 + (d1 - d0) * k), d: d0 + (d1 - d0) * k, z: N - d1, lift: 0, o: 1 }
        }
      if (op.kind === 'land')
        at[op.p] = { x: fanX(0) - (1 - k) * 260, d: 0, z: N + 1, lift: Math.sin(u * Math.PI) * 0.6, o: Math.min(1, u * 2.5) }
      else {
        // out to the left over the pile, then in at the back
        const out = fanX(0) - PAPER_W * SCALE * 1.05
        const lift = Math.sin(u * Math.PI)
        const back = after.length - 1
        at[op.p] =
          u < 0.5
            ? { x: fanX(0) + (out - fanX(0)) * ease(u * 2), d: 0, z: N + 1, lift, o: 1 }
            : { x: out + (fanX(back) - out) * ease(u * 2 - 1), d: back, z: 0, lift, o: 1 }
      }
      return Array.from({ length: N }, (_, q) => at[q] ?? away)
    }
    return Array.from({ length: N }, (_, q) => {
      const d = order.indexOf(q)
      return d < 0 ? away : { x: fanX(d), d, z: N - d, lift: 0, o: 1 }
    })
  }

  /** The view at time t. */
  function frame(t: number): Frame {
    const pl = plan()
    const { land, landE, det, str, notes, turns, ops, firstLine, count } = pl
    const starts = [det.S[0]!, str.S[0]!, notes.S[0]!, pl.verS, pl.settled]
    const step = starts.filter((s) => t >= s).length
    const places = pile(ops, t)
    const strOn = str.S.findIndex((S, p) => t >= S && t < str.E[p]!)
    const total = Array.from({ length: N }, (_, p) => count(p)).reduce((a, b) => a + b, 0)
    const allFound = Array.from({ length: N }, (_, p) => f.found[p] !== undefined).every(Boolean)
    const marks = marksFor(f.share)

    const stampOf = (p: number) => {
      // each turn of this paper: when it ends, when the paper is covered, when the step after starts
      const k = N - 1 - p
      const nextStart = [det.S[p]!, str.S[p]!, notes.S[p]!, pl.verS]
      const own = [
        { E: landE[k]!, cover: k + 1 < N ? land[k + 1]! + LAND : Infinity },
        ...turns.map((s) => ({ E: s.E[p]!, cover: N > 1 ? s.E[p]! + SLIDE : Infinity })),
      ].map((o) => ({ ...o, next: nextStart.find((s) => s > o.E - 0.001) ?? Infinity }))
      const x = own.filter((o) => t >= o.E - STAMP).pop()
      // a stamp shows only at the end of a turn the view plays, never one before it opened
      if (!x || x.E === -Infinity) return 0
      const shown = clamp((t - x.E + STAMP) / 200)
      // covered (tucked in, or another photo landing on top): gone out of sight
      if (x.cover <= x.next) return t < x.cover ? shown : 0
      // still uncovered when the next step starts: it fades then
      return t < x.next ? shown : clamp(1 - (t - x.next) / 250)
    }

    const papers = places.map(({ x, d, z, lift, o }, p): PaperFrame => {
      const strS = str.S[p]!
      const level = t < strS ? 0 : ease(clamp((t - strS - 150) / 700))
      const lookFrom = det.S[p]!
      const L = det.L[p]!
      const n = count(p)
      const g0 = firstLine(p)
      const S = notes.S[p]!
      const E = notes.E[p]!
      const foundAt = (k: number) => L + (LAY * k) / SLOTS
      const cleared = L + LAY + DRAW
      const looking = t >= lookFrom && t < L + 200
      const framing = t >= strS && t < strS + FRAME && t < str.E[p]!
      const shuffling = t >= lookFrom && t < cleared
      // when each real line on the page is written in the view, and when each round starts
      const lineEnd = (i: number) => Math.max(when(f.written[g0 + i]), S)
      const roundAt = (r: number) => (r ? lineEnd(r * SLOTS - 1) : -Infinity)
      const last = Math.max(0, Math.floor((n - 1) / SLOTS))
      const working = t >= S && t < E ? Array.from({ length: n }, (_, i) => i).find((i) => t < lineEnd(i)) : undefined
      const lines =
        f.lines[p] === undefined
          ? []
          : Array.from({ length: SLOTS }, (_, k): LineFrame => {
              // the reset wave reaches this slot WAVE_GAP after the one above
              let round = 0
              while (round < last && t >= roundAt(round + 1) + WAVE_GAP * k) round++
              const wave = round > 0 && t < roundAt(round) + WAVE_GAP * k + WAVE
              const i = round * SLOTS + k
              const g = g0 + i
              const real = i < n
              const appear = real
                ? (f.measures[g] ?? []).map((m) => Math.max(m, S))
                : Array.from({ length: MEASURES }, (_, j) => E - FLOURISH_LEAD + (k * MEASURES + j) * FLOURISH)
              const written = appear.filter((a) => a <= t).length
              // measures come in order, so the one written last is the freshest
              const fresh = real && written && t - appear[written - 1]! < 500 ? written - 1 : -1
              const checked = p === 0 && t >= pl.badge + VER_LINE * k
              const marked = checked ? marks[k]! : []
              return {
                index: g0 + k,
                final: real && allFound && g === total - 1,
                round,
                ...(real ? { line: i } : {}),
                wave,
                shown: t >= foundAt(k) + DRAW * 0.6,
                outline: t >= foundAt(k) ? clamp((t - foundAt(k)) / DRAW) : undefined,
                written,
                ...(fresh >= 0 ? { fresh } : {}),
                done: real ? t >= lineEnd(i) : written === MEASURES,
                ...(checked ? { check: marked.length ? ('off' as const) : ('ok' as const) } : {}),
                marks: marked,
                ...(working === i ? { caret: written } : {}),
              }
            })
      return {
        x,
        lift,
        scale: SCALE * (1 - 0.035 * Math.min(d, SHOWN - 1)),
        z,
        opacity: o,
        level,
        stamp: stampOf(p),
        corners: looking ? 'look' : framing ? 'on' : 'off',
        writing: t >= notes.S[0]!,
        // five times a second while Maestro looks; then the last shuffle stays as it fades
        shuffle: shuffling ? Math.floor(t / 200) : t >= cleared && cleared > -Infinity ? Math.floor(cleared / 200) : 0,
        decrypted: Array.from({ length: SLOTS }, (_, k) => k).filter((k) => t >= foundAt(k)).length,
        clear: t >= cleared,
        lines,
      }
    })
    return { step, papers, guides: strOn >= 0 && t < str.S[strOn]! + FRAME }
  }

  return { report, frame }
}

/** Every line found so far, in reading order. */

/** The top paper's offset in the pile (for the frame of straightening). */
export const topX = (papers: number) => ((Math.min(Math.max(1, papers), SHOWN) - 1) * FAN) / 2
export const PILE_SCALE = SCALE
