<script setup lang="ts">
// The engraved score, one sheet with two modes: `view` (Practice) with the
// practice marks drawn over it, and `edit` (the score editor) with the
// caret. Both modes share the pages, page cards and breaks, zoom, the
// hovered measure, hit-testing and keeping the measure in view where it was
// when the pages change.
//
// Edit mode (DESIGN.md, Score editor): the caret as a 2px accent line before
// the slot the next note fills, the slot washed in the accent, the
// measure's fill ("2 of 3 beats") above its end, and the notes selected in
// the accent. The pointer over a staff says where it is (`aim`: the staff,
// its height there and the notes around it) for the note it would add,
// drawn by the page in the `ghost` slot. A click says where it fell
// (`pick`), Shift and right-click with it; a drag across measures selects
// them (`select`), on its staff or with Ctrl on every staff. Only noteheads
// are hit: a rest takes the note the click adds. The selected range takes
// the accent wash, and the `range` slot gets where its first line is drawn
// (the selection bar floats above it). Measures that don't add up (`off`)
// take the needs-work ember band, and the `line` slot gets where the line
// of the measure `line` is drawn (the printed original floats above it,
// and the caret's line is kept `room` below the top of the view). On touch a drag scrolls and a tap
// is a pick; a long press (500ms, a light buzz) selects its measure, and
// with `handles` the range shows a handle at each end, dragged to extend it
// by measures (onto the other staff: both staves). A pen works as the
// mouse. While Play it in records, the notes played (`draft`) are drawn in
// the accent at 55% and a line like the practice playhead runs through the
// music (`recording`), kept in view; Listen has the same line, on each note
// as it sounds (`heard`).
//
// Edit mode starts in select mode (DESIGN.md, Score editor › Select by
// default): a click says where it fell and the mark under it, never what
// to add; the note or mark under the mouse takes the accent at 60%. A drag
// that starts on a mark (on touch: on the selected mark) moves it, snapping
// to the notes and rests of its staff (`markMove`), lifted in the accent
// with a copy at 25% where it was, a dashed line to where it would go and
// `markCard` beside the pointer; Esc (`cancel`) puts it back. The selected
// line's ends are handles, dragged onto a note to lengthen it. With
// `writing` on (note input) the measure under the mouse takes its wash, and
// on touch a finger on a staff aims the note the page shows, lifting adds
// it, and two fingers scroll.
//
// View mode (DESIGN.md, Staff Thumbnail and Notation): the loop as an indigo wash with a bracket
// and a labelled pill, the playhead as a 2px indigo line with a dot, the
// staves of the hand that isn't the learner's to play faded, and in wait
// mode the notes playback waits for in indigo. Pages stack in a vertical scroll (Page) or the
// score runs as one line in a horizontal scroll (Continuous); while
// `follow` is on the scroll keeps the playhead in sight. Printed pages
// (`paper`) are A4 sheets on the ground, numbered "Page 2 of 5": down the
// screen, or one spread of two at a time, turned with a short slide and a
// crossfade; the wheel and a swipe ask for a turn once a zoomed-in spread
// has scrolled to its end. Where bars and notes sit is read from the
// engraving once it is on the page (engine, sheet.ts).
//
// On the music: the playhead and the loop's two ends are handles, dragged
// to move them (the playhead silently, snapping to notes; a loop end
// snapping to bars) or nudged a bar with the arrow keys. Pressing elsewhere
// and dragging across bars draws a loop over whole bars; Esc cancels it.
// With a mouse or pen the drag starts once the pointer has moved 8px, and a
// click jumps to the bar's start, so the bar under the mouse takes a neutral
// wash and its number. On touch a drag scrolls the music, a tap
// shows the controls (the page handles it) and a double-tap jumps to the
// bar's start (the sheet never zooms on it: pan and pinch only), so a loop
// starts with a long-press on a bar (the bar takes the loop's wash and the
// phone gives a short buzz), then a drag; let go without moving, it loops
// that bar.
import {
  computed,
  nextTick,
  onBeforeUnmount,
  onMounted,
  ref,
  shallowRef,
  useTemplateRef,
  watch,
  watchPostEffect,
} from 'vue'
import {
  CHORD_MS,
  handsFaded,
  learnerPlays,
  loopBetween,
  resizeLoop,
  type Layout,
  type LoadedScore,
  type LoopBars,
  type Practice,
  type PracticeState,
  initialPracticeState,
} from '@piano-staff/core'
import {
  A4,
  barIndexAt,
  besideLine,
  eventBoxes,
  loopRows,
  measureSheet,
  PAGE_NUMBER_BOTTOM,
  pageLabel,
  playheadAt,
  staffLinesAt,
  timeAt,
  type EventBox,
  type SheetGeometry,
} from '@piano-staff/engine'
import type {
  SheetAim,
  SheetCaret,
  SheetDrag,
  SheetMark,
  SheetMarkBox,
  SheetMarkMove,
  SheetPick,
  SheetRange,
  SheetLineBox,
  SheetRangeBox,
} from '../model/caret'
import { Icon } from '@/shared/ui/icon'
import { boxIn, lineEnds, liftMark, markAt } from './sheet-marks'

// a press becomes a drag past this distance
const DRAG_PX = 8
// a touch held this long (and still) starts a loop; in edit mode it
// selects the measure
const LONG_PRESS_MS = 400
const EDIT_LONG_PRESS_MS = 500
// a drag this close to the sheet's edge scrolls the music, faster nearer
// the edge, so it can reach a line that is off screen
const EDGE_PX = 56
const EDGE_SPEED = 18
// the playhead's hint starts this far from its line, the loop's label this
// far from the loop's start
const HINT_GAP = 40
const LABEL_GAP = 16
const LABEL_GAP_PHONE = 20
// the hovered bar's number sits this far above the wash, where printed
// numbers sit
const NUMBER_GAP = 4
// two taps this close in time and place are a double-tap
const DOUBLE_TAP_MS = 350
const DOUBLE_TAP_PX = 32

const props = defineProps<{
  pages: string[]
  /** the phone's loop label: a card plate cutting the bracket line */
  phone?: boolean
  /** the next tap puts the playhead on its bar */
  placing?: boolean
  /** the width the pages are engraved for; narrower than the sheet, they
   * sit centred */
  pageWidth?: number
  layout: Layout
  /** view (the default) or edit */
  mode?: 'view' | 'edit'
  /** view mode: the piece, its practice state and session */
  score?: LoadedScore
  state?: PracticeState
  session?: Practice
  /** edit mode: the caret's measure (element id), its staff as engraved,
   * the event it stands before (or, at a measure's end, after) and the
   * measure's fill */
  caret?: SheetCaret
  /** edit mode: notes drawn in the accent (the one just added, or the
   * selection's) */
  accent?: string[]
  /** edit mode: the selected range, washed in the accent */
  range?: SheetRange
  /** edit mode: notes played in and not kept yet, in the accent at 55% */
  draft?: string[]
  /** edit mode: the moving line while recording, a share of the way
   * through a measure (element id) */
  recording?: { bar: string; share: number }
  /** edit mode: Listen plays: the score it plays and where it is */
  heard?: { score: LoadedScore; positionMs: number }
  /** edit mode: the range's touch handles show */
  handles?: boolean
  /** edit mode: measures (element ids) that don't add up, in the
   * needs-work ember */
  off?: string[]
  /** edit mode: the measure whose line the `line` slot is told about */
  line?: string
  /** edit mode: room kept above the caret's line when it is scrolled into
   * view (for a card floating over it) */
  room?: number
  /** edit mode: note input is on (otherwise select mode) */
  writing?: boolean
  /** edit mode: the selected mark */
  mark?: SheetMark
  /** edit mode: where a dragged mark would go ("Measure 6 · beat 1") */
  markCard?: string
  /** a tool popover or sheet is open: the music shows no hovered bar */
  toolOpen?: boolean
  /** printed pages, down the screen or in spreads of two */
  paper?: 'pages' | 'spreads'
  /** how large a printed page is drawn: 1 is A4's real size */
  pageScale?: number
  /** the spread shown (0-based) */
  spread?: number
}>()
const emit = defineEmits<{
  /** the learner scrolled the music by hand */
  scrolled: []
  /** the area the pages are engraved for changed size */
  resize: [size: { width: number; height: number }]
  /** the loop a gesture is drawing (null: it would drop the loop), or
   * undefined once it ends */
  drawing: [bars: LoopBars | null | undefined]
  /** which way the playhead is from what shows, or undefined in view */
  side: [side: 'up' | 'down' | 'left' | 'right' | undefined]
  /** a loop drawn after a long-press on touch: what it loops, or
   * undefined once let go */
  touchLoop: [label: string | undefined]
  /** the learner turns the spread: 1 forward, -1 back */
  turn: [step: number]
  /** edit mode: a click on a measure, where it fell */
  pick: [place: SheetPick]
  /** edit mode: where the pointer is over a staff, or undefined */
  aim: [aim: SheetAim | undefined]
  /** edit mode: the measures a drag selects, and whether it ended */
  select: [drag: SheetDrag, done: boolean]
  /** edit mode: where a dragged mark (or a line's end) would go, and
   * whether it was let go there; undefined once a drag is put back */
  markMove: [move: SheetMarkMove | undefined, done: boolean]
  /** edit mode: a click or tap on a mark (its element id) */
  pickMark: [id: string]
}>()

const scroller = useTemplateRef('scroller')
const content = useTemplateRef('content')
const geometry = shallowRef<SheetGeometry>()
const editing = computed(() => props.mode === 'edit')
// edit mode has no playback: a state at rest
const IDLE = initialPracticeState()
const state = computed(() => props.state ?? IDLE)

// waiting in wait mode, the playhead stands just before the notes it waits
// for, so they stay readable
const WAIT_GAP_PX = 12
const current = computed(() => props.session?.bar())
const playhead = computed(() => {
  const g = geometry.value
  if (!current.value) return undefined
  // in a spread, only while it is on one of the pages shown
  if (props.paper === 'spreads' && !g?.bars.has(current.value.id))
    return undefined
  const at = g && playheadAt(g, state.value.positionMs)
  return at && state.value.waiting ? { ...at, x: at.x - WAIT_GAP_PX } : at
})
// a loop being drawn or resized, shown instead of the loop until let go
// the loop a gesture is making: bars, 'none' while it would drop the loop
// (shown as no loop at all), or null with no gesture
const draft = shallowRef<LoopBars | 'none' | null>(null)
const loopBars = computed(() =>
  draft.value === 'none' ? null : (draft.value ?? state.value.loop),
)
watch(draft, (d) =>
  emit('drawing', d === null ? undefined : d === 'none' ? null : d),
)
const loop = computed(
  () =>
    geometry.value &&
    loopBars.value &&
    props.score &&
    loopRows(geometry.value, props.score, loopBars.value),
)
// where the loop's end handles sit: the bracket's two end caps
const loopEnds = computed(() => {
  const rows = loop.value?.rows
  const bars = loopBars.value
  if (!rows?.length || !bars) return []
  const first = rows[0]!
  const last = rows.at(-1)!
  return [
    { end: 'from' as const, bar: bars.from, x: first.x, y: first.top - 13 },
    { end: 'to' as const, bar: bars.to, x: last.x + last.w, y: last.top - 13 },
  ]
})

// whenever other pages are drawn, the marks on their notes are set again
const drawn = () => [props.pages, props.paper, props.spread]

// the staves of the hand that isn't the learner's to play fade to 30%,
// whether it is muted or the app plays it
const faded = computed(() => {
  const hands = handsFaded(state.value.hands)
  return (props.score?.parts ?? []).flatMap((part, i) =>
    (part === 'rh' || part === 'lh') && hands[part] ? [String(i + 1)] : [],
  )
})
watch(
  [faded, drawn],
  async () => {
    await nextTick()
    for (const staff of content.value?.querySelectorAll<SVGGElement>(
      'g.staff',
    ) ?? [])
      staff.style.opacity = faded.value.includes(staff.dataset.n ?? '')
        ? '0.3'
        : ''
  },
  { immediate: true },
)

// in wait mode, the notes of the stop playback waits at turn indigo; the
// notes the app plays at the same moment stay in page ink
const awaited = computed(() => {
  const stop = state.value.waiting
  if (!stop || !props.score) return []
  return props.score.onsets
    .filter((o) => Math.abs(o.timeMs - stop.timeMs) < CHORD_MS)
    .flatMap((o) => o.notes)
})
watch([awaited, drawn], async () => {
  await nextTick()
  const root = content.value
  if (!root) return
  const noHands = props.score?.parts.every((p) => p === 'other')
  for (const note of root.querySelectorAll('.awaited'))
    note.classList.remove('awaited')
  for (const id of awaited.value) {
    const note = document.getElementById(id)
    const staff = note?.closest<SVGGElement>('g.staff')?.dataset.n
    const part = staff && props.score?.parts[Number(staff) - 1]
    if (note && part && (noHands || learnerPlays(part, state.value.muted)))
      note.classList.add('awaited')
  }
})
// edit mode: the note just added in the accent
watch(
  [() => props.accent, () => props.draft, drawn],
  async () => {
    await nextTick()
    for (const note of content.value?.querySelectorAll('.just-added') ?? [])
      note.classList.remove('just-added')
    for (const id of props.accent ?? [])
      document.getElementById(id)?.classList.add('just-added')
    for (const note of content.value?.querySelectorAll('.draft-note') ?? [])
      note.classList.remove('draft-note')
    for (const id of props.draft ?? [])
      document.getElementById(id)?.classList.add('draft-note')
  },
  { immediate: true },
)

/** the handle being dragged, for its grabbed look */
const grabbed = ref<'playhead' | 'from' | 'to' | null>(null)
/** where the dragged playhead is drawn: under the pointer, the note it
 * snaps to marked by a faint line */
const dragX = ref<number>()
/** a long-press on touch: where the finger is, for its ring and pill */
const touchAt = ref<{ x: number; y: number }>()

// "Measure 16 · beat 3", for the dragged playhead's readout
const place = computed(() => {
  const bar = current.value
  if (!bar || !props.score) return ''
  const t = state.value.positionMs
  const beat = props.score.playback.beats.filter(
    (b) => b.timeMs >= bar.startMs - 1 && b.timeMs <= t + 1,
  ).length
  return `Measure ${bar.label}${beat ? ` · beat ${beat}` : ''}`
})
// the live label while a loop is drawn on touch
const touchLabel = computed(() => {
  const bars = loopBars.value
  if (!touchAt.value) return undefined
  if (!bars) return 'No loop'
  return bars.from === bars.to
    ? `Loop measure ${label(bars.from)} · drag across measures to add more`
    : `Loop measures ${label(bars.from)}–${label(bars.to)}`
})
watch(touchLabel, (text) => emit('touchLoop', text))

// the playhead's hint while hovered, its readout while grabbed
const hintText = computed(() =>
  grabbed.value === 'playhead'
    ? `${place.value} · silent while moving`
    : 'Drag to move · snaps to notes',
)

// --- hints and labels beside a line stay on the visible sheet: the
// playhead's hint and readout, and the loop's label
const hint = useTemplateRef('hint')
const loopLabelEl = useTemplateRef('loopLabel')
/** the visible sheet's left and right edges, in the music's coordinates */
const edges = ref({ left: 0, right: Infinity })
function measureEdges() {
  const el = scroller.value
  const music = content.value
  if (!el || !music) return
  const left =
    el.getBoundingClientRect().left - music.getBoundingClientRect().left
  edges.value = { left, right: left + el.clientWidth }
}
/** where the hint and the label start, from their line */
const hintFrom = ref(HINT_GAP)
const labelFrom = ref(LABEL_GAP)
watchPostEffect(() => {
  const line = dragX.value ?? playhead.value?.x
  const sheet = edges.value
  void hintText.value
  if (hint.value && line !== undefined)
    hintFrom.value =
      besideLine(line, hint.value.offsetWidth, HINT_GAP, sheet) - line
  const row = loop.value?.rows[0]
  const label = loopLabelEl.value?.[0]
  const gap = props.phone ? LABEL_GAP_PHONE : LABEL_GAP
  labelFrom.value =
    row && label ? besideLine(row.x, label.offsetWidth, gap, sheet) - row.x : gap
})

// --- the bar under the mouse takes a neutral wash: a click moves the
// playhead there. Not on touch, not over the handles on the music, not
// while a handle or a loop is dragged, nor with a tool open.
/** where the mouse is, in the page, while it is over the music */
let mouse: { x: number; y: number } | undefined
const hoveredId = ref<string>()
function hover(e?: PointerEvent) {
  if (e)
    mouse =
      e.pointerType === 'touch' ? undefined : { x: e.clientX, y: e.clientY }
  const music = content.value
  const g = geometry.value
  const over = mouse && document.elementFromPoint(mouse.x, mouse.y)
  if (
    !mouse ||
    !music ||
    !g ||
    !over ||
    !music.contains(over) ||
    over.closest('[data-sheet-handle]')
  ) {
    hoveredId.value = undefined
    hoverTarget.value = undefined
    return
  }
  const r = music.getBoundingClientRect()
  const [x, y] = [mouse.x - r.left, mouse.y - r.top]
  hoveredId.value = barBoxAt(x, y)
  if (editing.value) {
    const aim =
      hoveredId.value && gesture?.kind !== 'select'
        ? aimAt(hoveredId.value, x, y)
        : undefined
    emit('aim', aim)
    hoverTarget.value =
      props.writing || gesture ? undefined : (markAt(music, x, y, MARK_SLACK) ?? aim?.hit)
  }
}
// select mode: the note or mark under the mouse, drawn in the accent at
// 60%; a mark takes the click a little past its edges, and a finger's 44px
const hoverTarget = ref<string>()
const MARK_SLACK = 3
const TOUCH_TARGET = 44
watch(
  [hoverTarget, drawn],
  async () => {
    await nextTick()
    for (const el of content.value?.querySelectorAll('.hover-target') ?? [])
      el.classList.remove('hover-target')
    const id = hoverTarget.value
    if (id && !props.accent?.includes(id))
      document.getElementById(id)?.classList.add('hover-target')
  },
)
// edit mode: notes on ledger lines above and below the staves are reached
// this far past a bar's box
const EDIT_REACH = 28
/** the bar whose box holds the point: the measures take clicks and taps,
 * the space around them doesn't */
function barBoxAt(x: number, y: number) {
  const reach = editing.value ? EDIT_REACH : 0
  return [...(geometry.value?.bars ?? [])].find(
    ([, b]) =>
      x >= b.x && x <= b.x + b.w && y >= b.y - reach && y <= b.y + b.h + reach,
  )?.[0]
}
function leave() {
  mouse = undefined
  hoveredId.value = undefined
  hoverTarget.value = undefined
  if (editing.value) emit('aim', undefined)
}
// a bar's box reaches 14px past its top and bottom staff lines, the wash 6px
const WASH_INSET = 14 - 6
const hovered = computed(() => {
  const id = hoveredId.value
  // in edit mode, only note input washes the measure a click writes in
  const box =
    id &&
    !grabbed.value &&
    draft.value === null &&
    !props.toolOpen &&
    (!editing.value || props.writing)
      ? geometry.value?.bars.get(id)
      : undefined
  if (!id || !box) return undefined
  // the score numbers a line's first bar already, or every bar when asked
  const bar = document.getElementById(id)
  const numbered = bar?.querySelector('.mNum')
  return {
    x: box.x,
    y: box.y + WASH_INSET,
    w: box.w,
    h: box.h - 2 * WASH_INSET,
    label: numbered
      ? undefined
      : (measures().find((m) => m.id === id)?.label ??
        bar?.getAttribute('data-n') ??
        undefined),
  }
})

// where a smooth horizontal follow is heading: the playhead is checked
// against the view it will show, so the scroll isn't restarted every frame
let aimLeft: number | undefined
// the same for its height. Safari starts a smooth scroll over each time it is
// asked for: it is asked again only for another place, or when it hasn't got
// there in this long
const ASK_AGAIN_MS = 1000
let aimTop: number | undefined
let askedAt = 0
watch(
  () => state.value.follow,
  () => (aimLeft = aimTop = undefined),
)
/** Where the view's left edge goes so the playhead stays in sight on a
 * line wider than the view (zoomed-in pages): it stays put while the
 * playhead is inside it, steps ahead once the playhead nears the right edge
 * (leaving it a fifth of the view in from the left), and goes back to the
 * line's start (its page's edge) on a new line. */
function followLeft(el: HTMLElement, x: number) {
  const max = el.scrollWidth - el.clientWidth
  if (max <= 0) return 0
  if (aimLeft !== undefined && Math.abs(el.scrollLeft - aimLeft) < 1)
    aimLeft = undefined
  const left = aimLeft ?? el.scrollLeft
  const margin = el.clientWidth / 5
  if (x >= left && x <= left + el.clientWidth - margin) return left
  const g = geometry.value
  const box = current.value && g?.bars.get(current.value.id)
  const first =
    box && [...g!.bars.values()].find((b) => b.line === box.line && b.first)
  const start = box?.page?.left ?? (first ? first.x - margin : 0)
  const target = x - start <= el.clientWidth - margin ? start : x - margin
  return Math.min(max, Math.max(0, target))
}

// the sheet's room for the bars over it, above the first line and below the
// last
let room = { top: 0, bottom: 0 }
function readRoom() {
  const style = scroller.value && getComputedStyle(scroller.value)
  if (style)
    room = {
      top: parseFloat(style.paddingTop) || 0,
      bottom: parseFloat(style.paddingBottom) || 0,
    }
}
/** How far down the sheet following keeps the middle of the playhead's line:
 * halfway, or on phone, where the controls cover the lower part, a third
 * down the music they leave free, so the next line shows too. */
function restAt(el: HTMLElement, lineHeight: number) {
  if (!props.phone) return el.clientHeight / 2
  const free = el.clientHeight - room.top - room.bottom
  return room.top + Math.max(lineHeight / 2, free / 3)
}
// keep the playhead centred while following (the scroll stops at the
// music's start and end), unless it is being dragged on the music (the
// pointer is on it already); in Page its line is centred and the view
// follows it across a line wider than the view
function follow(smooth: boolean) {
  const el = scroller.value
  const at = playhead.value
  if (!el || !at || !state.value.follow || grabbed.value) return false
  if (props.layout === 'continuous') {
    const left = at.x - el.clientWidth / 2
    // while playing the playhead moves every frame: a smooth scroll would
    // restart each time and never catch up, so the view keeps it centred
    if (!smooth || state.value.playing) el.scrollLeft = left
    else if (Math.abs(el.scrollLeft - left) > el.clientWidth / 3)
      el.scrollTo({ left, behavior: 'smooth' })
  } else {
    const max = el.scrollHeight - el.clientHeight
    const top = Math.min(
      max,
      Math.max(0, room.top + at.y + at.h / 2 - restAt(el, at.h)),
    )
    if (!smooth) aimLeft = aimTop = undefined
    const left = followLeft(el, at.x)
    if (!smooth) {
      el.scrollTop = top
      el.scrollLeft = left
    } else if (
      Math.abs(el.scrollTop - top) > 4 ||
      Math.abs((aimLeft ?? el.scrollLeft) - left) > 1
    ) {
      const now = performance.now()
      if (
        aimTop !== undefined &&
        Math.abs(aimTop - top) <= 1 &&
        Math.abs((aimLeft ?? el.scrollLeft) - left) <= 1 &&
        now - askedAt < ASK_AGAIN_MS
      )
        return true
      // one scroll for both: a second would stop the first
      if (Math.abs(el.scrollLeft - left) > 1) aimLeft = left
      aimTop = top
      askedAt = now
      el.scrollTo({ top, left, behavior: 'smooth' })
    } else aimTop = undefined
  }
  return true
}
watch(
  () => [playhead.value?.x, playhead.value?.y, state.value.follow] as const,
  () => follow(true),
)

// while a spread turns both are on the page: the marks wait for the turn
let turning = false
function measure() {
  readRoom()
  if (content.value && !turning)
    geometry.value = measureSheet(content.value, props.heard?.score ?? props.score)
  measureEdges()
}
/** the bar the eyes are on: the playhead's while it is in view, else the
 * one nearest the middle of the view; and where it is on screen */
function barInView() {
  const el = scroller.value
  const g = geometry.value
  if (!el || !g || !content.value) return undefined
  const view = el.getBoundingClientRect()
  const at = content.value.getBoundingClientRect()
  const onScreen = (b: { x: number; y: number }) => ({
    x: at.left + b.x - view.left,
    y: at.top + b.y - view.top,
  })
  const shown = [...g.bars].filter(([, b]) => {
    const p = onScreen(b)
    return p.y + b.h > 0 && p.y < view.height && p.x + b.w > 0 && p.x < view.width
  })
  // the playhead's bar, or the caret's
  const focus = current.value?.id ?? props.caret?.bar
  const playing = shown.find(([id]) => id === focus)
  const [id, box] =
    playing ??
    shown.sort(
      ([, a], [, b]) =>
        Math.abs(onScreen(a).y + a.h / 2 - view.height / 2) -
        Math.abs(onScreen(b).y + b.h / 2 - view.height / 2),
    )[0] ??
    []
  return id && box ? { id, ...onScreen(box) } : undefined
}
/** the bar in view when the layout changed, until its new pages are in */
let kept: ReturnType<typeof barInView>
/** scrolls the kept bar back to where it was on screen, or the playhead
 * to where following keeps it */
function keepPlace(place: ReturnType<typeof barInView>) {
  // following: the playhead goes straight to where following keeps it
  if (props.paper !== 'spreads' && follow(false)) return
  const el = scroller.value
  const box = place && geometry.value?.bars.get(place.id)
  if (!el || !place || !box || props.paper === 'spreads') return
  const view = el.getBoundingClientRect()
  const at = content.value!.getBoundingClientRect()
  el.scrollLeft += at.left + box.x - view.left - place.x
  el.scrollTop += at.top + box.y - view.top - place.y
}
// a new layout (Page, Continuous, page breaks, Two pages) or zoom keeps
// the bar the eyes are on where it was on screen (the playhead in the
// middle while following, with no scroll to get there), both when the sheet
// changes shape and when the new pages are in, so the eyes don't have to
// find their place again; Two pages shows the playhead's spread instead
watch(
  () => [props.layout, props.paper, props.pageScale],
  async () => {
    kept ??= barInView()
    await nextTick()
    measure()
    keepPlace(kept)
  },
)
watch(
  () => props.pages,
  async () => {
    const place = kept ?? barInView()
    await nextTick()
    measure()
    keepPlace(place)
    kept = undefined
    // what is under the mouse changed with the pages
    hover()
  },
  { immediate: true },
)

// --- printed pages: each an A4 sheet, the music inside printing's margins
const card = computed(() => {
  const scale = props.pageScale ?? 1
  return {
    width: `${A4.width * scale}px`,
    height: `${A4.height * scale}px`,
    padding: `${A4.margin * scale}px`,
  }
})
/** the page's number is interface text: 11px at every zoom, drawn over the
 * page 16px (at the page's scale) above its bottom edge */
const pageNumber = computed(() => ({
  bottom: `${PAGE_NUMBER_BOTTOM * (props.pageScale ?? 1)}px`,
}))
const spread = computed(() => props.spread ?? 0)
/** which way the last turn went, for the slide */
const forward = ref(true)
watch(spread, (next, before) => (forward.value = next > before))
function turnStart() {
  turning = true
  geometry.value = undefined
}
async function turnEnd() {
  turning = false
  await nextTick()
  measure()
}

// the wheel and a swipe turn the spread once there is nothing left to
// scroll that way; a wheel still spinning (or a trackpad's glide) turns it
// once
const WHEEL_QUIET_MS = 250
const SWIPE_PX = 48
let wheelQuiet: ReturnType<typeof setTimeout> | undefined
function onWheel(e: WheelEvent) {
  const el = scroller.value
  if (props.paper !== 'spreads' || !el) return byHand()
  const vertical = Math.abs(e.deltaY) >= Math.abs(e.deltaX)
  const delta = vertical ? e.deltaY : e.deltaX
  const [at, max] = vertical
    ? [el.scrollTop, el.scrollHeight - el.clientHeight]
    : [el.scrollLeft, el.scrollWidth - el.clientWidth]
  if ((delta > 0 && at < max - 1) || (delta < 0 && at > 1)) return byHand()
  const quiet = wheelQuiet === undefined
  clearTimeout(wheelQuiet)
  wheelQuiet = setTimeout(() => (wheelQuiet = undefined), WHEEL_QUIET_MS)
  if (quiet && delta) emit('turn', Math.sign(delta))
}
let swipeFrom: { x: number; y: number } | undefined
function onTouchStart(e: TouchEvent) {
  const t = e.touches[0]
  swipeFrom =
    e.touches.length === 1 && t ? { x: t.clientX, y: t.clientY } : undefined
}
// the last finger lifted from the sheet
let lastLift: { at: number; x: number; y: number } | undefined
/** Safari zooms the page on a double-tap whatever touch-action says; the
 * second tap is the sheet's own. Two fingers still zoom. */
function keepDoubleTap(e: TouchEvent, t: Touch) {
  const before = lastLift
  lastLift =
    e.touches.length || e.changedTouches.length > 1
      ? undefined
      : { at: e.timeStamp, x: t.clientX, y: t.clientY }
  if (
    lastLift &&
    before &&
    e.cancelable &&
    lastLift.at - before.at < DOUBLE_TAP_MS &&
    Math.hypot(lastLift.x - before.x, lastLift.y - before.y) < DOUBLE_TAP_PX &&
    // a button keeps its click
    !(e.target as Element).closest('button')
  )
    e.preventDefault()
}
function onTouchEnd(e: TouchEvent) {
  const t = e.changedTouches[0]
  if (t) keepDoubleTap(e, t)
  const el = scroller.value
  const from = swipeFrom
  swipeFrom = undefined
  if (props.paper !== 'spreads' || !from || !t || !el || gesture) return
  const dx = t.clientX - from.x
  const dy = t.clientY - from.y
  if (
    el.scrollWidth <= el.clientWidth + 1 &&
    Math.abs(dx) > SWIPE_PX &&
    Math.abs(dx) > 1.5 * Math.abs(dy)
  )
    emit('turn', dx < 0 ? 1 : -1)
}

let observer: ResizeObserver | undefined
onMounted(() => {
  observer = new ResizeObserver((entries) => {
    const el = scroller.value
    // zoom resizes printed pages without engraving them again
    if (entries.some((e) => e.target === content.value)) measure()
    else {
      readRoom()
      measureEdges()
    }
    if (el && entries.some((e) => e.target === el))
      emit('resize', { width: el.clientWidth, height: el.clientHeight })
  })
  observer.observe(scroller.value!)
  observer.observe(content.value!)
  window.addEventListener('keydown', onEscape)
})
onBeforeUnmount(() => {
  observer?.disconnect()
  window.removeEventListener('keydown', onEscape)
  clearTimeout(wheelQuiet)
  end()
})

const byHand = () => emit('scrolled')
function onScroll() {
  measureSide()
  measureEdges()
  hover()
}

function measureSide() {
  const el = scroller.value
  const at = playhead.value
  if (!el || !at) return
  emit(
    'side',
    props.layout === 'continuous'
      ? at.x < el.scrollLeft
        ? 'left'
        : at.x > el.scrollLeft + el.clientWidth
          ? 'right'
          : undefined
      : room.top + at.y + at.h < el.scrollTop
        ? 'up'
        : room.top + at.y > el.scrollTop + el.clientHeight
          ? 'down'
          : undefined,
  )
}
watch(playhead, measureSide)

// --- edit mode: the caret before its slot, the slot's wash and the
// measure's fill, read from the engraving after every redraw
const SLOT_PAD = 4
// room the fill label takes left of the measure's end, and its height
const FILL_W = 90
const FILL_H = 12

/** The fill label's bottom: just above the staff, or above the tempo marks,
 * directions and chord symbols over the measure's end where they would meet
 * it. */
function fillBottom(root: Element, bar: string, right: number, bottom: number) {
  const origin = root.getBoundingClientRect()
  const marks = [
    ...(document
      .getElementById(bar)
      ?.querySelectorAll('g.tempo, g.dir, g.harm, g.fermata') ?? []),
  ].map((el) => el.getBoundingClientRect())
  for (let moved = true; moved; ) {
    moved = false
    for (const r of marks) {
      const top = r.top - origin.top
      if (
        r.width &&
        r.right - origin.left > right - FILL_W &&
        r.left - origin.left < right &&
        r.bottom - origin.top > bottom - FILL_H &&
        top < bottom
      ) {
        bottom = top - 3
        moved = true
      }
    }
  }
  return bottom
}
const caretMark = computed(() => {
  const c = props.caret
  const root = content.value
  const g = geometry.value
  if (!editing.value || !c || !root || !g) return undefined
  const lines = staffLinesAt(root, c.bar).find((l) => l.staff === c.staff)
  const box = g.bars.get(c.bar)
  if (!lines || !box) return undefined
  const events = eventBoxes(root, c.bar).filter((e) => e.staff === c.staff)
  const before = events.find((e) => e.id === c.before)
  const after = events.find((e) => e.id === c.after)
  const s = lines.space
  // a whole-measure rest sits in the middle: the caret stands at the start
  const whole = before && document.getElementById(before.id)?.matches('.mRest')
  const [x, w] =
    before && !whole
      ? [before.x - SLOT_PAD, before.w + 2 * SLOT_PAD]
      : after
        ? [after.x + after.w + SLOT_PAD, 2.2 * s]
        : [box.x + SLOT_PAD, 2.2 * s]
  return {
    x,
    w,
    line: { y: lines.top - 1.2 * s, h: 6.4 * s },
    wash: { y: lines.top - 0.7 * s, h: 5.4 * s },
    fill: c.fill && {
      right: lines.right,
      bottom: fillBottom(root, c.bar, lines.right, lines.top - 1.3 * s),
    },
  }
})
// edit mode: the line moving through the music while recording or listening,
// across the measure's staves, kept in view as it goes to another line
watch(() => props.heard?.score, (score) => score && measure())
const recordLine = computed(() => {
  if (props.heard) return geometry.value && playheadAt(geometry.value, props.heard.positionMs)
  const r = props.recording
  const box = r && geometry.value?.bars.get(r.bar)
  return box && { x: box.x + r.share * box.w, y: box.y, h: box.h }
})
watch(
  () => recordLine.value?.y,
  (y) => {
    const el = scroller.value
    if (y === undefined || !el) return
    const view = el.getBoundingClientRect()
    const top = content.value!.getBoundingClientRect().top + y - view.top
    const h = recordLine.value!.h
    if (top < 96 || top + h > view.height - 96)
      el.scrollTo({ top: el.scrollTop + top - (view.height - h) / 2, behavior: 'smooth' })
  },
)
// the caret's measure kept in view as the caret moves
watch(caretMark, async (mark, before) => {
  const el = scroller.value
  if (!mark || !el || (before && mark.line.y === before.line.y)) return
  const view = el.getBoundingClientRect()
  const at = content.value!.getBoundingClientRect()
  const top = at.top + mark.line.y - view.top
  const margin = 96
  const above = margin + (props.room ?? 0)
  if (top < above) el.scrollTop += top - above
  else if (top + mark.line.h > view.height - margin)
    el.scrollTop += top + mark.line.h - view.height + margin
})

// a pointer this far up or down from the staff still aims at it (four
// ledger lines)
const AIM_STEPS = 8
/** Edit mode: where a point in a measure is on its nearest staff. */
function aimAt(bar: string, x: number, y: number): SheetAim | undefined {
  const root = content.value!
  const staves = staffLinesAt(root, bar)
  const middle = (l: (typeof staves)[number]) => l.top + 2 * l.space
  const staff = staves.reduce<(typeof staves)[number] | undefined>(
    (best, l) =>
      !best || Math.abs(middle(l) - y) < Math.abs(middle(best) - y) ? l : best,
    undefined,
  )
  if (!staff) return undefined
  const step = Math.max(
    -AIM_STEPS,
    Math.min(8 + AIM_STEPS, Math.round((y - staff.top) / (staff.space / 2))),
  )
  const events = eventBoxes(root, bar).filter((e) => e.staff === staff.staff)
  // a notehead takes the click a little past its edges; rests are not hit
  const slack = staff.space / 4
  const hit = events.find(
    (e) =>
      document.getElementById(e.id)?.matches('.note') &&
      x >= e.x - slack &&
      x <= e.x + e.w + slack &&
      y >= e.y - slack &&
      y <= e.y + e.h + slack,
  )?.id
  return {
    bar,
    staff: staff.staff,
    step,
    x,
    top: staff.top,
    space: staff.space,
    events,
    hit,
  }
}

/** Edit mode: says where a click on a measure fell. */
function pick(bar: string, x: number, y: number, e: PointerEvent) {
  const aim = aimAt(bar, x, y)
  if (!aim) return
  const event = aim.events.reduce<(typeof aim.events)[number] | undefined>(
    (best, b) =>
      !best ||
      Math.abs(b.x + b.w / 2 - x) < Math.abs(best.x + best.w / 2 - x)
        ? b
        : best,
    undefined,
  )
  const touch = e.pointerType === 'touch'
  emit('pick', {
    ...aim,
    event: event?.id,
    shift: e.shiftKey,
    rest: e.button === 2,
    // a finger writes only with note input on
    touch: touch && !props.writing,
  })
}

// --- edit mode on touch: the range's handles, at its first line's start
// (the dot on top) and its last line's end (the dot below)
const rangeHandles = computed(() => {
  const rows = rangeRows.value
  const first = rows[0]
  const last = rows.at(-1)
  if (!props.handles || !first || !last) return []
  return [
    { end: 'from' as const, x: first.x, y: first.y, h: first.h },
    { end: 'to' as const, x: last.x + last.w, y: last.y, h: last.h },
  ]
})
/** the staff a long press selected on, which a handle keeps the range on */
let pressedStaff: number | undefined
function grabRange(e: PointerEvent, end: 'from' | 'to') {
  const r = props.range
  if (gesture || !r?.bars.length) return
  e.stopPropagation()
  const staff =
    r.staves.length === 1 ? r.staves[0]! : (pressedStaff ?? r.staves[0]!)
  gesture = {
    kind: 'range-end',
    other: end === 'from' ? r.bars.at(-1)! : r.bars[0]!,
    staff,
  }
  // a finger is held by the handle already, and its moves reach the music
  if (e.pointerType !== 'touch') content.value!.setPointerCapture(e.pointerId)
}

// --- edit mode: the selected range, washed in the accent from the first
// note's left (past the clef and key at a line's start) to the barline,
// over its staves; measures side by side on a line are one wash
const rangeRows = computed(() => {
  const r = props.range
  const root = content.value
  const g = geometry.value
  if (!editing.value || !r?.bars.length || !root || !g) return []
  const rows: { x: number; y: number; w: number; h: number }[] = []
  for (const bar of r.bars) {
    const box = g.bars.get(bar)
    const lines = staffLinesAt(root, bar).filter((l) => r.staves.includes(l.staff))
    if (!box || !lines.length) continue
    const s = lines[0]!.space
    const firstEvent = Math.min(
      ...eventBoxes(root, bar)
        .filter((e) => r.staves.includes(e.staff))
        .map((e) => e.x),
    )
    const x = Number.isFinite(firstEvent)
      ? Math.max(box.x, firstEvent - 1.2 * s)
      : box.x
    const y = Math.min(...lines.map((l) => l.top)) - 0.7 * s
    const h = Math.max(...lines.map((l) => l.top)) + 4.7 * s - y
    const last = rows.at(-1)
    if (last && Math.abs(last.y - y) < 1 && Math.abs(last.x + last.w - x) < 2 * s)
      last.w = box.x + box.w - last.x
    else rows.push({ x, y, w: box.x + box.w - x, h })
  }
  return rows
})
// --- edit mode: measures that don't add up, in the needs-work ember, over
// both staves as the hovered measure is
const offBands = computed(() => {
  const g = geometry.value
  if (!editing.value || !g) return []
  return (props.off ?? []).flatMap((id) => {
    const box = g.bars.get(id)
    return box
      ? [{ id, x: box.x, y: box.y + WASH_INSET, w: box.w, h: box.h - 2 * WASH_INSET }]
      : []
  })
})
/** where the line holding the measure `line` is drawn */
const lineBox = computed<SheetLineBox | undefined>(() => {
  const g = geometry.value
  const at = props.line && g?.bars.get(props.line)
  if (!editing.value || !g || !at) return undefined
  const bars = [...g.bars.values()]
  const on = bars.filter((b) => Math.abs(b.y - at.y) < 1)
  const left = Math.min(...on.map((b) => b.x))
  const right = Math.max(...on.map((b) => b.x + b.w))
  // as wide as the page's full lines: every line of its column of pages
  const lines = new Set(bars.filter((b) => b.x < right && b.x + b.w > left).map((b) => b.y))
  const column = bars.filter((b) => lines.has(b.y))
  return {
    left: Math.min(...column.map((b) => b.x)),
    right: Math.max(...column.map((b) => b.x + b.w)),
    top: at.y + WASH_INSET,
    bottom: at.y + at.h - WASH_INSET,
  }
})

/** where the range's first line is drawn: from the top line of its first
 * staff to the bottom line of its last */
const rangeBox = computed<SheetRangeBox | undefined>(() => {
  const row = rangeRows.value[0]
  const first = props.range?.bars[0]
  if (!row || !first || !content.value) return undefined
  const lines = staffLinesAt(content.value, first).filter((l) =>
    props.range!.staves.includes(l.staff),
  )
  const s = lines[0]?.space ?? 0
  return { left: row.x, top: row.y + 0.7 * s, bottom: row.y + row.h - 0.7 * s }
})

// --- select mode: the selected mark, its line's ends and its drag
/** where the mark bar floats: over the first staff of the mark's measure */
const markBox = computed<SheetMarkBox | undefined>(() => {
  const root = content.value
  const id = props.mark?.ids[0]
  void geometry.value
  const el = id && document.getElementById(id)
  const bar = el && el.closest('g.measure')?.id
  if (!root || !el || !bar) return undefined
  const lines = staffLinesAt(root, bar)[0]
  return { left: boxIn(root, el).x, top: lines?.top ?? boxIn(root, el).y }
})
/** a dragged line end, drawn where it snaps */
const endAt = ref<{ end: 'start' | 'stop'; x: number }>()
const markEnds = computed(() => {
  const root = content.value
  void geometry.value
  const m = props.mark
  if (!root || !m?.line || markDrag.value) return []
  const ends = lineEnds(root, m.ids)
  if (!ends) return []
  return (['start', 'stop'] as const).map((end) => ({
    end,
    x: endAt.value?.end === end ? endAt.value.x : ends[end].x,
    y: ends[end].y,
  }))
})
/** a mark being dragged: the dashed line to the note it would belong to,
 * and where its card sits */
const markDrag = shallowRef<{ x: number; y1: number; y2: number; card: { x: number; y: number } }>()
let lifted: ReturnType<typeof liftMark> | undefined
let markGoal: SheetMarkMove | undefined
let liftedFrom: { x: number; top: number; box: ReturnType<typeof boxIn> } | undefined

/** The note or rest of the selected mark's staff nearest the pointer, in
 * the measure under it (notes only for a line's end). */
function markTarget(e: PointerEvent, notes: boolean) {
  const root = content.value
  const m = props.mark
  if (!root || !m) return undefined
  const { x, y } = pointAt(e)
  const bar = barBoxAt(x, y)
  const lines = bar && staffLinesAt(root, bar).find((l) => l.staff === m.staff)
  if (!bar || !lines) return undefined
  const event = eventBoxes(root, bar)
    .filter(
      (b) =>
        b.staff === m.staff &&
        (!notes || document.getElementById(b.id)?.matches('.note')),
    )
    .reduce<EventBox | undefined>(
      (best, b) =>
        !best || Math.abs(b.x + b.w / 2 - x) < Math.abs(best.x + best.w / 2 - x) ? b : best,
      undefined,
    )
  return event && { bar, event, top: lines.top, x, y }
}

function dragMark(g: Extract<Gesture, { kind: 'mark' }>, e: PointerEvent) {
  const root = content.value!
  if (!g.moved) {
    if (Math.hypot(e.clientX - g.x, e.clientY - g.y) <= DRAG_PX) return
    // a finger on a mark not selected scrolls the music
    if (g.touch && !props.mark?.ids.includes(g.id)) return void end()
    g.moved = true
    hoverTarget.value = undefined
    // a mark not selected yet is selected first, then drags
    if (!props.mark?.ids.includes(g.id)) emit('pickMark', g.id)
  }
  const m = props.mark
  if (!m?.ids.includes(g.id)) return
  if (!lifted) {
    const anchor = m.anchor && document.getElementById(m.anchor)
    const bar = anchor && anchor.closest('g.measure')?.id
    const lines = bar && staffLinesAt(root, bar).find((l) => l.staff === m.staff)
    const boxes = m.ids.flatMap((id) => {
      const el = document.getElementById(id)
      return el ? [boxIn(root, el)] : []
    })
    if (!anchor || !lines || !boxes.length) return
    liftedFrom = {
      x: boxIn(root, anchor.querySelector('.notehead') ?? anchor).x,
      top: lines.top,
      box: boxes[0]!,
    }
    lifted = liftMark(root, m.ids)
  }
  const to = markTarget(e, false)
  if (!to || !liftedFrom) return
  const dx = to.event.x - liftedFrom.x
  const dy = to.top - liftedFrom.top
  lifted.move(dx, dy)
  const mark = liftedFrom.box
  const markTop = mark.y + dy
  const head = to.event
  const below = markTop > head.y
  markDrag.value = {
    x: head.x + head.w / 2,
    y1: below ? head.y + head.h + 3 : head.y - 3,
    y2: below ? markTop - 2 : markTop + mark.h + 2,
    card: { x: to.x + 16, y: to.y - 4 },
  }
  setGoal({ bar: to.bar, staff: m.staff, event: head.id })
}

function grabMarkEnd(e: PointerEvent, end: 'start' | 'stop') {
  if (gesture || e.button !== 0) return
  e.stopPropagation()
  gesture = { kind: 'mark-end', end }
  // a finger is held by the handle already, and its moves reach the music
  if (e.pointerType !== 'touch') content.value!.setPointerCapture(e.pointerId)
}
function dragMarkEnd(g: Extract<Gesture, { kind: 'mark-end' }>, e: PointerEvent) {
  const to = markTarget(e, true)
  if (!to) return
  endAt.value = {
    end: g.end,
    x: g.end === 'start' ? to.event.x : to.event.x + to.event.w,
  }
  setGoal({ end: g.end, bar: to.bar, staff: props.mark!.staff, event: to.event.id })
}

function setGoal(goal: SheetMarkMove) {
  if (JSON.stringify(goal) === JSON.stringify(markGoal)) return
  markGoal = goal
  emit('markMove', goal, false)
}

/** Esc: a dragged mark or line end goes back where it was. */
function cancel() {
  const g = gesture
  if (g?.kind !== 'mark' && g?.kind !== 'mark-end') return false
  end()
  emit('markMove', undefined, true)
  return true
}
defineExpose({ cancel })
// the ends are drawn where they are again once the music is drawn anew
watch(drawn, () => (endAt.value = undefined))

// --- dragging on the music
type Gesture =
  | { kind: 'playhead'; moved: boolean }
  | {
      kind: 'loop-end'
      end: 'from' | 'to'
      loop: LoopBars
      /** dragged past the loop's other end: letting go there drops the loop */
      crossed: boolean
    }
  | {
      /** edit mode: a click, or a drag selecting measures */
      kind: 'select'
      x: number
      y: number
      bar: string
      staff: number
      moved: boolean
      down: PointerEvent
      touch: boolean
    }
  | {
      /** edit mode: a range's handle dragged, from the range's other end */
      kind: 'range-end'
      other: string
      staff: number
    }
  | {
      /** select mode: a press on a mark, a click or a drag moving it */
      kind: 'mark'
      id: string
      x: number
      y: number
      moved: boolean
      touch: boolean
    }
  | {
      /** select mode: an end of the selected line dragged */
      kind: 'mark-end'
      end: 'start' | 'stop'
    }
  | {
      /** note input on touch: a finger aiming the note it adds */
      kind: 'write'
    }
  | {
      kind: 'press'
      x: number
      y: number
      bar: number
      touch: boolean
      /** a loop is being drawn (after a drag, or a long-press on touch) */
      drawing: boolean
      /** the loop has reached past the bar it started in */
      left: boolean
    }
let gesture: Gesture | undefined
let longPress: ReturnType<typeof setTimeout> | undefined

const measures = () => props.score?.playback.measures ?? []
const label = (index: number) => measures()[index - 1]?.label ?? ''

function pointAt(e: PointerEvent) {
  const r = content.value!.getBoundingClientRect()
  return { x: e.clientX - r.left, y: e.clientY - r.top }
}
function barUnder(e: PointerEvent, near: number) {
  const { x, y } = pointAt(e)
  return barIndexAt(geometry.value!, measures(), x, y, near)
}

// while a long-press loop is drawn on touch, the finger draws instead of
// scrolling
const holdStill = (e: TouchEvent) => e.preventDefault()

function grab(e: PointerEvent, handle: 'playhead' | 'from' | 'to') {
  if (e.button !== 0 || gesture) return
  e.stopPropagation()
  if (handle === 'playhead') {
    gesture = { kind: 'playhead', moved: false }
  } else if (state.value.loop) {
    gesture = {
      kind: 'loop-end',
      end: handle,
      loop: state.value.loop,
      crossed: false,
    }
  } else return
  grabbed.value = handle
  content.value!.setPointerCapture(e.pointerId)
}

function press(e: PointerEvent) {
  if ((e.button !== 0 && !(editing.value && e.button === 2)) || gesture || !geometry.value)
    return
  const { x, y } = pointAt(e)
  const touch = e.pointerType === 'touch'
  // select mode: a press on a mark selects it, or drags it away
  const mark =
    editing.value && !props.writing && e.button === 0
      ? markAt(content.value!, x, y, MARK_SLACK, touch ? TOUCH_TARGET : 0)
      : undefined
  if (mark) {
    gesture = { kind: 'mark', id: mark, x: e.clientX, y: e.clientY, moved: false, touch }
    if (!touch) content.value!.setPointerCapture(e.pointerId)
    // a finger on the selected mark moves it instead of scrolling
    else if (props.mark?.ids.includes(mark))
      scroller.value!.addEventListener('touchmove', holdStill, { passive: false })
    return
  }
  const box = barBoxAt(x, y)
  if (box === undefined) return
  if (editing.value) {
    // a right-click adds a rest at once, in note input
    if (e.button === 2) return props.writing ? pick(box, x, y, e) : undefined
    if (e.button !== 0) return
    const aim = aimAt(box, x, y)
    if (!aim) return
    if (touch && props.writing) {
      // the finger aims the note; the page shows it, lifting adds it
      gesture = { kind: 'write' }
      emit('aim', aim)
      return
    }
    gesture = {
      kind: 'select',
      x: e.clientX,
      y: e.clientY,
      bar: box,
      staff: aim.staff,
      moved: false,
      down: e,
      touch,
    }
    if (!touch) content.value!.setPointerCapture(e.pointerId)
    else
      longPress = setTimeout(() => {
        if (gesture?.kind !== 'select') return
        end()
        pressedStaff = aim.staff
        navigator.vibrate?.(10)
        emit('select', { from: box, to: box, staff: aim.staff, all: false, touch: true }, true)
      }, EDIT_LONG_PRESS_MS)
    return
  }
  const bar = barUnder(e, current.value?.index ?? 1)
  if (bar === undefined) return
  gesture = {
    kind: 'press',
    x: e.clientX,
    y: e.clientY,
    bar,
    touch,
    drawing: false,
    left: false,
  }
  if (!touch) content.value!.setPointerCapture(e.pointerId)
  else if (!props.placing)
    longPress = setTimeout(() => {
      if (gesture?.kind !== 'press') return
      gesture.drawing = true
      draft.value = loopBetween(bar, bar)
      const r = content.value!.getBoundingClientRect()
      touchAt.value = { x: gesture.x - r.left, y: gesture.y - r.top }
      navigator.vibrate?.(10)
      scroller.value!.addEventListener('touchmove', holdStill, {
        passive: false,
      })
    }, LONG_PRESS_MS)
}

// the last pointer of a drag, and the frame that scrolls while it is near
// an edge
let last: PointerEvent | undefined
let edgeFrame = 0
function edgeScroll() {
  edgeFrame = 0
  const el = scroller.value
  const g = gesture
  if (!el || !last || !g) return
  if (g.kind === 'press' && !g.drawing) return
  if ((g.kind === 'select' || g.kind === 'mark') && !g.moved) return
  if (g.kind === 'write') return
  const r = el.getBoundingClientRect()
  const along = props.layout === 'continuous'
  const [at, start, size] = along
    ? [last.clientX, r.left, r.width]
    : [last.clientY, r.top, r.height]
  const near = (edge: number) => Math.max(0, 1 - edge / EDGE_PX)
  const step = EDGE_SPEED * (near(start + size - at) - near(at - start))
  if (Math.abs(step) < 0.5) return
  if (along) el.scrollLeft += step
  else el.scrollTop += step
  // a loop being drawn or resized, not the playhead, stops the view
  // following playback
  if (g.kind === 'press' || g.kind === 'loop-end') emit('scrolled')
  move(last)
  edgeFrame = requestAnimationFrame(edgeScroll)
}

function move(e: PointerEvent) {
  const g = gesture
  if (!g) return
  last = e
  if (!edgeFrame) edgeFrame = requestAnimationFrame(edgeScroll)
  if (g.kind === 'write') {
    const { x, y } = pointAt(e)
    const bar = barBoxAt(x, y)
    const aim = bar && aimAt(bar, x, y)
    if (aim) emit('aim', aim)
    return
  }
  if (g.kind === 'mark') return dragMark(g, e)
  if (g.kind === 'mark-end') return dragMarkEnd(g, e)
  if (g.kind === 'range-end') {
    const { x, y } = pointAt(e)
    const to = barBoxAt(x, y)
    const aim = to && aimAt(to, x, y)
    if (to && aim)
      emit(
        'select',
        { from: g.other, to, staff: g.staff, all: aim.staff !== g.staff, touch: true },
        false,
      )
    return
  }
  if (g.kind === 'select') {
    if (!g.moved && Math.hypot(e.clientX - g.x, e.clientY - g.y) <= DRAG_PX)
      return
    // on touch a drag scrolls the music
    if (g.touch) return void end()
    g.moved = true
    const { x, y } = pointAt(e)
    const to = barBoxAt(x, y)
    if (to)
      emit('select', { from: g.bar, to, staff: g.staff, all: e.ctrlKey || e.metaKey }, false)
    return
  }
  if (g.kind === 'playhead') {
    // the sound pauses once the playhead moves, so a click leaves it playing
    if (!g.moved) props.session!.scrubStart()
    const { x, y } = pointAt(e)
    const t = timeAt(geometry.value!, x, y, state.value.positionMs)
    if (t !== undefined) props.session!.seek(t)
    dragX.value = x
    g.moved = true
  } else if (g.kind === 'loop-end') {
    const bar = barUnder(e, g.loop[g.end])
    if (bar === undefined) return
    g.crossed = g.end === 'from' ? bar > g.loop.to : bar < g.loop.from
    draft.value = g.crossed ? 'none' : resizeLoop(g.loop, g.end, bar)
  } else {
    const away = Math.hypot(e.clientX - g.x, e.clientY - g.y) > DRAG_PX
    if (!g.drawing && away) {
      // on touch a drag before the long-press scrolls the music
      if (g.touch) return void end()
      g.drawing = true
    }
    if (g.drawing && touchAt.value) touchAt.value = pointAt(e)
    const bar = g.drawing ? barUnder(e, g.bar) : undefined
    if (bar === undefined) return
    if (bar !== g.bar) g.left = true
    else if (g.left) {
      // back in the bar it started from: no loop, unless it reaches out
      // again
      draft.value = 'none'
      return
    }
    draft.value = loopBetween(g.bar, bar)
  }
}

/** Ends the gesture: `commit` sets the loop it made. A loop drawing that
 * ends without one (Esc, or dragged back into the bar it started from), a
 * loop end dragged past the other end, and Esc while moving a loop end all
 * clear the loop: cancel is a quick way to drop a loop. A dragged playhead
 * stays where it was let go. */
function end(commit = false) {
  const g = gesture
  gesture = undefined
  last = undefined
  cancelAnimationFrame(edgeFrame)
  edgeFrame = 0
  grabbed.value = null
  dragX.value = undefined
  touchAt.value = undefined
  clearTimeout(longPress)
  scroller.value?.removeEventListener('touchmove', holdStill)
  const bars = draft.value
  draft.value = null
  lifted?.drop()
  lifted = undefined
  markDrag.value = undefined
  markGoal = undefined
  endAt.value = undefined
  if (g?.kind === 'write') emit('aim', undefined)
  if (g?.kind !== 'press' && g?.kind !== 'playhead' && g?.kind !== 'loop-end') return g
  if (g?.kind === 'playhead' && g.moved) props.session!.scrubEnd()
  else if (commit && bars && bars !== 'none') props.session!.setLoop(bars)
  else if (g?.kind === 'press' && g.drawing) props.session!.setLoop(null)
  else if (g?.kind === 'loop-end' && (!commit || g.crossed))
    props.session!.setLoop(null)
  return g
}

// the tap before, for a double-tap
let lastTap: { at: number; x: number; y: number } | undefined
function release(e: PointerEvent) {
  const goal = markGoal
  const g = end(true)
  if (!g || g.kind === 'range-end') return
  if (g.kind === 'write') {
    const { x, y } = pointAt(e)
    const bar = barBoxAt(x, y)
    return bar ? pick(bar, x, y, e) : undefined
  }
  if (g.kind === 'mark') {
    if (!g.moved) return emit('pickMark', g.id)
    return emit('markMove', goal, true)
  }
  if (g.kind === 'mark-end') return emit('markMove', goal, true)
  if (g.kind === 'select') {
    const { x, y } = pointAt(e)
    if (!g.moved) return pick(g.bar, x, y, g.down)
    const to = barBoxAt(x, y) ?? g.bar
    emit('select', { from: g.bar, to, staff: g.staff, all: e.ctrlKey || e.metaKey }, true)
    return
  }
  if (g.kind === 'press' && !g.drawing) {
    // a click or a double-tap jumps to the bar; a tap is left to the page
    // (controls)
    if (!g.touch || props.placing) {
      props.session!.seekBar(g.bar)
      lastTap = undefined
    }
    else if (
      lastTap &&
      e.timeStamp - lastTap.at < DOUBLE_TAP_MS &&
      Math.hypot(g.x - lastTap.x, g.y - lastTap.y) < DOUBLE_TAP_PX
    ) {
      props.session!.seekBar(g.bar)
      lastTap = undefined
    } else lastTap = { at: e.timeStamp, x: g.x, y: g.y }
    return
  }
  // a drag is not a tap; a playhead let go where it was pressed is one
  if (g.kind !== 'playhead' || g.moved) e.stopPropagation()
}

function onEscape(e: KeyboardEvent) {
  if (e.key === 'Escape' && gesture && gesture.kind !== 'playhead') end()
}
// edit mode: a right-click on the music adds a rest, never the browser's menu
function onContextMenu(e: MouseEvent) {
  if (grabbed.value || draft.value || (editing.value && content.value?.contains(e.target as Node)))
    e.preventDefault()
}

// arrow keys on a focused handle move it a bar
const STEPS: Partial<Record<string, number>> = {
  ArrowRight: 1,
  ArrowUp: 1,
  ArrowLeft: -1,
  ArrowDown: -1,
}
function nudge(e: KeyboardEvent, handle: 'playhead' | 'from' | 'to') {
  const step = STEPS[e.key]
  const now = state.value.loop
  if (!step) return
  e.preventDefault()
  if (handle === 'playhead') props.session!.seekBar(current.value!.index + step)
  else if (now)
    props.session!.setLoop(resizeLoop(now, handle, now[handle] + step))
}
</script>

<template>
  <div
    ref="scroller"
    :class="[
      // the music is for reading and the drag gestures, never for selecting
      'score-sheet h-full w-full touch-pinch-zoom overscroll-contain select-none [scrollbar-gutter:stable] [-webkit-touch-callout:none]',
      // writing notes on touch, one finger aims a note and two scroll
      paper
        ? editing && writing
          ? 'overflow-auto'
          : 'touch-pan-x touch-pan-y overflow-auto'
        : layout === 'continuous'
          ? 'touch-pan-x overflow-x-auto overflow-y-hidden'
          : 'touch-pan-y overflow-x-hidden overflow-y-auto',
    ]"
    data-testid="score"
    @wheel.passive="onWheel"
    @scroll.passive="onScroll"
    @touchstart.passive="onTouchStart"
    @touchend="onTouchEnd"
    @touchmove.passive="byHand"
    @contextmenu="onContextMenu"
  >
    <div
      ref="content"
      :class="[
        'relative isolate',
        // pages draw their paper on a layer under the loop and the hovered
        // bar, which sit under the notes
        paper
          ? 'flex w-max min-w-full flex-col items-center px-6'
          : layout === 'continuous'
            ? 'h-full w-max'
            : 'mx-auto w-full',
        // a spread is centred in the sheet; pages leave 24px above the first
        paper === 'spreads' ? 'min-h-full justify-center' : paper && 'py-6',
        (hovered || hoverTarget) && 'cursor-pointer',
      ]"
      :style="
        layout === 'page' && !paper && pageWidth
          ? { maxWidth: `${pageWidth}px` }
          : {}
      "
      @pointerdown="press"
      @pointermove="
        (e) => {
          move(e)
          hover(e)
        }
      "
      @pointerleave="leave"
      @pointerup="release"
      @pointercancel="end()"
    >
      <!-- the loop's wash sits under the notes -->
      <template v-if="loop">
        <div
          v-for="(row, i) in loop.rows"
          :key="i"
          :class="[
            'absolute rounded-xs',
            touchAt ? 'bg-accent/22' : 'bg-accent-soft',
          ]"
          data-testid="loop-band"
          :style="{
            left: `${row.x}px`,
            top: `${row.y}px`,
            width: `${row.w}px`,
            height: `${row.h}px`,
          }"
        />
      </template>
      <!-- the bar under the mouse: over the loop and needs-work bands,
           under the notes -->
      <div
        v-if="hovered"
        class="pointer-events-none absolute rounded-xs bg-measure-hover"
        :style="{
          left: `${hovered.x}px`,
          top: `${hovered.y}px`,
          width: `${hovered.w}px`,
          height: `${hovered.h}px`,
        }"
        data-testid="measure-hover"
      />
      <!-- measures that don't add up: under the notes -->
      <div
        v-for="band in offBands"
        :key="band.id"
        class="pointer-events-none absolute rounded-xs bg-warn-mark"
        :style="{
          left: `${band.x}px`,
          top: `${band.y}px`,
          width: `${band.w}px`,
          height: `${band.h}px`,
        }"
        data-testid="off-band"
      />
      <!-- the caret's slot: under the notes -->
      <div
        v-if="caretMark"
        class="caret-slot pointer-events-none absolute rounded-xs"
        :style="{
          left: `${caretMark.x}px`,
          top: `${caretMark.wash.y}px`,
          width: `${caretMark.w}px`,
          height: `${caretMark.wash.h}px`,
        }"
        data-testid="caret-slot"
      />
      <!-- the selected range: under the notes -->
      <div
        v-for="(row, i) in rangeRows"
        :key="`r${i}`"
        class="range-wash pointer-events-none absolute rounded-xs"
        :style="{
          left: `${row.x}px`,
          top: `${row.y}px`,
          width: `${row.w}px`,
          height: `${row.h}px`,
        }"
        data-testid="range-wash"
      />
      <!-- eslint-disable vue/no-v-html -- SVG engraved by Verovio from the learner's own file -->
      <!-- printed pages, 32px of ground between them, each numbered in its
           bottom margin -->
      <div v-if="paper === 'pages'" class="flex flex-col gap-8">
        <div
          v-for="(svg, i) in pages"
          :key="i"
          class="score-page relative"
          :style="card"
        >
          <div class="absolute inset-0 -z-10 rounded-card bg-card shadow-rest" />
          <div v-html="svg" />
          <p
            class="absolute inset-x-0 text-center text-[11px] leading-none font-medium text-ink-2"
            :style="pageNumber"
            data-testid="page-number"
          >
            {{ pageLabel(i, pages.length) }}
          </p>
        </div>
      </div>
      <!-- one spread at a time: the next slides in over the last as it
           fades -->
      <div v-else-if="paper === 'spreads'" class="grid">
        <Transition
          :enter-from-class="`opacity-0 ${forward ? 'translate-x-6' : '-translate-x-6'}`"
          :leave-to-class="`opacity-0 ${forward ? '-translate-x-6' : 'translate-x-6'}`"
          enter-active-class="transition-[opacity,translate] duration-[220ms] ease-[cubic-bezier(.2,.8,.2,1)]"
          leave-active-class="transition-[opacity,translate] duration-[220ms] ease-[cubic-bezier(.2,.8,.2,1)]"
          @before-enter="turnStart"
          @after-enter="turnEnd"
        >
          <div
            :key="spread"
            class="col-start-1 row-start-1 flex gap-8"
            data-testid="spread"
          >
            <!-- an odd last page sits alone on the left -->
            <div
              v-for="p in [2 * spread, 2 * spread + 1]"
              :key="p"
              :class="pages[p] !== undefined && 'score-page relative'"
              :style="card"
            >
              <template v-if="pages[p] !== undefined">
                <div
                  class="absolute inset-0 -z-10 rounded-card bg-card shadow-rest"
                />
                <div v-html="pages[p]" />
                <p
                  class="absolute inset-x-0 text-center text-[11px] leading-none font-medium text-ink-2"
                  :style="pageNumber"
                  data-testid="page-number"
                >
                  {{ pageLabel(p, pages.length) }}
                </p>
              </template>
            </div>
          </div>
        </Transition>
      </div>
      <template v-else>
        <div
          v-for="(svg, i) in pages"
          :key="i"
          :class="['score-page relative', layout === 'continuous' && 'h-full']"
          v-html="svg"
        />
      </template>
      <!-- eslint-enable vue/no-v-html -->
      <template v-if="caretMark">
        <span
          class="pointer-events-none absolute w-0.5 -translate-x-1/2 rounded-[1px] bg-accent"
          :style="{
            left: `${caretMark.x}px`,
            top: `${caretMark.line.y}px`,
            height: `${caretMark.line.h}px`,
          }"
          data-testid="caret"
        />
        <span
          v-if="caretMark.fill"
          :class="[
            'pointer-events-none absolute -translate-x-full -translate-y-full text-[11px] leading-none font-semibold whitespace-nowrap',
            caret?.off ? 'text-warn' : 'text-accent',
          ]"
          :style="{
            left: `${caretMark.fill.right}px`,
            top: `${caretMark.fill.bottom}px`,
          }"
          data-testid="measure-fill"
          >{{ caret?.fill }}</span
        >
      </template>
      <!-- edit mode: the moving line of recording and Listen, as the practice playhead -->
      <span
        v-if="recordLine"
        class="pointer-events-none absolute top-0 left-0 w-0.5 -translate-x-1/2 bg-accent"
        :style="{
          transform: `translate(${recordLine.x}px, ${recordLine.y}px)`,
          height: `${recordLine.h}px`,
        }"
        data-testid="recording-line"
      >
        <span class="absolute -top-1 left-1/2 size-2 -translate-x-1/2 rounded-full bg-accent" />
      </span>
      <!-- edit mode: the note the pointer would add, and the bar above the
           range -->
      <slot name="ghost" />
      <slot v-if="rangeBox" name="range" :box="rangeBox" />
      <slot v-if="lineBox" name="line" :box="lineBox" />
      <!-- select mode: the bar above the selected mark, its line's ends
           (a 10px dot with a card ring, in a 20px hit area, 44px on touch),
           and while it is dragged the dashed line to its note and the card
           naming the spot -->
      <slot v-if="markBox && !markDrag" name="mark" :box="markBox" />
      <div
        v-for="handle in markEnds"
        :key="handle.end"
        aria-hidden="true"
        class="absolute grid size-5 -translate-1/2 cursor-ew-resize touch-none place-items-center pointer-coarse:size-11"
        :style="{ left: `${handle.x}px`, top: `${handle.y}px` }"
        data-sheet-handle
        :data-testid="`mark-handle-${handle.end}`"
        @pointerdown="grabMarkEnd($event, handle.end)"
      >
        <span class="size-2.5 rounded-full bg-accent ring-2 ring-card" />
      </div>
      <template v-if="markDrag">
        <span
          class="mark-lead pointer-events-none absolute w-0.5 -translate-x-1/2"
          :style="{
            left: `${markDrag.x}px`,
            top: `${Math.min(markDrag.y1, markDrag.y2)}px`,
            height: `${Math.abs(markDrag.y2 - markDrag.y1)}px`,
          }"
          data-testid="mark-lead"
        />
        <span
          v-if="markCard"
          class="pointer-events-none absolute flex h-[26px] items-center rounded-sm border border-hair bg-card px-2 text-label font-semibold whitespace-nowrap text-ink shadow-rest"
          :style="{ left: `${markDrag.card.x}px`, top: `${markDrag.card.y}px` }"
          data-testid="mark-card"
          >{{ markCard }}</span
        >
      </template>
      <!-- touch: a handle at each end of the range, a 12px dot on a 2px
           stem in a 44px wide hit area -->
      <div
        v-for="handle in rangeHandles"
        :key="handle.end"
        aria-hidden="true"
        class="absolute w-11 -translate-x-1/2 touch-none"
        :style="{
          left: `${handle.x}px`,
          top: `${handle.y - 12}px`,
          height: `${handle.h + 24}px`,
        }"
        data-sheet-handle
        :data-testid="`range-handle-${handle.end}`"
        @pointerdown="grabRange($event, handle.end)"
      >
        <span class="absolute inset-y-3 left-1/2 w-0.5 -translate-x-1/2 bg-accent" />
        <span
          :class="[
            'absolute left-1/2 size-3 -translate-x-1/2 rounded-full bg-accent',
            handle.end === 'from' ? 'top-0' : 'bottom-0',
          ]"
        />
      </div>
      <!-- the hovered bar's number, where the score prints its numbers -->
      <span
        v-if="hovered?.label"
        class="pointer-events-none absolute -translate-y-full text-tab leading-none font-medium text-ink-2"
        :style="{
          left: `${hovered.x}px`,
          top: `${hovered.y - NUMBER_GAP}px`,
        }"
        data-testid="measure-hover-number"
        >{{ hovered.label }}</span
      >
      <template v-if="loop">
        <div
          v-for="(row, i) in loop.rows"
          :key="`b${i}`"
          class="absolute h-0.5 bg-accent"
          :style="{
            left: `${row.x}px`,
            top: `${row.top - 14}px`,
            width: `${row.w}px`,
          }"
        >
          <span
            v-if="i === 0"
            ref="loopLabel"
            :class="[
              'absolute flex items-center gap-1 whitespace-nowrap text-accent',
              phone
                ? '-top-2 bg-card px-1.5 text-[13px] leading-[18px] font-semibold'
                : '-top-2.5 rounded-sm bg-accent-soft-solid px-2.5 text-label leading-[22px] font-bold',
            ]"
            :style="{ left: `${labelFrom}px` }"
            ><span data-testid="loop-label">{{ loop.label }}</span>
            <!-- over the loop's end handle, which a short loop brings close -->
            <button
              v-if="state.loop"
              type="button"
              data-sheet-handle
              aria-label="Remove the loop"
              title="Remove the loop"
              class="relative z-10 -mr-1 grid size-[18px] cursor-pointer place-items-center rounded-xs before:absolute before:-inset-1 pointer-coarse:before:-inset-[13px] pointer-fine:hover:bg-accent pointer-fine:hover:text-on-accent"
              @pointerdown.stop
              @click="session?.setLoop(null)"
            >
              <Icon name="x" :size="phone ? 14 : 12" />
            </button>
          </span>
        </div>
        <!-- the loop's ends: handles over the bracket's end caps -->
        <div
          v-for="handle in loopEnds"
          :key="handle.end"
          role="slider"
          data-sheet-handle
          tabindex="0"
          :aria-label="`Loop ${handle.end === 'from' ? 'start' : 'end'}, measure ${label(handle.bar)}`"
          :aria-valuemin="1"
          :aria-valuemax="measures().length"
          :aria-valuenow="handle.bar"
          :aria-valuetext="`Measure ${label(handle.bar)}`"
          :data-grabbed="grabbed === handle.end || undefined"
          :class="[
            'group absolute flex h-8 w-6 -translate-1/2 cursor-ew-resize touch-none items-center justify-center rounded-xs pointer-coarse:size-11',
            !state.loop && 'pointer-events-none',
          ]"
          :data-testid="`loop-${handle.end}`"
          :style="{ left: `${handle.x}px`, top: `${handle.y}px` }"
          @pointerdown="grab($event, handle.end)"
          @keydown="nudge($event, handle.end)"
        >
          <span
            class="h-4 w-1 rounded-[2px] bg-accent ring-card transition-[width,height] duration-100 group-data-grabbed:h-6 group-data-grabbed:w-1.5 group-data-grabbed:ring-2 pointer-fine:group-hover:h-6 pointer-fine:group-hover:w-1.5 pointer-fine:group-hover:ring-2"
          />
        </div>
      </template>
      <!-- the note a dragged playhead snaps to -->
      <span
        v-if="playhead && dragX !== undefined"
        class="pointer-events-none absolute top-0 left-0 w-0.5 -translate-x-1/2 bg-accent/32"
        :style="{
          transform: `translate(${playhead.x}px, ${playhead.y}px)`,
          height: `${playhead.h}px`,
        }"
      />
      <!-- the playhead, in a grab area wider than its line -->
      <div
        v-if="playhead"
        role="slider"
        data-sheet-handle
        tabindex="0"
        :aria-label="`Playhead, measure ${current?.label}`"
        :aria-valuemin="1"
        :aria-valuemax="measures().length"
        :aria-valuenow="current?.index"
        :aria-valuetext="`Measure ${current?.label}`"
        :data-grabbed="grabbed === 'playhead' || undefined"
        class="group absolute top-0 left-0 -ml-3 w-6 cursor-grab touch-none rounded-xs data-grabbed:cursor-grabbing pointer-coarse:-ml-[22px] pointer-coarse:w-11"
        data-testid="playhead"
        :style="{
          transform: `translate(${dragX ?? playhead.x}px, ${playhead.y}px)`,
          height: `${playhead.h}px`,
        }"
        @pointerdown="grab($event, 'playhead')"
        @keydown="nudge($event, 'playhead')"
      >
        <!-- hovered, the grab area shows as a wash 8px past the line -->
        <span
          class="absolute inset-x-0 -inset-y-2 hidden rounded-sm bg-accent/12 group-data-grabbed:hidden! pointer-fine:group-hover:block"
        />
        <span
          class="absolute inset-y-0 left-1/2 w-0.5 -translate-x-1/2 bg-accent group-data-grabbed:w-[3px]"
        >
          <span
            class="absolute -top-1 left-1/2 size-2 -translate-x-1/2 rounded-full bg-accent ring-card transition-[width,height,top] duration-100 group-data-grabbed:-top-[7px] group-data-grabbed:size-3.5 group-data-grabbed:ring-2 pointer-fine:group-hover:-top-[7px] pointer-fine:group-hover:size-3.5 pointer-fine:group-hover:ring-2"
          />
        </span>
        <!-- hovered: what the handle does; grabbed: where it is -->
        <span
          ref="hint"
          :class="[
            'pointer-events-none absolute top-5 flex h-7 items-center rounded-control border border-hair bg-card px-2.5 text-label font-semibold whitespace-nowrap text-ink shadow-rest',
            grabbed !== 'playhead' &&
              'invisible pointer-fine:group-hover:visible',
          ]"
          :style="{ left: `calc(50% + ${hintFrom}px)` }"
          data-testid="playhead-hint"
          >{{ hintText }}</span
        >
      </div>
      <!-- a long-press on touch: a ring under the finger (the page shows
           the loop it makes in a pill) -->
      <template v-if="touchAt">
        <span
          class="pointer-events-none absolute size-11 -translate-1/2 rounded-full border border-accent bg-accent/32"
          :style="{ left: `${touchAt.x}px`, top: `${touchAt.y}px` }"
        />
      </template>
    </div>
  </div>
</template>

<style scoped>
.score-page :deep(svg) {
  display: block;
  width: 100%;
  height: auto;
  color: var(--page-ink);
  fill: currentColor;
}
.score-sheet .h-full > .score-page :deep(svg) {
  width: auto;
  height: 100%;
}
.score-page :deep(.staff > path) {
  /* over Verovio's own id-scoped rule that strokes in the note colour */
  stroke: var(--page-line) !important;
}
.score-page :deep(.mNum),
.score-page :deep(.mNum text),
.score-page :deep(.mNum tspan) {
  fill: var(--ink-2);
  font-family: var(--font-sans);
  font-style: normal;
  font-weight: 500;
}
.score-page :deep(g.staff) {
  transition: opacity 150ms;
}
.score-page :deep(.awaited),
.score-page :deep(.just-added) {
  color: var(--accent);
  fill: var(--accent);
}
.score-page :deep(.just-added path) {
  stroke: var(--accent);
}
/* select mode: the note or mark under the mouse in the accent at 60%; a
   dragged mark's copy where it was at 25% */
.score-page :deep(.hover-target) {
  color: var(--accent);
  fill: var(--accent);
  opacity: 0.6;
}
.score-page :deep(.hover-target path) {
  stroke: var(--accent);
}
.score-page :deep(.mark-source) {
  opacity: 0.25;
}
/* the dashed line from a dragged mark to its note: 4px dashes, 3px gaps */
.mark-lead {
  background: repeating-linear-gradient(
    to bottom,
    var(--accent) 0 4px,
    transparent 4px 7px
  );
}
/* edit mode: a symbol previewed before it is added, and notes played in
   while recording, in the accent at 55% */
.score-page :deep(.draft-note),
.score-page :deep(.previewed) {
  color: var(--accent);
  fill: var(--accent);
  opacity: 0.55;
}
.score-page :deep(.draft-note path),
.score-page :deep(.previewed path) {
  stroke: var(--accent);
}
/* the caret's slot: the accent at 10%, 16% where notation is dark (Match
   theme in dark mode); the selected range at 8%, 14% */
.caret-slot {
  background: color-mix(in srgb, var(--accent) 10%, transparent);
}
.range-wash {
  background: color-mix(in srgb, var(--accent) 8%, transparent);
}
@media (prefers-color-scheme: dark) {
  :global(:root[data-paper='match']:not([data-theme='light'])) .caret-slot {
    background: color-mix(in srgb, var(--accent) 16%, transparent);
  }
  :global(:root[data-paper='match']:not([data-theme='light'])) .range-wash {
    background: color-mix(in srgb, var(--accent) 14%, transparent);
  }
}
:global(:root[data-paper='match'][data-theme='dark']) .caret-slot {
  background: color-mix(in srgb, var(--accent) 16%, transparent);
}
:global(:root[data-paper='match'][data-theme='dark']) .range-wash {
  background: color-mix(in srgb, var(--accent) 14%, transparent);
}
</style>
