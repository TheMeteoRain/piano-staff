<script setup lang="ts">
// Practice, full screen and focus-first (DESIGN.md, Practice is immersive):
// the score fills the screen; the top bar and the player bar show on any
// sign of the learner (pointer move, key, tap on the music) for 3 s, each
// further sign restarting the 3 s, then leave while the music plays unless
// they are pinned or a tool is open; a tap never hides them. Space plays
// and pauses, L starts and stops the loop, the arrow keys step a bar,
// Ctrl/Cmd+P prints the whole score on paper-sized pages. A shortcut presses
// its control in the player bar as a click would, and a pill above the bar
// says what it did ("Measure 4", "Tempo 85%"). Playback pauses
// on the last bar with a card to play again. In both views, wait mode
// (switched on in the hands tool, where the platform has MIDI) stops at each
// note until the MIDI keyboard plays it; a keyboard that goes away
// mid-practice gets a notice (which can be dismissed, leaving a quiet "MIDI
// off" line) and wait mode pauses until it is back. Scrolled away from the
// playhead by hand, a "Follow playhead" chip brings it back, and on
// touch "Place playhead" puts it on the measure tapped next. The layout
// follows the shell's width: phone, tablet or desktop. The sheet can show
// the music on the pages Ctrl+P prints, down the screen (Page with page
// breaks) or as an open book (Two pages, where the sheet area is at least
// 1000×600), turned with the playhead while following and by PageDown and
// PageUp otherwise; the layout and the page breaks are remembered. The
// stage button (desktop and tablet), More's Move to row (phone) and the
// end-of-piece card's Mark as done move the piece between stages; reaching
// the end never moves it. A score of Shared that isn't in the Library opens
// here too: Add to library takes the place of those and of Edit, nothing is
// saved before it, and what was practised in the visit is kept after it. The
// title opens About this piece.
import {
  computed,
  nextTick,
  onBeforeUnmount,
  onMounted,
  ref,
  shallowRef,
  watch,
  watchEffect,
} from 'vue'
import { useRoute, useRouter } from 'vue-router'
import {
  collectionNames,
  barAt,
  loopLabel,
  loopWithin,
  beatWords,
  markedBeat,
  onPaper,
  PAPER_VIEW,
  STAGES,
  stageLabel,
  TEMPO_STEP,
  type Layout,
  type LoopBars,
  type MarkedBeat,
  type PieceStage,
  type SheetLayout,
} from '@piano-staff/core'
import { CalibrateSound, useSoundOutput } from '@/features/calibrate-sound'
import { collectionChoices, useCollections } from '@/features/collections'
import { stageChoices, useMoveStage } from '@/features/move-stage'
import { useAdapters } from '@/shared/adapters'
import { usePreference } from '@/shared/lib/preferences'
import { RAIL_WIDTH, useShellWidth } from '@/shared/lib/shell'
import { useWaitShown } from '@/shared/lib/wait-shown'
import { useOnPhone } from '@/shared/lib/on-phone'
import { PopoverSheet } from '@/shared/ui/bottom-sheet'
import { Button } from '@/shared/ui/button'
import { ChoiceMenu, ChoiceSheet } from '@/shared/ui/choice'
import { EmptyState } from '@/shared/ui/empty-state'
import { Icon, type IconName } from '@/shared/ui/icon'
import { InlineNotice } from '@/shared/ui/inline-notice'
import { ProgressTrack } from '@/shared/ui/progress-track'
import { SegmentedControl } from '@/shared/ui/segmented'
import { StatusPill } from '@/shared/ui/status-pill'
import { Stepper } from '@/shared/ui/stepper'
import { Switch } from '@/shared/ui/switch'
import { usePracticeSession } from '../model/practice-session'
import { useMidiKeyboard } from '@/shared/lib/midi-keyboard'
import {
  measurePages,
  pageScale,
  spreadOf,
  TWO_PAGES_AREA,
} from '@piano-staff/engine'
import AboutPiece from './AboutPiece.vue'
import PlayerBar, { type Control, type Tool } from './PlayerBar.vue'
import PracticeTopBar, { type PracticeView } from './PracticeTopBar.vue'
import PrintScore from './PrintScore.vue'
import FallingNotes from './FallingNotes.vue'
import { useAddShared } from '@/widgets/browse'
import { ScoreSheet } from '@/widgets/score-sheet'
import FollowChip from './FollowChip.vue'
import ShortcutPill from './ShortcutPill.vue'
import LeadInPill from './LeadInPill.vue'
import WaitPill from './WaitPill.vue'

const SIDEBAR_WIDTH = 1100
// how far the falling notes rise while the player bar shows, so the bar
// never covers the keyboard
const LIFT = { phone: 236, tablet: 116, desktop: 72 }
// the controls leave this long after the last sign of the learner
const CONTROLS_MS = 3000
// a shortcut's control stays pressed at least this long (a quick tap still
// shows), and what it did stays named this long after the last shortcut
const PRESS_MS = 120
const READOUT_MS = 1500

const route = useRoute()
const router = useRouter()
const { notation, countUsage } = useAdapters()
const {
  status,
  piece,
  guest,
  score,
  session,
  state,
  audioReady,
  lastLoop,
  open,
  openShared,
  keepAs,
  correct,
  save,
} = usePracticeSession(route.query.from?.toString())
/** what is open: the learner's piece, or one of Shared */
const named = computed(() => piece.value ?? guest.value?.piece)
const { add, adding, failed: addFailed } = useAddShared()
async function addToLibrary() {
  if (!guest.value) return
  const { piece: from, version } = guest.value
  const added = await add(from, version, () => {
    if (left) return
    void keepAs(undefined)
    void router.replace({ name: 'practice-shared', params: { score: version.id } })
  })
  if (!added || left) return
  more.value = false
  await keepAs(added)
  void router.replace({ name: 'practice-piece', params: { piece: added.id } })
}
let left = false
const about = ref(false)
const calibrating = ref(false)

const onPhone = useOnPhone()
const shellWidth = useShellWidth()
const mode = computed(() =>
  shellWidth.value < RAIL_WIDTH
    ? 'phone'
    : shellWidth.value < SIDEBAR_WIDTH
      ? 'tablet'
      : 'desktop',
)

const view = ref<PracticeView>('sheet')
watch(
  () => state.playing,
  (playing) => playing && countUsage('play-pressed', view.value),
)
// each tool counts once a visit to a score, however often it is changed
for (const [name, value] of Object.entries({
  loop: () => state.loop,
  tempo: () => state.tempo,
  hands: () => state.hands,
  metronome: () => state.metronome,
  sound: () => state.appSound,
  wait: () => state.wait,
}))
  watch(value, () => countUsage('tool-used', name), { once: true })
// the lead-in measure plays in the falling view only, after every pause
// when the learner chose so in Settings
const leadInAfterPause = usePreference('leadInAfterPause')
watch(
  [view, session, leadInAfterPause],
  () =>
    session.value?.setLeadIn(view.value === 'falling', leadInAfterPause.value),
  { immediate: true },
)
// an empty measure before every round of a loop, in both views
const loopLeadIn = usePreference('loopLeadIn')
watch(
  [session, loopLeadIn],
  () => session.value?.setLoopLeadIn(loopLeadIn.value),
  { immediate: true },
)
// the phone starts smaller, so a line holds a few bars (staff space about 7px)
const defaultZoom = shellWidth.value < RAIL_WIDTH ? 75 : 100
const zoom = ref(defaultZoom)
// not remembered: every score opens as Page
const sheetLayout = ref<SheetLayout>('page')
const pageBreaks = usePreference('pageBreaks')
const pinned = ref(false)
const tool = ref<Tool | null>(null)
const more = ref(false)

// --- wait mode: switched in the hands tool, paused while no keyboard is
// connected
/** keys played wrong in wait mode, lit until released */
const wrongKeys = ref<number[]>([])
const midi = useMidiKeyboard((event) => {
  if (event.type === 'off') {
    wrongKeys.value = wrongKeys.value.filter((p) => p !== event.pitch)
    session.value?.keyUp(event.pitch)
    return
  }
  if (session.value?.keyDown(event.pitch) === 'wrong')
    wrongKeys.value = [...wrongKeys.value, event.pitch]
})
watch([midi.connected, session], ([connected]) =>
  session.value?.setWaitPaused(!connected),
)
// the disconnect notice can be closed; a quiet line above the player bar
// keeps it findable until the keyboard is back
const noticeDismissed = ref(false)
watch(midi.disconnected, (gone) => {
  if (!gone) noticeDismissed.value = false
})

const sound = useSoundOutput(() => state.playing)
const soundNotice = computed(() => {
  const advice = sound.advice.value
  // music that stops brings the controls back; one notice at a time
  if (!advice || state.playing || (midi.disconnected.value && !noticeDismissed.value))
    return undefined
  if (!advice.changed)
    return {
      title: 'Is the playhead ahead of the sound?',
      body: 'Wireless headphones and TVs can play late. Tap along for about 20 seconds and the playhead waits for your sound.',
      action: 'Calibrate',
      act: calibrate,
    }
  return {
    title: advice.name
      ? `New sound output: ${advice.name}`
      : 'Your sound output seems to have changed',
    ...(advice.delayMs === undefined
      ? {
          body: advice.name
            ? 'Take the test, so the playhead matches it too.'
            : 'Calibrate again if the playhead no longer matches what you hear.',
          action: 'Calibrate',
          act: calibrate,
        }
      : {
          body: `Last time it was calibrated to ${advice.delayMs} ms.`,
          action: `Use ${advice.delayMs} ms`,
          act: sound.use,
        }),
  }
})

// --- engraving: every page, for the size of the score area and the zoom,
// never larger than a printed page (onPaper)
const pages = shallowRef<string[]>([])
const engravingShown = useWaitShown(
  () => status.value === 'loading' || pages.value.length === 0,
)
const barNumbers = usePreference('barNumbers')
const pageView = computed(
  () =>
    size.value &&
    onPaper({
      ...size.value,
      zoom: zoom.value / 100,
      barNumbers: barNumbers.value,
    }),
)
/** the room for the music, less the bars floating over it */
const size = ref<{ width: number; height: number }>()
/** the whole sheet area */
const area = ref<{ width: number; height: number }>()

// --- the layout: Two pages needs room and more than one printed page;
// without them the sheet shows Page with its breaks, and Two pages comes
// back when there is room again
const twoPagesRoom = computed(
  () =>
    !!area.value &&
    area.value.width >= TWO_PAGES_AREA.width &&
    area.value.height >= TWO_PAGES_AREA.height,
)
/** how many pages the piece prints on, once known */
const printedPages = ref<number>()
watch([score, barNumbers], () => (printedPages.value = undefined))
const onePage = computed(() => printedPages.value === 1)
const shownLayout = computed<SheetLayout>(() =>
  sheetLayout.value === 'two-pages' && (!twoPagesRoom.value || onePage.value)
    ? 'page'
    : sheetLayout.value,
)
const breaksShown = computed(
  () =>
    sheetLayout.value === 'two-pages' ||
    (shownLayout.value === 'page' && pageBreaks.value),
)
/** printed pages down the screen, in spreads, or the music flowing */
const paper = computed(() =>
  shownLayout.value === 'two-pages'
    ? 'spreads'
    : breaksShown.value
      ? 'pages'
      : undefined,
)
const layout = computed<Layout>(() =>
  shownLayout.value === 'continuous' ? 'continuous' : 'page',
)
function togglePageBreaks() {
  const on = !breaksShown.value
  sheetLayout.value = shownLayout.value
  pageBreaks.value = on
}
// printed pages are engraved once, as printed; zoom scales them
const engraveView = computed(() =>
  paper.value
    ? { ...PAPER_VIEW, barNumbers: barNumbers.value }
    : pageView.value,
)
const scale = computed(
  () =>
    (size.value ? pageScale(size.value, paper.value === 'spreads') : 1) *
    (zoom.value / defaultZoom),
)

let engraving = 0
// the sheet is busy (aria-busy) from a change of its size until the pages
// for it are engraved
const resizing = ref(false)
const engravingNow = ref(false)
/** the pages shown were engraved as printed; until a new layout's pages are
 * engraved, the sheet keeps drawing the pages it has as they were made */
const printed = ref(false)
const sheetPaper = computed(() =>
  printed.value ? (paper.value ?? 'pages') : undefined,
)
const roomToEngrave = computed(() => (size.value?.width ?? 0) >= 50)
// the piano's samples (about 19 MB) load once the sheet first shows (or
// can't be engraved): decoding them holds the main thread, and the sheet
// comes first
let sheetShown!: () => void
const firstSheet = new Promise<void>(
  // after the frame that paints it
  (resolve) => (sheetShown = () => requestAnimationFrame(() => setTimeout(resolve))),
)
watch(
  [score, () => JSON.stringify(engraveView.value), layout, roomToEngrave],
  async () => {
    if (!score.value || !roomToEngrave.value) return
    const id = ++engraving
    const asPrinted = !!paper.value
    engravingNow.value = true
    try {
      const next = await notation.pages(layout.value, engraveView.value!)
      if (id === engraving) {
        pages.value = next
        engravingNow.value = false
        sheetShown()
        printed.value = asPrinted
        if (asPrinted) printedPages.value = next.length
      }
      // where Two pages is offered, it needs to know whether the piece
      // fits on one page
      if (
        id === engraving &&
        !asPrinted &&
        twoPagesRoom.value &&
        printedPages.value === undefined
      ) {
        const paperPages = await notation.pages('page', {
          ...PAPER_VIEW,
          barNumbers: barNumbers.value,
        })
        if (id === engraving) printedPages.value = paperPages.length
      }
    } catch (error) {
      if (id === engraving) engravingNow.value = false
      sheetShown()
      console.warn('Could not engrave the score', error)
    }
  },
)
// printing (Ctrl/Cmd+P): every page engraved for paper
const printPages = shallowRef<string[]>([])
async function print() {
  if (!score.value) return
  printPages.value = await notation.pages('page', PAPER_VIEW)
  await nextTick()
  window.print()
}

let resizeTimer: ReturnType<typeof setTimeout> | undefined
function onResize(next: { width: number; height: number }) {
  clearTimeout(resizeTimer)
  resizing.value = false
  // hidden behind the falling notes
  if (next.width < 50) return
  // the top bar and player bar float over the page; leave them room
  const height = next.height - (mode.value === 'phone' ? 160 : 140)
  const last = size.value
  if (
    last &&
    Math.abs(last.width - next.width) < 2 &&
    Math.abs(last.height - height) < 2
  )
    return
  const apply = () => {
    resizing.value = false
    size.value = { width: next.width, height }
    area.value = next
  }
  if (size.value) {
    resizing.value = true
    resizeTimer = setTimeout(apply, 200)
  } else apply()
}

// --- what the bars show
const bar = computed(() =>
  score.value
    ? barAt(score.value.playback.measures, state.positionMs)
    : undefined,
)
const lastBar = computed(() => score.value?.playback.measures.at(-1)?.label)
const marked = computed(() =>
  score.value ? markedBeat(score.value.playback, state.positionMs) : undefined,
)

// --- Two pages: the spread shown follows the playhead while following;
// otherwise the learner turns it
const barPages = computed(() => measurePages(pages.value))
const playheadSpread = computed(() =>
  spreadOf(barPages.value.get(bar.value?.id ?? '') ?? 0),
)
const spread = ref(0)
watchEffect(() => {
  if (paper.value === 'spreads' && state.follow)
    spread.value = playheadSpread.value
})
function turn(step: number) {
  const next = Math.max(
    0,
    Math.min(Math.ceil(pages.value.length / 2) - 1, spread.value + step),
  )
  if (next === spread.value) return
  session.value?.stopFollowing()
  spread.value = next
}

const progress = computed(() =>
  score.value && score.value.playback.durationMs > 0
    ? Math.min(1, state.positionMs / score.value.playback.durationMs)
    : 0,
)

// the bars the loop takes when switched on: the last loop, or until the
// learner picks bars, four bars from the playhead
const draft = ref<LoopBars>({ from: 1, to: 4 })
// a loop being drawn on the music
const drawing = shallowRef<LoopBars | null>()
// a loop drawn after a long-press, named in a status pill
const touchLoop = ref<string>()
// which way the playhead is, for the follow chip's chevron
const playheadSide = ref<'up' | 'down' | 'left' | 'right'>()
let picked = false
watch(lastLoop, (loop) => {
  if (!loop) return
  draft.value = loop
  picked = true
})
// a corrected or updated score can be shorter
watch(score, (now) => {
  const bars = now?.playback.measures.length
  if (bars) draft.value = loopWithin(draft.value, bars) ?? { from: 1, to: Math.min(bars, 4) }
})
watch(
  () => bar.value?.index,
  (from) => {
    if (!from || state.loop || picked || !score.value) return
    draft.value = {
      from,
      to: Math.min(score.value.playback.measures.length, from + 3),
    }
  },
)
function pick(bars: LoopBars) {
  draft.value = bars
  picked = true
}
function toggleLoop() {
  session.value?.setLoop(state.loop ? null : draft.value)
}
watch(
  () => state.loop,
  (loop) => {
    if (loop) draft.value = { ...loop }
  },
)

// --- controls: shown, then gone while playing unless pinned or a tool is open
const shown = ref(true)
let hideTimer: ReturnType<typeof setTimeout> | undefined
function reveal() {
  shown.value = true
  clearTimeout(hideTimer)
  hideTimer = setTimeout(() => {
    if (state.playing && !pinned.value && !tool.value && !more.value)
      shown.value = false
  }, CONTROLS_MS)
}
watch(
  () => state.playing,
  (playing) => (playing ? reveal() : (shown.value = true)),
)
watch(pinned, (p) => p && (shown.value = true))
// a tool closed: the 3 s start again from here
watch(tool, (open) => open || reveal())
function onMusicTap(e: PointerEvent) {
  if (e.pointerType !== 'mouse') reveal()
}

// --- shortcuts: the control they act on shows the press while the key is
// down; the pill names the result, replaced by the next shortcut
const pressed = ref<Control>()
let pressedAt = 0
let pressTimer: ReturnType<typeof setTimeout> | undefined
// `on` until it fades; kept until then, so its row stays while it fades
const readout = ref<Readout & { silent: boolean; on: boolean }>()
let readoutTimer: ReturnType<typeof setTimeout> | undefined
const atBar = () => ({ text: `Measure ${bar.value?.label}` })
// the pill draws the tempo's beat unit after the text ("Tempo 95% · ♩. =
// 48"); screen readers hear `said` ("… 48 dotted quarter notes per minute")
interface Readout {
  icon: IconName
  text: string
  beat?: Omit<MarkedBeat, 'clicks'>
  said?: string
}
const READOUT: Record<Control, () => Readout> = {
  play: () =>
    state.playing
      ? { icon: 'play', text: 'Playing' }
      : { icon: 'pause', text: 'Paused' },
  sound: () =>
    state.appSound
      ? { icon: 'volume-2', text: 'Sound on' }
      : { icon: 'volume-x', text: 'Sound off' },
  previous: () => ({ icon: 'skip-back', ...atBar() }),
  next: () => ({ icon: 'skip-forward', ...atBar() }),
  restart: () => ({
    icon: 'rotate-ccw',
    text: state.loop
      ? 'Back to the loop start'
      : `Back to measure ${bar.value?.label}`,
  }),
  tempo: () => {
    const text = `Tempo ${Math.round(state.tempo * 100)}%`
    const beat = marked.value && {
      quarters: marked.value.quarters,
      bpm: Math.round(marked.value.bpm * state.tempo),
    }
    return {
      icon: 'gauge',
      text,
      beat,
      said: beat && `${text}, ${beatWords(beat)}`,
    }
  },
  loop: () => ({
    icon: 'repeat',
    text:
      state.loop && score.value
        ? `Loop ${loopLabel(score.value.playback, state.loop)}`
        : 'Loop off',
  }),
}
// controls that move the playhead, which the focused timeline announces
const MOVES: Control[] = ['previous', 'next', 'restart']
function acknowledge(control: Control, target: HTMLElement) {
  pressed.value = control
  pressedAt = performance.now()
  clearTimeout(pressTimer)
  // a focused control announces its own change; the pill stays quiet then
  const focused = target.closest<HTMLElement>('[data-control]')?.dataset.control
  readout.value = {
    ...READOUT[control](),
    silent:
      focused === control ||
      (focused === 'position' && MOVES.includes(control)),
    on: true,
  }
  clearTimeout(readoutTimer)
  readoutTimer = setTimeout(() => (readout.value!.on = false), READOUT_MS)
}
function release() {
  clearTimeout(pressTimer)
  pressTimer = setTimeout(
    () => (pressed.value = undefined),
    Math.max(0, PRESS_MS - (performance.now() - pressedAt)),
  )
}

/** Opens the editor at the measure the playhead is on. */
function editHere() {
  if (!piece.value) return
  void router.push({
    name: 'edit-piece',
    params: { piece: piece.value.id },
    query: { measure: bar.value?.label ?? '1' },
  })
}

function onKey(e: KeyboardEvent) {
  if ((e.metaKey || e.ctrlKey) && !e.altKey && e.key.toLowerCase() === 'p') {
    e.preventDefault()
    void print()
    return
  }
  if (e.metaKey || e.ctrlKey || e.altKey) return
  const target = e.target as HTMLElement
  if (
    (e.key === 'PageDown' || e.key === 'PageUp') &&
    paper.value === 'spreads' &&
    !target.closest('input, textarea, [contenteditable], [role="dialog"]')
  ) {
    e.preventDefault()
    turn(e.key === 'PageDown' ? 1 : -1)
    return
  }
  // typing, menus and an open tool popover or sheet keep their keys; the handles
  // on the music keep only the arrows, which move them once focused
  if (
    target.closest(
      'input:not([type="range"]), textarea, [contenteditable], [role="dialog"], [role="menu"]',
    ) ||
    (e.key.startsWith('Arrow') && target.closest('[data-sheet-handle]'))
  )
    return
  if (e.key.toLowerCase() === 'e') {
    e.preventDefault()
    return editHere()
  }
  const s = session.value
  if (!s) return
  const key = e.key.length === 1 ? e.key.toLowerCase() : e.key
  const shortcut = (
    {
      ' ': ['play', () => s.toggle()],
      s: ['sound', () => s.setAppSound(!state.appSound)],
      l: ['loop', toggleLoop],
      r: ['restart', () => s.restart()],
      ArrowLeft: ['previous', () => s.previous()],
      ArrowRight: ['next', () => s.next()],
      ArrowUp: ['tempo', () => s.setTempo(state.tempo + TEMPO_STEP)],
      ArrowDown: ['tempo', () => s.setTempo(state.tempo - TEMPO_STEP)],
    } as Record<string, [Control, () => void]>
  )[key]
  if (!shortcut) return
  // the shortcut wins over the focused control (a button, the timeline,
  // the view switch), which never sees the key
  e.preventDefault()
  e.stopPropagation()
  const [control, action] = shortcut
  // play waits for the piano samples
  if (control !== 'play' || audioReady.value) {
    action()
    acknowledge(control, target)
  }
  reveal()
}

// a focused button acts on Space's keyup too; the shortcut has already run
function onKeyUp(e: KeyboardEvent) {
  if (pressed.value) release()
  const target = e.target as HTMLElement
  if (
    e.key === ' ' &&
    target.closest('button') &&
    !target.closest('[role="dialog"]')
  )
    e.preventDefault()
}

// only the learner moves a piece: the stage button, More's Move to row, the
// end card's Mark as done
const { moveTo } = useMoveStage(([p]) => void (piece.value = p))
function moveStage(to: PieceStage) {
  if (piece.value) void moveTo([piece.value], to)
}
const stages = computed(() => stageChoices(piece.value?.stage, moveStage))
const collections = useCollections()
const collectionItems = computed(() =>
  piece.value
    ? collectionChoices(collections.list.value, [piece.value], collections.toggle)
    : [],
)
/** the phone's More rows that open a list of choices */
const moreRows = computed(() =>
  piece.value
    ? [
        {
          icon: 'folder-input' as const,
          title: 'Move to',
          value: `${stageLabel(piece.value.stage)} · ${STAGES.find((s) => s.value === piece.value!.stage)!.hint}`,
          items: stages.value,
          boxes: false,
        },
        {
          icon: 'bookmark' as const,
          title: 'Add to collection',
          value:
            collectionNames(collections.list.value, piece.value.id).join(', ') ||
            'Not in a collection',
          items: collectionItems.value,
          boxes: true,
        },
      ]
    : [],
)
/** the row whose sheet is open, by its title */
const sheet = ref<string>()
function openSheet(title: string) {
  more.value = false
  sheet.value = title
}

/** Opens the sound's calibration, with the music stopped. */
function calibrate() {
  // the heads-up has done its work
  if (sound.advice.value && !sound.advice.value.changed) sound.close()
  more.value = false
  if (state.playing) session.value?.pause()
  calibrating.value = true
}

function back() {
  // a score of Shared goes back to the list it was opened from
  if (route.name !== 'practice-shared') void router.push({ name: 'library' })
  else if (window.history.state?.back) router.back()
  else void router.push({ name: 'shared' })
}
function playAgain() {
  session.value?.play()
}

onMounted(() => {
  if (route.name === 'practice-shared') void openShared(String(route.params.score), firstSheet)
  else void open(String(route.params.piece), firstSheet)
  // capture: before the focused control's own handler
  window.addEventListener('keydown', onKey, true)
  window.addEventListener('keyup', onKeyUp, true)
  window.addEventListener('pointermove', reveal, { passive: true })
  // a key let go in another window never comes up here
  window.addEventListener('blur', release)
  reveal()
})
onBeforeUnmount(() => {
  left = true
  clearTimeout(hideTimer)
  clearTimeout(resizeTimer)
  clearTimeout(pressTimer)
  clearTimeout(readoutTimer)
  window.removeEventListener('blur', release)
  window.removeEventListener('keydown', onKey, true)
  window.removeEventListener('keyup', onKeyUp, true)
  window.removeEventListener('pointermove', reveal)
})

const LAYOUTS = [
  { value: 'page', label: 'Page', icon: 'file-text' as const },
  { value: 'continuous', label: 'Continuous', icon: 'align-justify' as const },
]
const layoutModel = computed({
  get: () => shownLayout.value,
  set: (v: string) => (sheetLayout.value = v as SheetLayout),
})
// which way the playhead is: in Two pages, the spread it is on
const followSide = computed(() =>
  paper.value !== 'spreads'
    ? playheadSide.value
    : playheadSpread.value > spread.value
      ? 'right'
      : playheadSpread.value < spread.value
        ? 'left'
        : undefined,
)
const coarse = matchMedia('(pointer: coarse)').matches
// shown while the learner has scrolled the music away from following the
// playhead (sheet view); with the music stopped, once the playhead is out of
// view
const followChip = computed(
  () =>
    !state.follow &&
    (state.playing || !!followSide.value || placing.value) &&
    view.value === 'sheet',
)
// Place playhead: the next tap on the music puts the playhead there, which
// follows it again
const placing = ref(false)
watch([() => state.follow, view], () => (placing.value = false))
// a pill under the shortcut pill comes back after it has faded
const UNDER_READOUT = 'transition-opacity delay-150 duration-150'
const midiOff = computed(
  () => shown.value && midi.disconnected.value && noticeDismissed.value,
)
// the sheet's countdown and wait pill sit above the bar while the controls
// show
const leadInPill = computed(
  () => shown.value && state.leadInMs > 0 && view.value === 'sheet',
)
const waitPill = computed(
  () => shown.value && !!state.waiting && view.value === 'sheet',
)
</script>

<template>
  <div class="absolute inset-0 overflow-hidden" data-testid="practice">
    <EmptyState
      v-if="status === 'missing' || status === 'failed'"
      :icon="status === 'missing' ? 'search-x' : 'triangle-alert'"
      :title="
        status === 'missing'
          ? route.name === 'practice-shared'
            ? 'This score isn’t in Shared'
            : 'This score isn’t in your library'
          : 'This score couldn’t be opened'
      "
      :body="
        status === 'missing'
          ? 'It may have been removed. Your other scores are in the Library.'
          : route.name === 'practice-shared'
            ? 'Check your connection and open it again.'
            : 'Nothing in your library was changed. Try opening it again, or choose another score.'
      "
      :action="route.name === 'practice-shared' ? 'Back' : 'Back to Library'"
      class="mt-24"
      @action="back"
    />

    <template v-else>
      <!-- the score: a paper card inset on desktop and tablet, full bleed on
           the phone; printed pages lie on the ground in the same area -->
      <div
        v-show="view === 'sheet'"
        :class="[
          'paper absolute overflow-hidden',
          !paper && 'bg-card',
          mode === 'phone'
            ? 'inset-0'
            : mode === 'tablet'
              ? 'inset-x-4 top-4 bottom-4 rounded-card'
              : 'inset-x-6 top-5 bottom-5 rounded-card',
          !paper && mode !== 'phone' && 'shadow-rest',
        ]"
        @pointerup="onMusicTap"
      >
        <ScoreSheet
          v-if="score && session"
          :session="session"
          :pages="pages"
          :page-width="pageView?.width"
          :phone="mode === 'phone'"
          :layout="layout"
          :paper="sheetPaper"
          :page-scale="scale"
          :spread="spread"
          :score="score"
          :state="state"
          :tool-open="!!tool"
          :placing="placing"
          :aria-busy="resizing || engravingNow"
          :class="[
            mode === 'phone'
              ? // clear of the top bar, the first line's loop label too
                'pt-[calc(max(8px,env(safe-area-inset-top))+64px)]'
              : 'pt-12',
            layout === 'page' && (mode === 'phone' ? 'pb-56' : 'pb-24'),
          ]"
          @scrolled="session?.stopFollowing()"
          @drawing="drawing = $event"
          @side="playheadSide = $event"
          @touch-loop="touchLoop = $event"
          @resize="onResize"
          @turn="turn"
        />
        <div
          v-if="engravingShown"
          class="absolute inset-0 flex flex-col items-center justify-center gap-3"
          data-testid="engraving"
        >
          <span
            role="status"
            class="inline-flex h-10 items-center gap-2 rounded-control border border-hair bg-card px-3.5 text-meta font-semibold text-ink-2 shadow-rest"
          >
            <Icon
              name="loader-circle"
              :size="16"
              class="animate-spin text-accent"
            />
            Engraving the score…
          </span>
          <ProgressTrack label="Engraving the score" class="w-[120px]" />
        </div>
      </div>

      <!-- falling notes: the lane and keyboard, lifted above the player bar
           while the controls show -->
      <div
        v-if="view === 'falling' && score"
        :class="[
          'absolute overflow-hidden bg-card transition-transform duration-200 ease-[cubic-bezier(.2,.8,.2,1)]',
          mode === 'phone'
            ? 'inset-0 pt-[env(safe-area-inset-top)]'
            : mode === 'tablet'
              ? 'inset-x-4 top-4 bottom-4 rounded-card shadow-rest'
              : 'inset-x-6 top-5 bottom-5 rounded-card shadow-rest',
        ]"
        :style="{ transform: shown ? `translateY(-${LIFT[mode]}px)` : '' }"
        @pointerup="onMusicTap"
      >
        <FallingNotes
          :score="score"
          :state="state"
          :zoom="zoom"
          :mode="mode"
          :lift="shown ? LIFT[mode] : 0"
          :wrong="wrongKeys"
        />
        <p
          v-if="!state.playing && state.positionMs === 0 && !state.leadInMs"
          class="absolute top-1/2 left-1/2 flex h-11 -translate-x-1/2 items-center gap-2 rounded-control border border-hair bg-card px-4 text-body font-medium whitespace-nowrap text-ink shadow-raised"
        >
          <template v-if="coarse">Tap Play to start</template>
          <template v-else
            >Press
            <kbd
              class="inline-flex h-[22px] items-center rounded-xs border border-hair-strong bg-thumb px-[5px] text-tab font-semibold text-ink-2"
              >Space</kbd
            >
            or click Play to start</template
          >
        </p>
      </div>

      <!-- sheet only: a hint, or the looping pill -->
      <Transition
        enter-from-class="opacity-0"
        leave-to-class="opacity-0"
        enter-active-class="transition-opacity duration-200"
        leave-active-class="transition-opacity duration-200"
      >
        <div
          v-if="!shown && score && view === 'sheet'"
          class="absolute inset-x-0 bottom-[calc(28px+env(safe-area-inset-bottom))] flex flex-col items-center gap-2.5 px-4"
        >
          <FollowChip
            v-if="followChip"
            v-model:placing="placing"
            :place="coarse"
            :side="followSide"
            class="self-end"
            @press="session?.startFollowing()"
          />
          <StatusPill
            v-if="touchLoop"
            icon="repeat"
            accent
            :label="touchLoop"
            class="h-[34px]!"
            data-testid="long-press-pill"
          />
          <LeadInPill
            v-else-if="state.leadInMs > 0"
            :score="score.playback"
            :state="state"
            class="h-8! px-3!"
          />
          <WaitPill v-else-if="state.waiting" :stop="state.waiting" />
          <StatusPill
            v-else-if="state.loop"
            icon="repeat"
            accent
            :label="`Looping measures ${loopLabel(score.playback, state.loop)}`"
            data-testid="looping"
          >
            <span
              v-if="!coarse"
              class="ml-1 inline-flex items-center gap-1.5 font-normal text-ink-2"
              ><kbd
                class="rounded-xs border border-hair-strong px-1 text-tab font-semibold"
                >L</kbd
              >
              stops the loop</span
            >
          </StatusPill>
          <span
            v-else
            class="inline-flex h-[30px] items-center gap-1.5 rounded-control border border-hair bg-card px-2.5 text-meta text-ink-2 shadow-rest"
          >
            <template v-if="coarse">Tap the music for controls</template>
            <template v-else
              >Move the mouse or press any key for controls ·
              <kbd
                class="rounded-xs border border-hair-strong px-1 text-tab font-semibold"
                >Space</kbd
              >
              plays</template
            >
          </span>
        </div>
      </Transition>

      <!-- what the last shortcut did, for screen readers (the pill is seen) -->
      <p role="status" class="sr-only" data-testid="shortcut-status">
        {{
          readout?.on && !readout.silent ? (readout.said ?? readout.text) : ''
        }}
      </p>

      <!-- the 2px progress hairline along the bottom edge -->
      <div
        role="progressbar"
        aria-label="Position in the score"
        :aria-valuemin="1"
        :aria-valuemax="score?.playback.measures.length"
        :aria-valuenow="bar?.index"
        :aria-valuetext="bar && `Measure ${bar.label} of ${lastBar}`"
        class="absolute inset-x-0 bottom-0 h-0.5 bg-track"
        data-testid="progress"
      >
        <div
          class="h-full bg-accent"
          :style="{ width: `${progress * 100}%` }"
        />
      </div>

      <Transition
        enter-from-class="opacity-0 -translate-y-2"
        leave-to-class="opacity-0 -translate-y-2"
        enter-active-class="transition-[opacity,translate] duration-200 ease-[cubic-bezier(.2,.8,.2,1)]"
        leave-active-class="transition-[opacity,translate] duration-200"
      >
        <PracticeTopBar
          v-if="shown && named"
          :stage="piece && stageLabel(piece.stage)"
          :stages="stages"
          :collections="collectionItems"
          v-model:view="view"
          v-model:zoom="zoom"
          v-model:layout="layoutModel"
          v-model:pinned="pinned"
          v-model:menu-open="more"
          :title="named.title"
          :composer="named.composer"
          :adding="!!adding"
          :add-failed="!!addFailed"
          :bar="bar?.label ?? '1'"
          :last-bar="lastBar ?? '…'"
          :mode="mode"
          :two-pages="twoPagesRoom"
          :one-page="onePage"
          :page-breaks="breaksShown"
          :class="[
            'absolute',
            mode === 'phone'
              ? 'inset-x-2 top-[max(8px,env(safe-area-inset-top))]'
              : 'inset-x-4 top-3',
          ]"
          @back="back"
          @page-breaks="togglePageBreaks"
          @edit="editHere"
          @add="addToLibrary"
          :calibratable="audioReady"
          @calibrate="calibrate"
          @about="about = true"
        >
          <template #more>
            <PopoverSheet v-model:open="more" title="More" align="end">
              <template #trigger>
                <Button kind="icon-plain" size="touch" icon="ellipsis" label="More" />
              </template>
              <div class="flex flex-col">
                <div class="flex items-center justify-between py-3">
                  <span class="text-body font-medium">Zoom</span>
                  <Stepper
                    v-model="zoom"
                    :min="50"
                    :max="200"
                    :step="10"
                    :format="(z: number) => `${z}%`"
                    aria-label="Zoom"
                  />
                </div>
                <div class="flex items-center justify-between py-3">
                  <span class="text-body font-medium">Layout</span>
                  <SegmentedControl v-model="layoutModel" :items="LAYOUTS" />
                </div>
                <!-- off and dimmed in Continuous, which has no pages -->
                <label class="flex items-center justify-between gap-3 py-3">
                  <span
                    :class="['min-w-0', shownLayout === 'continuous' && 'opacity-40']"
                  >
                    <span class="block text-body font-semibold">Page breaks</span>
                    <span class="block text-meta text-ink-2"
                      >Shows the pages as they print</span
                    >
                  </span>
                  <Switch
                    :model-value="breaksShown"
                    :disabled="shownLayout === 'continuous'"
                    aria-label="Page breaks"
                    @update:model-value="togglePageBreaks"
                  />
                </label>
                <Button
                  v-if="!piece"
                  kind="ghost"
                  size="touch"
                  icon="plus"
                  :label="addFailed ? 'It couldn’t be added. Try again' : 'Add to library'"
                  :loading="!!adding"
                  class="mt-2 w-full"
                  @press="addToLibrary"
                />
                <button
                  v-else
                  type="button"
                  class="-mx-1 flex items-center gap-3 rounded-control px-1 py-2.5 text-left active:bg-accent-soft"
                  @click="editHere"
                >
                  <span
                    class="grid size-9 shrink-0 place-items-center rounded-control bg-accent-soft text-accent"
                  >
                    <Icon name="pencil" :size="18" />
                  </span>
                  <span class="min-w-0 flex-1">
                    <span class="block text-body font-semibold">Edit this score</span>
                    <span class="block text-meta text-ink-2"
                      >Opens the editor at measure {{ bar?.label ?? '1' }}</span
                    >
                  </span>
                  <Icon name="chevron-right" :size="18" class="text-ink-2" />
                </button>
                <template v-if="piece">
                  <component
                    :is="onPhone ? 'div' : ChoiceMenu"
                    v-for="row in moreRows"
                    :key="row.title"
                    v-bind="
                      onPhone
                        ? { class: 'grid' }
                        : { items: row.items, title: row.title, boxes: row.boxes }
                    "
                  >
                    <button
                      type="button"
                      class="-mx-1 flex items-center gap-3 rounded-control px-1 py-2.5 text-left active:bg-accent-soft"
                      @click="onPhone && openSheet(row.title)"
                    >
                      <span
                        class="grid size-9 shrink-0 place-items-center rounded-control bg-accent-soft text-accent"
                      >
                        <Icon :name="row.icon" :size="18" />
                      </span>
                      <span class="min-w-0 flex-1">
                        <span class="block text-body font-semibold">{{ row.title }}</span>
                        <span class="block truncate text-meta text-ink-2">{{ row.value }}</span>
                      </span>
                      <Icon name="chevron-right" :size="18" class="text-ink-2" />
                    </button>
                  </component>
                </template>
                <button
                  type="button"
                  :disabled="!audioReady"
                  class="-mx-1 flex items-center gap-3 rounded-control px-1 py-2.5 text-left active:bg-accent-soft disabled:opacity-40"
                  @click="calibrate"
                >
                  <span
                    class="grid size-9 shrink-0 place-items-center rounded-control bg-accent-soft text-accent"
                  >
                    <Icon name="volume-2" :size="18" />
                  </span>
                  <span class="min-w-0 flex-1">
                    <span class="block text-body font-semibold">Calibrate sound</span>
                    <span class="block text-meta text-ink-2"
                      >Matches the playhead to what you hear</span
                    >
                  </span>
                  <Icon name="chevron-right" :size="18" class="text-ink-2" />
                </button>
                <Button
                  v-if="onPhone"
                  kind="ghost"
                  size="touch"
                  label="Done"
                  class="mt-3 w-full"
                  @press="more = false"
                />
              </div>
            </PopoverSheet>
          </template>
        </PracticeTopBar>
      </Transition>

      <div
        v-if="midi.disconnected.value && !noticeDismissed && shown"
        :class="[
          'absolute',
          mode === 'phone'
            ? 'inset-x-2 top-[calc(max(8px,env(safe-area-inset-top))+64px)]'
            : 'top-[84px] left-1/2 w-[580px] max-w-[calc(100%-32px)] -translate-x-1/2',
        ]"
      >
        <InlineNotice
          icon="piano"
          title="MIDI keyboard disconnected"
          body="Playback goes on. Wait mode pauses until the keyboard is back."
          action="Reconnect"
          dismissible
          @action="midi.check()"
          @dismiss="noticeDismissed = true"
        />
      </div>

      <div
        v-if="soundNotice && shown"
        :class="[
          'absolute',
          mode === 'phone'
            ? 'inset-x-2 top-[calc(max(8px,env(safe-area-inset-top))+64px)]'
            : 'top-[84px] left-1/2 w-[580px] max-w-[calc(100%-32px)] -translate-x-1/2',
        ]"
        data-testid="sound-notice"
      >
        <InlineNotice
          icon="volume-2"
          heads-up
          :title="soundNotice.title"
          :body="soundNotice.body"
          :action="soundNotice.action"
          dismissible
          @action="soundNotice.act()"
          @dismiss="sound.close()"
        />
      </div>

      <div
        v-if="state.ended && score"
        :class="[
          'absolute rounded-card border border-hair bg-card p-5 shadow-raised',
          mode === 'phone'
            ? 'inset-x-2 top-[calc(max(8px,env(safe-area-inset-top))+64px)]'
            : 'top-1/2 left-1/2 w-[460px] -translate-1/2',
        ]"
        role="status"
        data-testid="end-of-piece"
      >
        <h2 class="text-headline">End of the score</h2>
        <p class="mt-2 text-body text-ink-2">
          You played to the last measure.<template v-if="mode !== 'phone'">
            Start again from measure {{ score.playback.measures[0]!.label }}, or
            set a loop to keep working on a passage.</template
          >
        </p>
        <!-- an offer only: reaching the end never moves the piece to Done;
             while it shows, the phone gives Library its own row -->
        <div
          :class="[
            'mt-5 gap-2.5',
            mode !== 'phone'
              ? 'flex'
              : piece?.stage === 'done'
                ? 'flex [&>*]:flex-1'
                : 'grid grid-cols-2 [&>:last-child]:col-span-2',
          ]"
        >
          <Button
            kind="primary"
            :size="mode === 'phone' ? 'touch' : 'md'"
            label="Play again"
            @press="playAgain"
          />
          <Button
            v-if="!piece"
            kind="ghost"
            :size="mode === 'phone' ? 'touch' : 'md'"
            :label="addFailed ? 'Try again' : 'Add to library'"
            :loading="!!adding"
            @press="addToLibrary"
          />
          <Button
            v-else-if="piece.stage !== 'done'"
            kind="ghost"
            :size="mode === 'phone' ? 'touch' : 'md'"
            label="Mark as done"
            @press="moveStage('done')"
          />
          <Button
            kind="ghost"
            :size="mode === 'phone' ? 'touch' : 'md'"
            :label="!piece ? 'Back' : mode === 'phone' ? 'Library' : 'Back to Library'"
            @press="back"
          />
        </div>
      </div>

      <div
        :class="[
          'pointer-events-none absolute flex flex-col gap-2.5 *:pointer-events-auto',
          mode === 'phone'
            ? 'inset-x-2 bottom-[max(10px,env(safe-area-inset-bottom))]'
            : mode === 'tablet'
              ? 'inset-x-4 bottom-4'
              : 'bottom-3.5 left-1/2 w-[min(1036px,calc(100%-48px))] -translate-x-1/2',
        ]"
      >
        <!-- above the bar, rising with it: the follow chip in its own row at
             the trailing edge, 16px from the side; then the quiet MIDI line
             at the bar's leading edge and the wait mode pill centred -->
        <div
          v-if="shown && followChip"
          :class="['flex justify-end', mode === 'phone' && 'pe-2']"
        >
          <FollowChip
            v-model:placing="placing"
            :place="coarse"
            :side="followSide"
            @press="session?.startFollowing()"
          />
        </div>
        <div
          v-if="midiOff || leadInPill || waitPill || (shown && (touchLoop || readout))"
          :class="[
            'pointer-events-none grid grid-cols-[1fr_auto_1fr] items-end gap-2 *:pointer-events-auto',
            // the pills stand 12px above the bar
            (leadInPill || waitPill || touchLoop || readout) && 'mb-0.5',
          ]"
        >
          <div class="flex min-w-0">
            <p
              v-if="midiOff"
              class="inline-flex h-8 min-w-0 items-center gap-2 rounded-control border border-hair bg-card ps-3 pe-1.5 text-meta font-semibold whitespace-nowrap text-ink-2 shadow-rest pointer-coarse:h-11"
              role="status"
              data-testid="midi-off"
            >
              <Icon name="piano" :size="16" class="shrink-0" />
              <span class="truncate"
                >MIDI off<template v-if="state.wait">
                  · Wait mode paused</template
                ></span
              >
              <button
                type="button"
                class="ms-1.5 h-full rounded-sm px-1.5 text-accent pointer-fine:hover:underline"
                @click="midi.check()"
              >
                Reconnect
              </button>
            </p>
          </div>
          <!-- the shortcut pill takes the centre over the other pills, which
               come back once it has faded -->
          <div class="grid justify-items-center *:col-start-1 *:row-start-1">
            <StatusPill
              v-if="shown && touchLoop"
              icon="repeat"
              accent
              :label="touchLoop"
              :class="['h-[34px]!', readout?.on ? 'opacity-0' : UNDER_READOUT]"
              data-testid="long-press-pill"
            />
            <LeadInPill
              v-else-if="leadInPill && score"
              :score="score.playback"
              :state="state"
              :class="['h-8! px-3!', readout?.on ? 'opacity-0' : UNDER_READOUT]"
            />
            <WaitPill
              v-else-if="waitPill && state.waiting"
              :stop="state.waiting"
              :class="readout?.on ? 'opacity-0' : UNDER_READOUT"
            />
            <Transition
              enter-from-class="opacity-0 translate-y-1"
              leave-to-class="opacity-0"
              enter-active-class="transition-[opacity,translate] duration-150 ease-[cubic-bezier(.2,.8,.2,1)]"
              leave-active-class="transition-opacity duration-150 ease-in"
              @after-leave="readout?.on || (readout = undefined)"
            >
              <ShortcutPill
                v-if="readout?.on"
                :icon="readout.icon"
                :text="readout.text"
                :beat="readout.beat"
              />
            </Transition>
          </div>
          <span />
        </div>
        <Transition
          enter-from-class="opacity-0 translate-y-2"
          leave-to-class="opacity-0 translate-y-2"
          enter-active-class="transition-[opacity,translate] duration-200 ease-[cubic-bezier(.2,.8,.2,1)]"
          leave-active-class="transition-[opacity,translate] duration-200"
        >
          <PlayerBar
            v-if="shown && session && score"
            v-model:open="tool"
            :session="session"
            :state="state"
            :score="score"
            :mode="mode"
            :audio-ready="audioReady"
            :draft="draft"
            :marked="marked"
            :wait-offered="midi.supported"
            :drawing="drawing"
            :pressed="pressed"
            @draft="pick"
          />
        </Transition>
      </div>

      <AboutPiece
        v-model:open="about"
        :piece="piece"
        :guest="guest"
        :duration-ms="score?.playback.durationMs"
        :adding="!!adding"
        :add-failed="!!addFailed"
        :keep="save"
        @add="addToLibrary"
        @corrected="correct"
        @editor="editHere"
      />
      <CalibrateSound v-model:open="calibrating" :output="sound" />
      <ChoiceSheet
        v-for="row in moreRows"
        :key="row.title"
        :open="sheet === row.title"
        :title="row.title"
        :subtitle="piece?.title"
        :items="row.items"
        :boxes="row.boxes"
        @update:open="(open: boolean) => !open && (sheet = undefined)"
      />
    </template>
    <PrintScore :pages="printPages" />
  </div>
</template>
