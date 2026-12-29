// Practice inside the score WebView: the score's pages engraved into the
// page, the loop, the playhead and a muted hand drawn over them (as the web
// app's ScoreSheet does), and the piano playing here through smplr with the
// app's bundled samples. The hand that isn't the learner's to play fades, and
// in wait mode the notes playback waits for turn indigo. The app drives it through window.score.practice
// and window.score.player; taps on the music go back to the app as a
// "musicTap" event and gestures on it (gestures.ts) as "sheetGesture". Pages
// flow down the screen, run as one line, or show as they print, each on a
// sheet of paper with its number. Scrolled away from the playhead by hand, the page stops
// following it and tells the app where the playhead is ("followSide": up,
// down, left or right, "here" while it is in view, "following" once it
// follows again).
import {
  barAt,
  CHORD_MS,
  PAPER_VIEW,
  type LoadedScore,
  type LoopRange,
  type Metronome,
  type Part,
  type PlaybackScore,
  type SurfaceMarks,
  type SurfaceOptions,
} from '@piano-staff/core'
import {
  A4,
  besideLine,
  loopRows,
  measureSheet,
  PAGE_NUMBER_BOTTOM,
  pageLabel,
  pageScale,
  playheadAt,
  type Engraver,
  type SheetGeometry,
} from '@piano-staff/engine'
import { smplrPlayer } from '@piano-staff/engine/player'
import { sheetGestures, type GestureView } from './gestures'

declare global {
  interface Window {
    nsWebViewBridge?: { emit(name: string, data?: unknown): void }
  }
}

const WAIT_GAP_PX = 12
// the readout beside a dragged playhead, and the loop's label, start this far
// from their line
// narrower, the app shows its phone layout
const PHONE_WIDTH = 700
const HINT_GAP = 40
const LABEL_GAP = 20
// how much of the cross's touch area stands clear after the label
const CROSS = 24

export function practiceSheet(engrave: Promise<Engraver>) {
  const player = smplrPlayer('piano')
  const sheet = document.getElementById('score')!
  const overlay = document.createElement('div')
  overlay.className = 'marks'
  // the loop's ends and its cross, over the notes, where a finger can reach
  // them
  const handles = document.createElement('div')
  const playhead = div('playhead')
  playhead.dataset.handle = 'playhead'
  // the note a dragged playhead snaps to, and where that is
  const snap = div('snap')
  const readout = div('readout')
  const ring = div('touch-ring')
  let gesture: GestureView = {}
  let score: LoadedScore | undefined
  // the visit of Practice the score is open for
  let visit: number | undefined
  let options: SurfaceOptions | undefined
  let marks: SurfaceMarks = {
    loop: null,
    faded: { rh: false, lh: false },
    waitingMs: null,
  }
  let geometry: SheetGeometry | undefined
  let follow = true
  // the next tap puts the playhead on its measure
  let placing = false
  // what the app was last told about following
  let side = 'following'
  const tell = (next: string) => {
    if (next === side) return
    side = next
    window.nsWebViewBridge?.emit('followSide', next)
  }
  const startFollowing = () => {
    follow = true
    aim = undefined
    tell('following')
    schedule()
  }
  // after play, the first frame that moves the playhead tells the app (for
  // measuring the time from tapping play to the music moving)
  let waitingToMove: number | undefined

  function drawMarks() {
    if (!score) return
    const isFaded = (part?: Part) =>
      (part === 'rh' || part === 'lh') && marks.faded[part]
    score.parts.forEach((part: Part, i) => {
      const faded = isFaded(part)
      for (const staff of sheet.querySelectorAll<SVGGElement>(
        `g.staff[data-n="${i + 1}"]`,
      ))
        staff.style.opacity = faded ? '0.3' : ''
    })
    // the learner's notes of the stop playback waits at; those the app plays
    // at the same moment stay in page ink
    for (const note of sheet.querySelectorAll('.awaited'))
      note.classList.remove('awaited')
    const at = marks.waitingMs
    const noHands = score.parts.every((p) => p === 'other')
    for (const id of at === null
      ? []
      : score.onsets
          .filter((o) => Math.abs(o.timeMs - at) < CHORD_MS)
          .flatMap((o) => o.notes)) {
      const note = document.getElementById(id)
      const staff = note?.closest<SVGGElement>('g.staff')?.dataset.n
      const part = staff && score.parts[Number(staff) - 1]
      if (part && (noHands || (part !== 'other' && !isFaded(part))))
        note!.classList.add('awaited')
    }
    overlay.replaceChildren()
    handles.replaceChildren()
    const loop =
      gesture.draft === 'none' ? null : (gesture.draft ?? marks.loop)
    if (!loop) return
    if (!geometry) return
    const { rows, label: text } = loopRows(geometry, score, loop)
    rows.forEach((row, i) => {
      const place = (el: HTMLElement, top: number, height?: number) => {
        Object.assign(el.style, {
          left: `${row.x}px`,
          top: `${top}px`,
          width: `${row.w}px`,
          ...(height === undefined ? {} : { height: `${height}px` }),
        })
        overlay.append(el)
        return el
      }
      place(
        div(gesture.touch ? 'loop-band loop-drawing' : 'loop-band'),
        row.y,
        row.h,
      )
      const bracket = place(div('loop-bracket'), row.top - 14)
      const cap = (end: 'from' | 'to', x: number) => {
        const handle = div(
          gesture.grabbed === end ? 'loop-cap grabbed' : 'loop-cap',
        )
        handle.dataset.handle = end
        Object.assign(handle.style, {
          left: `${x}px`,
          top: `${row.top - 13}px`,
        })
        handles.append(handle)
      }
      if (i === 0) cap('from', row.x)
      if (i === rows.length - 1) cap('to', row.x + row.w)
      if (i === 0) {
        const label = div('loop-label')
        label.textContent = text
        bracket.append(label)
        const { left, right } = edges()
        // the cross follows the label, which leaves room for it at the edge
        const from = besideLine(
          row.x,
          label.offsetWidth + CROSS,
          LABEL_GAP,
          { left, right },
        )
        label.style.left = `${from - row.x}px`
        if (!gesture.draft) {
          const cross = document.createElement('button')
          cross.className = 'loop-cross'
          cross.ariaLabel = 'Remove the loop'
          cross.style.left = `${from + label.offsetWidth}px`
          cross.style.top = `${row.top - 13}px`
          // not a press on the music under it
          cross.addEventListener('pointerdown', (e) => e.stopPropagation())
          cross.addEventListener('click', (e) => {
            e.stopPropagation()
            window.nsWebViewBridge?.emit('sheetGesture', {
              kind: 'loop',
              loop: null,
            })
          })
          handles.append(cross)
        }
      }
    })
  }

  /** the visible sheet's left and right edges, in the sheet's coordinates */
  const edges = () => {
    const { left } = sheet.getBoundingClientRect()
    return { left: -left, right: innerWidth - left }
  }
  /** "Measure 16 · beat 3", for the dragged playhead's readout */
  function place(timeMs: number) {
    const { measures, beats } = score!.playback
    const bar = barAt(measures, timeMs)
    const beat = beats.filter(
      (b) => b.timeMs >= bar.startMs - 1 && b.timeMs <= timeMs + 1,
    ).length
    return `Measure ${bar.label}${beat ? ` · beat ${beat}` : ''}`
  }

  // The playhead follows the player's clock, and the scroll follows it:
  // every frame while the piano plays (or a play waits for the playhead to
  // move), otherwise once after something moved it or the page, so a paused
  // sheet asks for no frames. The app's hidden notation WebView asks for
  // every frame while the app holds it to (steadyFrames).
  let frame = 0
  let steady = false
  const schedule = () => {
    frame ||= requestAnimationFrame(tick)
  }
  function tick() {
    frame = 0
    draw()
    if (steady || player.playing() || waitingToMove !== undefined) schedule()
  }
  schedule()
  function draw() {
    if (!score) return
    const position = gesture.timeMs ?? player.position()
    if (waitingToMove !== undefined && position !== waitingToMove) {
      waitingToMove = undefined
      window.nsWebViewBridge?.emit('playheadMoved', Date.now())
    }
    const at = geometry && playheadAt(geometry, position)
    if (!at) return
    // waiting, the playhead stands just before the notes it waits for
    const x = at.x - (marks.waitingMs === null ? 0 : WAIT_GAP_PX)
    const { dragX } = gesture
    playhead.style.transform = `translate(${dragX ?? x}px, ${at.y}px)`
    playhead.style.height = `${at.h}px`
    snap.hidden = readout.hidden = dragX === undefined
    if (dragX !== undefined) {
      snap.style.transform = `translate(${x}px, ${at.y}px)`
      snap.style.height = `${at.h}px`
      readout.textContent = `${place(position)} · silent while moving`
      const from = besideLine(dragX, readout.offsetWidth, HINT_GAP, edges())
      readout.style.transform = `translate(${from}px, ${at.y + 20}px)`
    }
    if (!options || gestures.busy()) return
    const view = document.scrollingElement!
    const y = at.y + sheet.offsetTop
    const above = y < view.scrollTop + options.top
    const below = y + at.h > view.scrollTop + innerHeight - options.bottom
    const before = x < view.scrollLeft + 16
    const after = x > view.scrollLeft + innerWidth - 16
    if (!follow) {
      tell(
        above
          ? 'up'
          : below
            ? 'down'
            : before
              ? 'left'
              : after
                ? 'right'
                : 'here',
      )
      return
    }
    // the playhead stays centred until the music's start or end shows; on a
    // phone held upright its line rests a third down the music the controls
    // leave free, so the next line shows above them
    const free = innerHeight - options.top - options.bottom
    const rest =
      innerWidth < PHONE_WIDTH
        ? options.top + Math.max(at.h / 2, free / 3)
        : innerHeight / 2
    if (options.layout === 'continuous') {
      const left = Math.max(0, x - innerWidth / 2)
      if (player.playing()) view.scrollLeft = left
      else if (Math.abs(view.scrollLeft - left) > innerWidth / 3)
        view.scrollTo({ left, behavior: 'smooth' })
      return
    }
    // on pages wider than the view it steps ahead as the playhead nears the
    // edge
    const top = Math.min(
      view.scrollHeight - innerHeight,
      Math.max(0, at.y + at.h / 2 + sheet.offsetTop - rest),
    )
    const under =
      aim && Math.abs(view.scrollLeft - aim.left) > 1 ? aim.left : undefined
    const left =
      under ??
      (before || x > view.scrollLeft + innerWidth * 0.8
        ? Math.min(
            view.scrollWidth - innerWidth,
            Math.max(0, x - innerWidth / 5),
          )
        : view.scrollLeft)
    if (aim?.top === top && aim.left === left) return
    aim = undefined
    if (
      Math.abs(view.scrollTop - top) > 4 ||
      Math.abs(view.scrollLeft - left) > 1
    ) {
      // a smooth scroll already on its way there isn't started again
      aim = { top, left }
      view.scrollTo({ top, left, behavior: 'smooth' })
    }
  }
  let aim: { top: number; left: number } | undefined
  const byHand = () => {
    if (gestures.busy()) return
    follow = false
    aim = undefined
  }

  // scrolling by hand stops following; a tap (a click, which a scroll never
  // makes) shows or hides the app's controls
  addEventListener('touchmove', byHand, { passive: true })
  addEventListener('scroll', schedule, { passive: true })
  addEventListener('click', () => {
    if (gestures.tapped()) window.nsWebViewBridge?.emit('musicTap')
  })
  const gestures = sheetGestures(sheet, {
    geometry: () => geometry,
    score: () => score,
    loop: () => marks.loop,
    positionMs: () => player.position(),
    seek: (timeMs) => player.seek(timeMs),
    continuous: () => options?.layout === 'continuous',
    placing: () => placing,
    show(view) {
      const drawn = gesture
      gesture = view
      playhead.classList.toggle('grabbed', view.grabbed === 'playhead')
      ring.hidden = !view.touch
      if (view.touch)
        ring.style.transform = `translate(${view.touch.x}px, ${view.touch.y}px)`
      if (
        view.draft !== drawn.draft ||
        view.grabbed !== drawn.grabbed ||
        !view.touch !== !drawn.touch
      )
        drawMarks()
      schedule()
    },
    scrolled: () => (follow = false),
    tell: (done) => window.nsWebViewBridge?.emit('sheetGesture', done),
  })

  async function render() {
    if (!score || !options) return
    const e = await engrave
    document.body.style.paddingTop = `${options.top}px`
    document.body.style.paddingBottom = `${options.bottom}px`
    const { barNumbers } = options
    const paper = options.paper && options.layout === 'page'
    const pages = e.pages(
      options.layout,
      paper
        ? { ...PAPER_VIEW, barNumbers }
        : {
            width: innerWidth,
            height: innerHeight - options.top - options.bottom,
            zoom: options.zoom,
            barNumbers,
          },
    )
    document.documentElement.classList.toggle('printed', paper)
    sheet.className = options.layout
    const scale =
      pageScale({ width: innerWidth, height: innerHeight }, false) *
      (options.zoom / options.defaultZoom)
    const px = (length: number) => `${length * scale}px`
    sheet.replaceChildren(
      ...pages.map((svg, i) => {
        const page = div(paper ? 'page score-page' : 'page')
        page.innerHTML = svg
        if (!paper) return page
        Object.assign(page.style, {
          width: px(A4.width),
          height: px(A4.height),
          padding: px(A4.margin),
        })
        const number = div('page-number')
        number.textContent = pageLabel(i, pages.length)
        number.style.bottom = px(PAGE_NUMBER_BOTTOM)
        page.append(number)
        return page
      }),
      overlay,
      snap,
      playhead,
      handles,
      readout,
      ring,
    )
    snap.hidden = readout.hidden = ring.hidden = true
    aim = undefined
    geometry = measureSheet(sheet, score)
    drawMarks()
    schedule()
  }

  const api = {
    /** Loads and engraves a score (base64), at the top of the page. */
    async open(
      base64: string,
      sheetOptions: SurfaceOptions,
      forVisit?: number,
    ) {
      visit = forVisit
      const e = await engrave
      score = e.load(
        Uint8Array.from(atob(base64), (c) => c.charCodeAt(0)).buffer,
      )
      await api.options(sheetOptions)
      return score
    },
    /** Engraves the score again for new options (layout, zoom, colours). */
    async options(next: SurfaceOptions) {
      options = next
      document.documentElement.dataset.theme = next.dark ? 'dark' : 'light'
      document.body.classList.toggle('paper', next.whitePaper)
      await render()
    },
    marks(next: SurfaceMarks) {
      marks = next
      drawMarks()
      schedule()
    },
    /** Takes the score a visit opened away: a silent, blank page at its top
     * for the next one, unless that is open already. */
    close(forVisit: number) {
      if (visit !== forVisit) return
      playerApi.stop()
      score = undefined
      geometry = undefined
      marks = { loop: null, faded: { rh: false, lh: false }, waitingMs: null }
      gesture = {}
      aim = undefined
      follow = true
      placing = false
      side = 'following'
      sheet.replaceChildren()
      scrollTo(0, 0)
    },
    /** Follows the playhead again after the learner scrolled away. */
    follow: startFollowing,
    /** Whether the next tap puts the playhead on its measure. */
    placing: (on: boolean) => void (placing = on),
  }

  const playerApi = {
    load: (playback: PlaybackScore) => player.load(playback),
    play(fromMs?: number) {
      startFollowing()
      waitingToMove = fromMs ?? player.position()
      player.play(fromMs)
      schedule()
    },
    pause() {
      waitingToMove = undefined
      player.pause()
      schedule()
    },
    stop() {
      waitingToMove = undefined
      player.stop()
      schedule()
    },
    seek(timeMs: number) {
      player.seek(timeMs)
      startFollowing()
    },
    setTempo: (factor: number) => player.setTempo(factor),
    setLoop: (range: LoopRange | null) => player.setLoop(range),
    setMuted: (part: Part, muted: boolean) => player.setMuted(part, muted),
    setMetronome: (clicks: Metronome) => player.setMetronome(clicks),
    setAppSound: (on: boolean) => player.setAppSound(on),
    setSoundDelay: (ms: number) => player.setSoundDelay!(ms),
    countIn: (...count: Parameters<typeof player.countIn>) =>
      player.countIn(...count),
    /** Where the playhead is and whether it plays, for the app's clock. */
    state: () => ({ position: player.position(), playing: player.playing() }),
  }

  addEventListener('resize', () => void render())
  return {
    practice: api,
    player: playerApi,
    steadyFrames(on: boolean) {
      steady = on
      if (on) schedule()
    },
  }
}

function div(className: string) {
  const el = document.createElement('div')
  el.className = className
  return el
}
