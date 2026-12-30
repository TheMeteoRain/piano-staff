<script setup lang="ts">
// Practice on the phone, full screen and focus-first (DESIGN.md, Practice
// is immersive): the score fills the screen in the score WebView, which
// engraves, draws and plays it; the native top bar and player bar float
// over it on any sign of the learner (a tap on the music, a gesture on it, a
// tool closed) for 3 s, then leave while the music plays; a tap never hides
// them. The music takes the same touches as on the web phone: a double tap
// jumps to a measure, a long press draws a loop, the playhead and the loop's
// ends are dragged. One
// tool at a time opens as a bottom sheet. Scrolled away from the playhead by
// hand while it plays, a "Follow playhead" chip brings it back. Playback
// pauses on the last bar with a card to play again. Wait mode (switched on in
// the hands tool, where the phone has MIDI) stops at each note until the MIDI
// keyboard plays it; a keyboard that goes away mid-practice gets a notice
// (which can be dismissed, leaving a quiet "MIDI off" line) and wait mode
// pauses until it is back. More's Edit this score opens
// the editor at the measure played, and the score comes back as saved there.
// The title opens About this score. More's Move to row and
// the end card's Mark as done move the piece between stages; reaching the
// end never moves it. The layout (Page, with or without page breaks, or
// Continuous) starts as Page every time.
import {
  computed,
  nextTick,
  onBeforeUnmount,
  onMounted,
  onUnmounted,
  ref,
  watch,
  type Ref,
} from 'nativescript-vue'
import type { GridLayout } from '@nativescript/core'
import {
  barAt,
  collectionNames,
  guestOf,
  loopLabel,
  loopWithin,
  markedBeat,
  STAGES,
  stageLabel,
  type Layout,
  type LoopBars,
  type Piece,
  type PieceStage,
  type SheetGesture,
  type SheetLayout,
} from '@piano-staff/core'
import { CalibrateSound, useSoundOutput } from '@/features/calibrate-sound'
import { collectionChoices, useCollections } from '@/features/collections'
import { stageChoices, useMoveStage } from '@/features/move-stage'
import { useAddShared } from '@/widgets/browse'
import { useAdapters } from '@/shared/adapters'
import { launchNumber } from '@/shared/lib/launch-arguments'
import { useMidiKeyboard } from '@/shared/lib/midi-keyboard'
import { useWaitMode } from '@/shared/lib/wait-mode'
import { fullScreen, goBack, openPage, taskIn } from '@/shared/lib/navigation'
import { useNotationPaper } from '@/shared/lib/notation-paper'
import { usePreference } from '@/shared/lib/preferences'
import { BottomSheet } from '@/shared/ui/bottom-sheet'
import { Button } from '@/shared/ui/button'
import { ChoiceSheet } from '@/shared/ui/choice'
import { Icon } from '@/shared/ui/icon'
import { EmptyState } from '@/shared/ui/empty-state'
import { InlineNotice } from '@/shared/ui/inline-notice'
import { SegmentedControl } from '@/shared/ui/segmented'
import { StatusPill } from '@/shared/ui/status-pill'
import { Stepper } from '@/shared/ui/stepper'
import { Switch } from '@/shared/ui/switch'
import { usePracticeSession } from '../model/practice-session'
import { showScoreView } from '../model/score-view'
import AboutPiece from './AboutPiece.vue'
import LeadInPill from './LeadInPill.vue'
import PlayerPanel, { type Tool } from './PlayerPanel.vue'
import PracticeSettings from './PracticeSettings.vue'
import PracticeTopBar, { type PracticeView } from './PracticeTopBar.vue'
import FallingNotes from './FallingNotes.vue'
import FollowChip from './FollowChip.vue'
import ToolSheet from './ToolSheet.vue'
import WaitPill from './WaitPill.vue'

const props = defineProps<{
  pieceId: string
  /** the tab's frame the page opened in, for going back */
  frame: string
  /** the collection it was opened from */
  collectionId?: string
}>()

// the controls leave this long after the last sign of the learner; tests may
// keep them longer, as a tap of theirs takes seconds
const CONTROLS_MS = (launchNumber('controls') ?? 3) * 1000
// room the top bar and the player bar cover over the music, in points
const TOP = 72
const BOTTOM = 240
// how far the falling notes rise while the player bar shows, so the bar
// never covers the keyboard
const LIFT = 250

const {
  save,
  rest,
  correct,
  keepAs,
  guest,
  surface,
  status,
  piece,
  score,
  session,
  state,
  audioReady,
  lastLoop,
  open,
  gestured,
  playheadMoved,
} = usePracticeSession(props.collectionId)
const { themeDark, whitePaper } = useNotationPaper()
const barNumbers = usePreference('barNumbers')

const view = ref<PracticeView>('sheet')
// the lead-in measure plays in falling notes only, after every pause when
// the learner chose so in Settings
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

// --- wait mode: switched in the hands tool and the settings, paused while no keyboard is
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
const waitMode = useWaitMode()
watch([waitMode, session], () => session.value?.setWait(waitMode.value), {
  immediate: true,
})
watch(
  [midi.name, session],
  ([name]) => session.value?.setWaitPaused(!name),
  { immediate: true },
)
// the disconnect notice can be closed; a quiet line above the player bar
// keeps it findable until the keyboard is back
const noticeDismissed = ref(false)
watch(midi.disconnected, (gone) => {
  if (!gone) noticeDismissed.value = false
})

const DEFAULT_ZOOM = 75
const zoom = ref(DEFAULT_ZOOM)
// a phone has no room for Two pages: it shows as pages with their breaks
// not remembered: every score opens as Page
const sheetLayout = ref<SheetLayout>('page')
const pageBreaks = usePreference('pageBreaks')
const layout = computed<Layout>({
  get: () => (sheetLayout.value === 'continuous' ? 'continuous' : 'page'),
  set: (to) => (sheetLayout.value = to),
})
const breaksShown = computed(
  () =>
    sheetLayout.value === 'two-pages' ||
    (sheetLayout.value === 'page' && pageBreaks.value),
)
function togglePageBreaks() {
  if (layout.value === 'continuous') return
  const on = !breaksShown.value
  sheetLayout.value = 'page'
  pageBreaks.value = on
}
const tool = ref<Tool | null>(null)
const more = ref(false)

const options = () => ({
  layout: layout.value,
  paper: breaksShown.value,
  zoom: zoom.value / 100,
  defaultZoom: DEFAULT_ZOOM / 100,
  top: TOP,
  bottom: BOTTOM,
  dark: themeDark.value,
  whitePaper: whitePaper.value,
  barNumbers: barNumbers.value,
})
onMounted(() => void open(props.pieceId, options()))
watch([zoom, layout, breaksShown, themeDark, whitePaper, barNumbers], () => {
  if (score.value) void surface.setOptions(options())
})

const bar = computed(() =>
  score.value
    ? barAt(score.value.playback.measures, state.positionMs)
    : undefined,
)
const lastBar = computed(
  () => score.value?.playback.measures.at(-1)?.label ?? '…',
)
const marked = computed(() =>
  score.value ? markedBeat(score.value.playback, state.positionMs) : undefined,
)
const progress = computed(() =>
  score.value && score.value.playback.durationMs > 0
    ? Math.min(1, state.positionMs / score.value.playback.durationMs)
    : 0,
)

// the bars the loop takes when switched on: the last loop, or until the
// learner picks bars, four bars from the playhead
const draft = ref<LoopBars>({ from: 1, to: 4 })
let picked = false
watch(lastLoop, (loop) => {
  if (!loop) return
  draft.value = loop
  picked = true
})
// a corrected or updated score can be shorter
watch(score, (now) => {
  const bars = now?.playback.measures.length
  if (bars)
    draft.value = loopWithin(draft.value, bars) ?? { from: 1, to: Math.min(bars, 4) }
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
watch(
  () => state.loop,
  (loop) => {
    if (loop) draft.value = { ...loop }
  },
)

// --- controls: shown, then gone while playing unless a tool is open
const shown = ref(true)
let hideTimer: ReturnType<typeof setTimeout> | undefined
function reveal() {
  shown.value = true
  clearTimeout(hideTimer)
  hideTimer = setTimeout(() => {
    if (state.playing && !tool.value && !more.value) shown.value = false
  }, CONTROLS_MS)
}
watch(() => state.playing, reveal)
// a tool closed: the 3 s start again from here
watch([tool, more], ([open, moreOpen]) => open || moreOpen || reveal())
onUnmounted(() => clearTimeout(hideTimer))

// the playhead held on the timeline takes the music along
const held = ref(false)
watch(
  () => state.positionMs,
  (at) => held.value && surface.player.seek(at),
)

// what a long press is drawing, named in a status pill
const drawing = ref<string | null>(null)
function onGesture(e: { data: SheetGesture }) {
  reveal()
  if (e.data.kind === 'drawing') drawing.value = e.data.label
  else gestured(e.data)
}

const sheetOpen = computed({
  get: () => tool.value !== null,
  set: (open: boolean) => {
    if (!open) tool.value = null
  },
})
const LAYOUTS = [
  { value: 'page', label: 'Page', icon: 'file-text' as const },
  { value: 'continuous', label: 'Continuous', icon: 'align-justify' as const },
]

// --- the sound's delay: what the notice says once the music has stopped
const calibrating = ref(false)
const settings = ref(false)
/** the calibration was opened from the settings, and goes back to them */
const fromSettings = ref(false)
const sound = useSoundOutput(() => state.playing)
const soundNotice = computed(() => {
  const advice = sound.advice.value
  if (!advice || state.playing) return undefined
  return advice.changed
    ? {
        title: `New sound output: ${advice.name}`,
        body: 'Take the test, so the playhead matches it too.',
      }
    : {
        title: 'Is the playhead ahead of the sound?',
        body: 'Wireless headphones and TVs can play late. Take the test and the playhead waits for your sound.',
      }
})
/** Opens the sound's calibration, with the music stopped. */
function calibrate() {
  // the heads-up has done its work
  if (sound.advice.value && !sound.advice.value.changed) sound.close()
  if (state.playing) session.value?.pause()
  fromSettings.value = settings.value
  settings.value = false
  calibrating.value = true
}
/** Opens the settings of playing, with the music stopped. */
function openSettings() {
  if (state.playing) session.value?.pause()
  settings.value = true
}
function backToSettings() {
  calibrating.value = false
  // a sheet waits only for one that closed before it was asked to open
  void nextTick(() => (settings.value = true))
}

// where the playhead is while the learner has scrolled away from it
const side = ref('following')
const chipSide = computed(() =>
  ['up', 'down', 'left', 'right'].includes(side.value)
    ? (side.value as 'up' | 'down' | 'left' | 'right')
    : undefined,
)
// Place playhead: the next tap on the music puts the playhead there, which
// follows it again
const placing = ref(false)
watch(placing, (on) => surface.setPlacing(on))
watch([side, view], ([now], [was]) => {
  if (now === 'following' || now === was) placing.value = false
})
// with the music stopped, only once the playhead is out of view
const followChip = computed(
  () =>
    (state.playing
      ? side.value !== 'following'
      : !!chipSide.value || placing.value) &&
    view.value === 'sheet',
)
// scrolling the music away from the playhead is a sign of the learner: the
// controls show, with the chip above them
function onSide(e: { data: string }) {
  if (side.value === 'following' && e.data !== 'following') reveal()
  side.value = e.data
}

function followAgain() {
  surface.follow()
  reveal()
}

// only the learner moves a piece: More's Move to row, the end card's Mark
// as done
const { scores } = useAdapters()
const { moveTo } = useMoveStage(async () => {
  const id = piece.value?.id
  const now = id && (await scores.get(id))
  if (now) piece.value = now
})
function moveStage(to: PieceStage) {
  if (piece.value) void moveTo([piece.value], to)
}
const stages = computed(() => stageChoices(piece.value?.stage, moveStage))
const stageSheet = ref(false)
const stageLine = computed(() => {
  const stage = piece.value?.stage
  const found = STAGES.find((s) => s.value === stage)
  return stage && found ? `${stageLabel(stage)} · ${found.hint}` : ''
})

// More's Add to collection and About this score
const { list: collections, toggle: toggleIn } = useCollections()
const collectSheet = ref(false)
const inCollections = computed(() =>
  piece.value ? collectionNames(collections.value, piece.value.id) : [],
)
const collectionItems = computed(() =>
  piece.value
    ? collectionChoices(collections.value, [piece.value], toggleIn)
    : [],
)
const about = ref(false)
function openFromMore(sheet: Ref<boolean>) {
  more.value = false
  sheet.value = true
}
// a score of Shared: nothing is saved until it is in the Library
const inLibrary = computed(() => !!piece.value && !guestOf(piece.value.id))
const { add, adding, failed: addFailed } = useAddShared()
let left = false
async function addToLibrary() {
  if (!guest.value) return
  const added = await add(guest.value.piece, guest.value.version, () => {
    if (!left) void keepAs(undefined)
  })
  if (!added || left) return
  more.value = false
  await keepAs(added)
}
const correctPiece = (now: Piece, scoreChanged: boolean) =>
  void correct(now, scoreChanged, options())

/** Opens the editor at the measure the playhead is on. */
let editing = false
async function editHere() {
  if (!piece.value || editing) return
  editing = true
  more.value = false
  await rest()
  openPage('editor', props.frame, {
    props: { pieceId: piece.value.id, frame: props.frame, measure: bar.value?.label, fromPractice: true },
  })
}
/** Back from the editor: the score as saved there. */
async function edited() {
  midi.resume()
  const was = piece.value!
  const now = await scores.get(was.id)
  if (now && !left)
    await correct(now, now.edits !== was.edits, options(), true)
}
const aboutRow = {
  icon: 'file-music' as const,
  title: 'About this score',
  line: 'Composer, key, tempo and your practice',
  open: (): void => openFromMore(about),
}
const moreRows = computed(() => !inLibrary.value ? [aboutRow] : [
  {
    icon: 'pencil' as const,
    title: 'Edit this score',
    line: `Opens the editor at measure ${bar.value?.label ?? '1'}`,
    open: (): void => void editHere(),
  },
  {
    icon: 'folder-input' as const,
    title: 'Move to',
    line: stageLine.value,
    open: () => openFromMore(stageSheet),
  },
  {
    icon: 'bookmark' as const,
    title: 'Add to collection',
    line: inCollections.value.join(', ') || 'Not in a collection',
    open: () => openFromMore(collectSheet),
  },
  aboutRow,
])

const back = () => goBack(props.frame)
// the score WebView is taken out as the page leaves, before the page's own
// views are torn down
let takeOut: (() => void) | undefined
function onPlace(e: { object: object }) {
  takeOut ??= showScoreView(e.object as GridLayout, surface.attach, {
    musicTap: reveal,
    sheetGesture: onGesture,
    followSide: onSide,
    playheadMoved: (e: { data: number }) => playheadMoved(e.data),
  })
}
function leave() {
  left = true
  takeOut?.()
  takeOut = undefined
}
function onShown() {
  fullScreen.value = true
  taskIn.value = props.frame
  if (!editing) return
  editing = false
  void edited()
}
const onLeft = (e: { isBackNavigation: boolean }) => {
  taskIn.value = undefined
  if (e.isBackNavigation) leave()
}
onBeforeUnmount(leave)
</script>

<template>
  <Page
    actionBarHidden="true"
    androidStatusBarBackground="transparent"
    @navigatedTo="onShown"
    @navigatedFrom="onLeft"
  >
    <GridLayout rows="auto, *, auto" class="practice">
      <!-- the score page, engraved and played inside the WebView -->
      <GridLayout
        row="0"
        rowSpan="3"
        class="practice-score"
        @loaded="onPlace"
      />

      <!-- falling notes cover the score WebView, which keeps playing -->
      <GridLayout
        v-if="view === 'falling' && score"
        row="0"
        rowSpan="3"
        class="practice-falling"
      >
        <FallingNotes
          :score="score"
          :state="state"
          :position="() => surface.player.position()"
          :zoom="zoom"
          :wrong="wrongKeys"
          :translateY="shown ? -LIFT : 0"
          @tap="reveal"
        />
      </GridLayout>

      <Label
        v-if="
          view === 'falling' &&
          score &&
          shown &&
          !state.playing &&
          state.positionMs === 0 &&
          !state.leadInMs
        "
        row="1"
        text="Tap Play to start"
        class="practice-start"
      />

      <EmptyState
        v-if="status === 'missing' || status === 'failed'"
        row="1"
        :icon="status === 'missing' ? 'search-x' : 'triangle-alert'"
        :title="
          status === 'missing'
            ? guestOf(pieceId)
              ? 'This score isn’t in Shared'
              : 'This score isn’t in your library'
            : 'This score couldn’t be opened'
        "
        :body="
          status === 'missing'
            ? 'It may have been removed. Your other scores are in the Library.'
            : guestOf(pieceId)
              ? 'Check your connection and open it again.'
              : 'Nothing in your library was changed. Try opening it again, or choose another score.'
        "
        :action="guestOf(pieceId) ? 'Back' : 'Back to Library'"
        class="practice-empty"
        @action="back"
      />
      <Label
        v-else-if="status === 'loading'"
        row="1"
        text="Engraving the score…"
        class="practice-loading"
      />

      <PracticeTopBar
        v-if="shown && piece"
        v-model:view="view"
        row="0"
        :title="piece.title"
        :bar="bar?.label ?? '1'"
        :last-bar="lastBar"
        class="practice-top"
        @back="back"
        @about="about = true"
        @settings="openSettings"
        @more="more = true"
      />

      <InlineNotice
        v-if="midi.disconnected.value && !noticeDismissed && shown"
        row="1"
        icon="piano"
        title="MIDI keyboard disconnected"
        body="Playback goes on. Wait mode pauses until the keyboard is back."
        action="Reconnect"
        dismissible
        verticalAlignment="top"
        class="practice-notice"
        @action="midi.check()"
        @dismiss="noticeDismissed = true"
      />
      <InlineNotice
        v-else-if="soundNotice && shown && !state.ended"
        row="1"
        icon="volume-2"
        :title="soundNotice.title"
        :body="soundNotice.body"
        action="Calibrate"
        dismissible
        heads-up
        verticalAlignment="top"
        class="practice-notice"
        @action="calibrate"
        @dismiss="sound.close()"
      />

      <StackLayout
        v-if="state.ended && score"
        row="1"
        class="practice-end"
        verticalAlignment="top"
      >
        <Label text="End of the score" class="practice-end-title" />
        <Label
          text="You played to the last measure."
          class="practice-end-body"
        />
        <!-- an offer only: reaching the end never moves the piece to Done;
             while it or Add to library shows, Library or Back takes its own row -->
        <GridLayout
          v-if="!inLibrary || piece?.stage !== 'done'"
          columns="*, *"
          rows="auto, auto"
          class="practice-end-actions"
        >
          <Button
            col="0"
            kind="primary"
            label="Play again"
            class="practice-end-left"
            @press="session?.play()"
          />
          <Button
            v-if="!inLibrary"
            col="1"
            kind="ghost"
            :label="addFailed ? 'Try again' : 'Add to library'"
            :loading="!!adding"
            class="practice-end-right"
            @press="addToLibrary"
          />
          <Button
            v-else
            col="1"
            kind="ghost"
            label="Mark as done"
            class="practice-end-right"
            @press="moveStage('done')"
          />
          <Button
            row="1"
            colSpan="2"
            kind="ghost"
            :label="guestOf(pieceId) ? 'Back' : 'Library'"
            class="practice-end-row"
            @press="back"
          />
        </GridLayout>
        <GridLayout v-else columns="*, *" class="practice-end-actions">
          <Button
            col="0"
            kind="primary"
            label="Play again"
            class="practice-end-left"
            @press="session?.play()"
          />
          <Button
            col="1"
            kind="ghost"
            :label="guestOf(pieceId) ? 'Back' : 'Library'"
            class="practice-end-right"
            @press="back"
          />
        </GridLayout>
      </StackLayout>

      <StackLayout row="2" class="practice-above" verticalAlignment="bottom">
        <FollowChip
          v-if="shown && followChip"
          v-model:placing="placing"
          :side="chipSide"
          horizontalAlignment="right"
          class="practice-follow"
          @press="followAgain"
        />
        <StatusPill
          v-if="shown && held"
          :label="`Measure ${bar?.label}`"
          horizontalAlignment="center"
          class="practice-wait"
        />
        <StatusPill
          v-else-if="shown && drawing"
          icon="repeat"
          accent
          :label="drawing"
          horizontalAlignment="center"
          class="practice-wait"
        />
        <GridLayout
          v-if="shown && midi.disconnected.value && noticeDismissed"
          columns="auto, auto, auto"
          horizontalAlignment="left"
          class="practice-midi-off"
        >
          <Icon col="0" name="piano" :size="16" class="practice-midi-glyph" />
          <Label
            col="1"
            :text="`MIDI off${state.wait ? ' · Wait mode paused' : ''}`"
            class="practice-midi-text"
          />
          <Label
            col="2"
            text="Reconnect"
            accessibilityRole="button"
            class="practice-midi-action"
            @tap="midi.check()"
          />
        </GridLayout>
        <LeadInPill
          v-else-if="shown && score && state.leadInMs > 0 && view === 'sheet'"
          :score="score.playback"
          :state="state"
          class="lead-in-small practice-wait"
        />
        <WaitPill
          v-else-if="shown && state.waiting && view === 'sheet'"
          :stop="state.waiting"
          class="practice-wait"
        />
        <PlayerPanel
          v-if="shown && session && score"
          v-model:held="held"
          row="2"
          :session="session"
          :state="state"
          :score="score"
          :audio-ready="audioReady"
          :marked="marked"
          class="practice-bottom"
          @open="tool = $event"
        />
      </StackLayout>
      <StackLayout
        v-if="!shown && score && view === 'sheet'"
        row="2"
        class="practice-hint"
        verticalAlignment="bottom"
      >
        <FollowChip
          v-if="followChip"
          v-model:placing="placing"
          :side="chipSide"
          horizontalAlignment="right"
          class="practice-follow"
          @press="followAgain"
        />
        <LeadInPill
          v-if="state.leadInMs > 0"
          :score="score.playback"
          :state="state"
          class="lead-in-small"
        />
        <WaitPill
          v-else-if="state.waiting"
          :stop="state.waiting"
        />
        <StatusPill
          v-else-if="state.loop"
          icon="repeat"
          accent
          horizontalAlignment="center"
          :label="`Looping measures ${loopLabel(score.playback, state.loop)}`"
        />
        <StatusPill
          v-else
          label="Tap the music for controls"
          horizontalAlignment="center"
        />
      </StackLayout>

      <!-- the 2pt progress hairline along the bottom edge -->
      <GridLayout row="2" class="practice-progress" verticalAlignment="bottom">
        <StackLayout
          horizontalAlignment="left"
          :width="`${progress * 100}%`"
          class="practice-progress-done"
        />
      </GridLayout>

      <BottomSheet v-model:open="sheetOpen">
        <ToolSheet
          v-if="tool && session"
          :tool="tool"
          :session="session"
          :state="state"
          :draft="draft"
          :marked="marked"
          :staves="score?.parts.length ?? 1"
          :has-hands="
            !!score?.parts.includes('rh') && score.parts.includes('lh')
          "
          :wait-offered="midi.supported"
          @draft="pick"
          @done="tool = null"
        />
      </BottomSheet>
      <BottomSheet v-model:open="more" title="More">
        <GridLayout columns="*, auto" class="practice-more-row">
          <Label col="0" text="Zoom" class="practice-more-label" />
          <Stepper
            v-model="zoom"
            col="1"
            :min="50"
            :max="200"
            :step="10"
            :format="(z: number) => `${z}%`"
          />
        </GridLayout>
        <GridLayout columns="*, auto" class="practice-more-row">
          <Label col="0" text="Layout" class="practice-more-label" />
          <SegmentedControl v-model="layout" col="1" :items="LAYOUTS" />
        </GridLayout>
        <!-- off and dimmed in Continuous, which has no pages -->
        <GridLayout
          columns="*, auto"
          :class="['practice-more-row', { off: layout === 'continuous' }]"
          accessible="true"
          accessibilityRole="switch"
          accessibilityLabel="Page breaks"
          :accessibilityState="breaksShown ? 'checked' : 'unchecked'"
          @tap="togglePageBreaks"
        >
          <StackLayout col="0" verticalAlignment="center">
            <Label text="Page breaks" class="practice-more-label" />
            <Label
              text="Shows the pages as they print"
              class="practice-more-meta"
            />
          </StackLayout>
          <Switch
            col="1"
            :model-value="breaksShown"
            isUserInteractionEnabled="false"
          />
        </GridLayout>
        <GridLayout
          v-for="r in piece ? moreRows : []"
          :key="r.title"
          columns="auto, *, auto"
          class="practice-more-move"
          accessible="true"
          accessibilityRole="button"
          :accessibilityLabel="`${r.title}, ${r.line}`"
          @tap="r.open"
        >
          <GridLayout col="0" class="practice-more-tile">
            <Icon :name="r.icon" :size="18" class="practice-more-tile-glyph" />
          </GridLayout>
          <StackLayout col="1" class="practice-more-text">
            <Label :text="r.title" class="practice-more-title" />
            <Label :text="r.line" class="practice-more-meta" />
          </StackLayout>
          <Icon
            col="2"
            name="chevron-right"
            :size="18"
            class="practice-more-chevron"
          />
        </GridLayout>
        <Button
          v-if="guest && !inLibrary"
          icon="plus"
          :label="addFailed ? 'It couldn’t be added. Try again' : 'Add to library'"
          :loading="!!adding"
          class="practice-more-done"
          @press="addToLibrary"
        />
        <Button
          kind="ghost"
          label="Done"
          class="practice-more-done"
          @press="more = false"
        />
      </BottomSheet>
      <PracticeSettings
        v-model:open="settings"
        :midi="midi.supported"
        :delay="sound.delay.value"
        @calibrate="calibrate"
      />
      <CalibrateSound
        v-model:open="calibrating"
        :output="sound"
        :on-back="fromSettings ? backToSettings : undefined"
      />
      <ChoiceSheet
        v-model:open="stageSheet"
        title="Move to"
        :subtitle="piece?.title"
        :items="stages"
      />
      <ChoiceSheet
        v-model:open="collectSheet"
        title="Add to collection"
        :subtitle="piece?.title"
        :items="collectionItems"
        boxes
      />
      <AboutPiece
        v-if="piece"
        v-model:open="about"
        :piece="piece"
        :guest="!inLibrary"
        :duration-ms="score?.playback.durationMs"
        :adding="!!adding"
        :add-failed="!!addFailed"
        :keep="save"
        @add="addToLibrary"
        @corrected="correctPiece"
        @editor="editHere"
      />
    </GridLayout>
  </Page>
</template>

<style>
.practice {
  background-color: var(--card);
}
.practice-falling {
  background-color: var(--thumb);
}
.ns-dark .practice-falling {
  background-color: var(--card);
}
.practice-start {
  height: 44;
  padding: 0 16;
  border-radius: 8;
  border-width: 1;
  border-color: var(--hair);
  background-color: var(--card);
  box-shadow: var(--elevation-raised);
  font-family: Figtree-Medium;
  font-size: 15;
  color: var(--ink);
  horizontal-align: center;
  vertical-align: center;
}
.practice-loading {
  font-size: 13;
  color: var(--ink-2);
  horizontal-align: center;
  vertical-align: center;
}
.practice-empty {
  margin-top: 80;
}
.practice-top {
  margin: 8 8 0 8;
}
.practice-bottom {
  margin: 0 8 10 8;
}
.practice-hint {
  margin-left: 8;
  margin-right: 8;
  margin-bottom: 28;
}
.practice-progress {
  height: 2;
  background-color: var(--track);
}
.practice-progress-done {
  background-color: var(--accent);
}
.practice-end {
  margin: 8;
  padding: 20;
  border-radius: 12;
  border-width: 1;
  border-color: var(--hair);
  background-color: var(--card);
  box-shadow: var(--elevation-raised);
}
.practice-end-title {
  font-family: Figtree-Bold;
  font-size: 22;
  letter-spacing: -0.02;
  color: var(--ink);
}
.practice-end-body {
  margin-top: 8;
  font-size: 15;
  color: var(--ink-2);
}
.practice-end-actions {
  margin-top: 18;
}
.practice-end-left {
  margin-right: 5;
}
.practice-end-right {
  margin-left: 5;
}
.practice-more-row {
  height: 60;
  border-bottom-width: 1;
  border-color: var(--hair);
}
.practice-more-row.off {
  opacity: 0.4;
}
.practice-above {
  margin: 0 8 10 8;
}
.practice-above .practice-bottom {
  margin: 0;
}
.practice-notice {
  margin: 8 8 0 8;
}
.practice-midi-off {
  height: 44;
  margin-bottom: 10;
  padding: 0 6 0 12;
  border-radius: 8;
  border-width: 1;
  border-color: var(--hair);
  background-color: var(--card);
  box-shadow: var(--elevation-rest);
}
.practice-midi-glyph,
.practice-midi-text {
  color: var(--ink-2);
  vertical-align: center;
}
.practice-midi-text {
  margin-left: 8;
}
.practice-midi-text,
.practice-midi-action {
  font-family: Figtree-SemiBold;
  font-size: 13;
}
.practice-midi-action {
  height: 42;
  padding: 0 6;
  margin-left: 6;
  color: var(--accent);
  vertical-align: center;
}
.practice-wait {
  margin-bottom: 12;
}
.practice-follow {
  margin: 0 8 10 0;
}
.practice-end-row {
  margin-top: 10;
}
.practice-more-move {
  padding: 10 0;
}
.practice-more-tile {
  width: 36;
  height: 36;
  border-radius: 8;
  background-color: var(--accent-soft);
}
.practice-more-tile-glyph {
  horizontal-align: center;
  vertical-align: center;
  color: var(--accent);
}
.practice-more-text {
  margin-left: 12;
  vertical-align: center;
}
.practice-more-title {
  font-family: Figtree-SemiBold;
  font-size: 15;
  color: var(--ink);
}
.practice-more-meta {
  font-size: 13;
  color: var(--ink-2);
}
.practice-more-chevron {
  color: var(--ink-2);
  vertical-align: center;
}
.practice-more-done {
  margin-top: 12;
}
.practice-more-label {
  font-size: 15;
  color: var(--ink);
  vertical-align: center;
}
</style>
