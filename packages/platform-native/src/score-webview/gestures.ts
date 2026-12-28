// The learner's gestures on the practice sheet (DESIGN.md, Practice sheet
// gestures), on touch, as the web app's ScoreSheet has them: the playhead and
// the loop's two ends are handles, dragged to move them (the playhead
// snapping to notes, a loop end to measures); a double tap jumps to a
// measure's start, as one tap does while the app asks for a place; a long press on a measure catches it, and dragging on
// draws a loop over whole measures; any other drag scrolls. A loop dragged
// back into the measure it started in, or an end dragged past the other one,
// drops the loop. The app is told what was done and does it (SheetGesture).
import {
  loopBetween,
  resizeLoop,
  type LoadedScore,
  type LoopBars,
  type SheetGesture,
} from '@piano-staff/core'
import { barIndexAt, timeAt, type SheetGeometry } from '@piano-staff/engine'

const DRAG_PX = 8
const LONG_PRESS_MS = 400
const DOUBLE_TAP_MS = 350
const DOUBLE_TAP_PX = 32
// a drag this close to the screen's edge scrolls the music, faster nearer
// the edge
const EDGE_PX = 56
const EDGE_SPEED = 18

type Handle = 'playhead' | 'from' | 'to'

type Gesture =
  | { kind: 'playhead'; moved: boolean }
  | { kind: 'loop-end'; end: 'from' | 'to'; loop: LoopBars; crossed: boolean }
  | {
      kind: 'press'
      x: number
      y: number
      bar: number
      drawing: boolean
      /** the loop has reached past the bar it started in */
      left: boolean
    }

/** What a gesture shows while it goes on. */
export interface GestureView {
  /** the loop being drawn or resized, 'none' while it would drop the loop */
  draft?: LoopBars | 'none'
  /** the handle held */
  grabbed?: Handle
  /** where the dragged playhead is, and the finger of a long press, on the
   * sheet */
  dragX?: number
  /** the time the dragged playhead snaps to */
  timeMs?: number
  touch?: { x: number; y: number }
}

export function sheetGestures(
  sheet: HTMLElement,
  music: {
    geometry(): SheetGeometry | undefined
    score(): LoadedScore | undefined
    loop(): LoopBars | null
    positionMs(): number
    continuous(): boolean
    /** the next tap puts the playhead on its measure */
    placing(): boolean
    /** draws what the gesture shows */
    show(view: GestureView): void
    seek(timeMs: number): void
    /** the learner scrolled the music with a gesture */
    scrolled(): void
    tell(gesture: SheetGesture): void
  },
) {
  let gesture: Gesture | undefined
  let view: GestureView = {}
  let longPress: ReturnType<typeof setTimeout> | undefined
  let last: PointerEvent | undefined
  let edgeFrame = 0
  let lastTap: { at: number; x: number; y: number } | undefined
  // a drag ends in no click, but a long press may: the app must not take it
  // for a tap on the music
  let swallow = false

  const show = (next: GestureView) => {
    view = { ...view, ...next }
    music.show(view)
  }
  const measures = () => music.score()?.playback.measures ?? []
  const label = (index: number) => measures()[index - 1]?.label ?? ''
  function pointAt(e: PointerEvent) {
    const r = sheet.getBoundingClientRect()
    return { x: e.clientX - r.left, y: e.clientY - r.top }
  }
  function barUnder(e: PointerEvent, near: number) {
    const geometry = music.geometry()
    const { x, y } = pointAt(e)
    return geometry && barIndexAt(geometry, measures(), x, y, near)
  }
  const barNow = () =>
    measures().findLast((m) => m.startMs <= music.positionMs())?.index ?? 1

  function draw(bars: LoopBars | 'none') {
    show({ draft: bars })
    if (gesture?.kind !== 'press') return
    music.tell({
      kind: 'drawing',
      label:
        bars === 'none'
          ? 'No loop'
          : bars.from === bars.to
            ? `Loop measure ${label(bars.from)} · drag across measures to add more`
            : `Loop measures ${label(bars.from)}–${label(bars.to)}`,
    })
  }

  // while a loop is drawn the finger draws instead of scrolling
  const holdStill = (e: TouchEvent) => e.preventDefault()

  function press(e: PointerEvent) {
    if (gesture || !e.isPrimary || !music.geometry()) return
    swallow = false
    const handle = (e.target as Element).closest<HTMLElement>('[data-handle]')
      ?.dataset.handle as Handle | undefined
    const loop = music.loop()
    if (handle === 'playhead') {
      gesture = { kind: 'playhead', moved: false }
      sheet.setPointerCapture(e.pointerId)
      return show({ grabbed: handle })
    }
    if (handle && loop) {
      gesture = { kind: 'loop-end', end: handle, loop, crossed: false }
      sheet.setPointerCapture(e.pointerId)
      return show({ grabbed: handle })
    }
    const bar = barUnder(e, barNow())
    if (bar === undefined) return
    const { clientX: x, clientY: y } = e
    gesture = { kind: 'press', x, y, bar, drawing: false, left: false }
    if (music.placing()) return
    longPress = setTimeout(() => {
      if (gesture?.kind !== 'press') return
      gesture.drawing = true
      navigator.vibrate?.(10)
      addEventListener('touchmove', holdStill, { passive: false })
      show({ touch: pointAt(e) })
      draw(loopBetween(bar, bar))
    }, LONG_PRESS_MS)
  }

  function edgeScroll() {
    edgeFrame = 0
    const g = gesture
    if (!last || !g || (g.kind === 'press' && !g.drawing)) return
    const el = document.scrollingElement!
    const along = music.continuous()
    const [at, size] = along
      ? [last.clientX, innerWidth]
      : [last.clientY, innerHeight]
    const near = (edge: number) => Math.max(0, 1 - edge / EDGE_PX)
    const step = EDGE_SPEED * (near(size - at) - near(at))
    if (Math.abs(step) < 0.5) return
    if (along) el.scrollLeft += step
    else el.scrollTop += step
    // a loop being drawn or resized, not the playhead, stops the view
    // following playback
    if (g.kind !== 'playhead') music.scrolled()
    move(last)
    edgeFrame = requestAnimationFrame(edgeScroll)
  }

  function move(e: PointerEvent) {
    const g = gesture
    if (!g) return
    last = e
    edgeFrame ||= requestAnimationFrame(edgeScroll)
    if (g.kind === 'playhead') {
      const { x, y } = pointAt(e)
      if (!g.moved) music.tell({ kind: 'scrub-start' })
      g.moved = true
      const was = view.timeMs ?? music.positionMs()
      const timeMs = timeAt(music.geometry()!, x, y, was) ?? was
      if (timeMs !== view.timeMs) music.tell({ kind: 'scrub', timeMs })
      return show({ dragX: x, timeMs })
    }
    if (g.kind === 'loop-end') {
      const bar = barUnder(e, g.loop[g.end])
      if (bar === undefined) return
      g.crossed = g.end === 'from' ? bar > g.loop.to : bar < g.loop.from
      return draw(g.crossed ? 'none' : resizeLoop(g.loop, g.end, bar))
    }
    if (!g.drawing) {
      // a drag before the long press scrolls the music
      if (Math.hypot(e.clientX - g.x, e.clientY - g.y) > DRAG_PX) end()
      return
    }
    show({ touch: pointAt(e) })
    const bar = barUnder(e, g.bar)
    if (bar === undefined) return
    if (bar !== g.bar) g.left = true
    draw(bar === g.bar && g.left ? 'none' : loopBetween(g.bar, bar))
  }

  /** Ends the gesture: `commit` sets the loop it made; cancelled, a loop
   * being drawn or resized leaves the loop as it was. */
  function end(commit = false) {
    const g = gesture
    const { draft, timeMs } = view
    gesture = undefined
    last = undefined
    cancelAnimationFrame(edgeFrame)
    edgeFrame = 0
    clearTimeout(longPress)
    removeEventListener('touchmove', holdStill)
    if (!g) return
    // the playhead stays where it was let go until the app has moved it
    if (timeMs !== undefined) music.seek(timeMs)
    view = {}
    music.show(view)
    if (g.kind === 'playhead') {
      if (g.moved) music.tell({ kind: 'scrub-end' })
    } else if (commit && draft)
      music.tell({ kind: 'loop', loop: draft === 'none' ? null : draft })
    if (g.kind === 'press' && g.drawing)
      music.tell({ kind: 'drawing', label: null })
    swallow = g.kind === 'press' ? g.drawing : g.kind === 'loop-end' || g.moved
    return g
  }

  function release(e: PointerEvent) {
    const g = end(true)
    if (g?.kind !== 'press' || g.drawing) return
    if (
      music.placing() ||
      (lastTap &&
        e.timeStamp - lastTap.at < DOUBLE_TAP_MS &&
        Math.hypot(g.x - lastTap.x, g.y - lastTap.y) < DOUBLE_TAP_PX)
    ) {
      // it hides no controls
      if (music.placing()) swallow = true
      music.tell({ kind: 'seek-bar', bar: g.bar })
      lastTap = undefined
    } else lastTap = { at: e.timeStamp, x: g.x, y: g.y }
  }

  sheet.addEventListener('pointerdown', press)
  sheet.addEventListener('pointermove', move)
  sheet.addEventListener('pointerup', release)
  sheet.addEventListener('pointercancel', () => end())
  addEventListener('contextmenu', (e) => e.preventDefault())

  return {
    /** a gesture is moving something on the sheet: the page neither follows
     * the playhead nor takes the finger for a scroll */
    busy: () => !!gesture && (gesture.kind !== 'press' || gesture.drawing),
    /** whether the click that ends a touch is a tap on the music */
    tapped: () => !swallow,
  }
}
