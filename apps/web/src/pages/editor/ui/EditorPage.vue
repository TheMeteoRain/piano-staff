<script setup lang="ts">
// The score editor (DESIGN.md, Score editor), desktop first: three panels
// float over the ground with the printed pages between them: the top bar,
// the input bar and the input panel with the on-screen piano. The page is
// the practice sheet in edit mode.
//
// Notes come in at the caret from the computer keyboard (A–G, Shift A–G
// adds to the chord), a MIDI keyboard (keys held together make a chord)
// and the on-screen piano, in either order with the length: choose a length
// (2–7) and then the pitch, or add the pitch and press a length key, which
// changes the note just added. ↑ ↓ move it a semitone (Alt: a step of the
// scale, Ctrl: an octave), ← → move the caret by note (Ctrl: by measure),
// Del clears to rests, Ctrl Del deletes the measure, Ctrl Z and Ctrl Shift
// Z undo and redo, Space listens from the caret (and stops). The note just
// added is drawn in the accent and sounds once.
//
// The editor opens in select mode (DESIGN.md, Score editor › Select by
// default): a click on a note or a mark selects it, a click on empty staff
// places the caret, a drag from empty space selects measures and a drag
// that starts on a mark moves it; a click never writes. Write notes (N)
// turns on note input (DESIGN.md, Score editor › Mouse): over a staff the
// note a click would add shows as a ghost with its name ("A5 · eighth"); a
// click adds it, Shift-click adds it to the chord there, right-click adds a
// rest. A click on a notehead selects that note instead; over a rest it
// adds, in place of the rest. N or Esc leaves note input. A pen works as
// the mouse. Three clicks on empty staff in select mode within 10 s show
// the helper tip at Write notes (DESIGN.md, Helper guides › Tip).
//
// Marks (DESIGN.md, Score editor › Marks): a selected mark turns accent and
// the mark bar floats above its staff: its name, its family's menu (mf →
// f), Flip (X) and Delete (Del). A line's ends drag to lengthen it; a drag
// moves the mark to another beat of its staff, Esc puts it back.
//
// Touch (DESIGN.md, Score editor › Touch): a drag scrolls, a tap on a note
// or a mark selects it and a tap elsewhere on a staff places the caret; a
// tap never adds. A drag that starts on the selected mark moves it. A long
// press selects the measure, with a handle at each end of the range to
// drag it longer; a tap outside the range clears it. With Write notes on, a
// finger on a staff aims the ghost note and lifting adds it.
//
// Selection: a drag across measures, Shift ← →, or Shift-click on a second
// note selects measures of one staff (with Ctrl, or reaching the other
// staff, every staff). A single note gets no selection bar. The selected
// notes turn accent over the range's wash, and the selection bar floats
// above it (on phone it docks over the input panel): slur, dynamics,
// articulations, hairpins, Up and Down, Copy and More. Its keys: S, X, B,
// ↑ ↓ (Alt a step, Ctrl an octave), Ctrl Shift ↑ ↓ (the other staff),
// Ctrl Alt 2, Ctrl C, Ctrl V, Del (clear to rests) and Ctrl Del. Esc leaves
// note input, then closes the open menu or panel, then drops the selection
// (measures, a mark or a note), then leaves.
//
// Symbols (DESIGN.md, Score editor › Find a symbol, Palettes): Ctrl K finds
// any symbol, key, time or tempo and previews the chosen one on the score
// before Enter adds it; Palettes opens the side panel, whose tiles add to
// the selection or the caret on a click, or to a note they are dropped on.
// < and > add a hairpin. While Find is open the selection bar steps aside.
//
// Saving (DESIGN.md, Score editor › Saving): Save saves and goes back to
// where the editor was opened from; Ctrl S saves and stays. Leaving with
// unsaved changes (Cancel, Library, Esc or any other way out) asks Save,
// Don't save or Keep editing. A draft of unsaved changes from an earlier
// visit is offered first: Restore or Discard.
//
// /edit/new shows a new piece's empty page under the New piece dialog;
// Create starts it here, and it joins the library on its first save.
// ?measure=N opens the caret at that measure (as written).
//
// To check (DESIGN.md, Score editor › To check): a piece Maestro transcribed
// that opens with issues left offers the To check tab, open from the start
// at the first issue (?check=1 from Fix in editor opens it at ?measure). The
// issues are worked out again after every edit; a measure that doesn't add
// up takes the ember band and an ember fill, and Alt ↓ (while the tab is
// open) goes to the next one. The printed original floats above the line
// of the issue the caret is in.
//
// Play it in (DESIGN.md, Score editor › Play it in; model/recording.ts):
// the top bar's item opens its popover (tempo, split point) and Start
// counts in and records from the caret; while it records, the MIDI keyboard
// and the on-screen piano play into the draft (drawn in the accent at
// 55%), the pill above the input panel stops it (Space; Esc cancels), and
// no other edit is taken. After Stop the review bar floats above the draft
// (washed in the accent): Snap to, Listen (Space), Try again, Keep (Enter;
// Esc drops it).
//
// Tablet and phone (DESIGN.md, Score editor › Tablet and phone): portrait
// tablet has the input bar in two rows, a taller panel with a three-octave
// piano, and the side panel floating over the page, which stays put. Phone
// has a one-row input bar (lengths in the Note length sheet), Palettes and
// To check in one bottom sheet, find from the top, a two-octave piano with
// an octave switch, and two measures to a system.
import {
  computed,
  onBeforeUnmount,
  onMounted,
  ref,
  shallowRef,
  useTemplateRef,
  watch,
} from 'vue'
import { onBeforeRouteLeave, useRoute, useRouter, type RouteLocationRaw } from 'vue-router'
import { DrawerTitle, PopoverAnchor, PopoverRoot } from 'reka-ui'
import {
  addNote,
  addRest,
  addSlur,
  addTie,
  addToChord,
  articulationsIn,
  beamTogether,
  canDot,
  caretAt,
  clearAtCaret,
  clearRange,
  copyRange,
  deleteMeasures,
  dynamicAt,
  eventAt,
  flipStems,
  hairpinAt,
  keyIn,
  lineScore,
  measureTicks,
  midiOf,
  moveCaret,
  movePitch,
  moveToStaff,
  moveToVoice2,
  notesIn,
  partStaff,
  partStaves,
  pasteClip,
  SYMBOLS,
  rangeAt,
  rangeNoteIds,
  scoreStaff,
  setAccidental,
  setDynamic,
  setHairpin,
  setLength,
  spellMidi,
  toggleArticulation,
  transposeRange,
  voiceAt,
  withStarts,
  writeMusicXml,
  type Articulation,
  type Clip,
  type Dynamic,
  type EditResult,
  type Caret,
  type EditScore,
  type Hairpin,
  type Length,
  type NewScore,
  type NoteType,
  type Pitch,
  type Range,
  type ScoreSymbol,
  type Step,
  type Target,
} from '@piano-staff/core/score-edit'
import {
  detailTexts,
  scoreFacts,
  type DetailTexts,
  type PageView,
  maestroOf,
} from '@piano-staff/core'
import { DetailsDialog } from '@/entities/piece'
import { ExportDialog, openExport } from '@/features/export-pieces'
import { useAdapters } from '@/shared/adapters'
import { useGuides } from '@/shared/lib/guides'
import { useMidiKeyboard } from '@/shared/lib/midi-keyboard'
import { A4 } from '@piano-staff/engine'
import { Button } from '@/shared/ui/button'
import { Dialog } from '@/shared/ui/dialog'
import { useOnPhone } from '@/shared/lib/on-phone'
import { RAIL_WIDTH, SIDEBAR_WIDTH, useShellWidth } from '@/shared/lib/shell'
import { BottomSheet } from '@/shared/ui/bottom-sheet'
import { EmptyState } from '@/shared/ui/empty-state'
import { Tip } from '@/shared/ui/guide'
import { Icon } from '@/shared/ui/icon'
import { ProgressTrack } from '@/shared/ui/progress-track'
import {
  ScoreSheet,
  type SheetAim,
  type SheetDrag,
  type SheetMarkMove,
  type SheetPick,
} from '@/widgets/score-sheet'
import { useEditorSession } from '../model/editor-session'
import {
  markName,
  markPlace,
  sideText,
  spotText,
  useMarkSelection,
} from '../model/mark-selection'
import { useRecording } from '../model/recording'
import { draftTime, saveLine as saveLineText } from '../model/save-line'
import {
  beatOf,
  fillText,
  lengthName,
  letterPitch,
  measureLabel,
  pitchAt,
  pitchName,
  rangeLabel,
  selectedIds,
  selectedPitches,
  sheetCaret,
  slotAt,
  staffName,
} from '../model/caret-view'
import { SYMBOL_DRAG, noteCaret } from '../model/symbol-drop'
import EditorTopBar from './EditorTopBar.vue'
import FindBox from './FindBox.vue'
import GhostNote from './GhostNote.vue'
import InputBar, { type InputAction } from './InputBar.vue'
import InputPanel, { type KeyHint, type StatusPart } from './InputPanel.vue'
import MarkBar from './MarkBar.vue'
import NewPieceDialog from './NewPieceDialog.vue'
import PalettesTab from './PalettesTab.vue'
import SelectionBar, {
  type SelectionAction,
  type SelectionMenu,
} from './SelectionBar.vue'
import PlayInButton from './PlayInButton.vue'
import PrintedOriginal from './PrintedOriginal.vue'
import RecordingPill from './RecordingPill.vue'
import ReviewBar from './ReviewBar.vue'
import SidePanel from './SidePanel.vue'
import ToCheckTab from './ToCheckTab.vue'
import { checkRows, nextRow, offBy, offText, rowAt, type CheckRow } from '../model/to-check'

// a page 828px wide at 100% (Penpot, Desktop / Editor · note input)
const PAGE_SCALE = 828 / A4.width
// the engraving's zoom for a 5.4px staff space (PAPER_VIEW's 0.7 prints
// about 6.6px)
const PHONE_ZOOM = 0.57
const NAMES = ['C', 'C#', 'D', 'D#', 'E', 'F', 'F#', 'G', 'G#', 'A', 'A#', 'B']
const keyName = (midi: number) =>
  `${NAMES[midi % 12]}${Math.floor(midi / 12) - 1}`

const route = useRoute()
const router = useRouter()
const { noteSound } = useAdapters()
const shellWidth = useShellWidth()
const layout = computed(() =>
  shellWidth.value < RAIL_WIDTH
    ? 'phone'
    : shellWidth.value < SIDEBAR_WIDTH
      ? 'tablet'
      : 'desktop',
)
const phone = computed(() => layout.value === 'phone')
const onPhone = useOnPhone()
const zoom = ref(100)
/** the area the pages are engraved for */
const sheetWidth = ref(0)
const sheetHeight = ref(0)
// phone: pages as wide as the screen, two measures to a system (staff
// space 5.4px at 100%), not printed pages
const screenView = computed<PageView | undefined>(() =>
  phone.value && sheetWidth.value
    ? {
        width: sheetWidth.value,
        height: Math.max(sheetHeight.value, 400),
        zoom: (PHONE_ZOOM * zoom.value) / 100,
      }
    : undefined,
)
const session = useEditorSession(() => screenView.value)
const {
  status,
  piece,
  score,
  caret,
  shown,
  saveState,
  savedAt,
  unsaved,
  canSave,
  draft,
  title,
  canUndo,
  canRedo,
  listening,
  heardAt,
  transcription,
  imported,
} = session

/** note input: a click on the staff writes (Write notes, N) */
const writing = ref(false)

// --- Play it in
const rec = useRecording({
  score,
  caret,
  showDraft: session.showDraft,
  apply: session.apply,
  stopListening: session.stopListening,
})
const recPhase = rec.phase
/** counting in or recording */
const recording = computed(() => recPhase.value === 'counting' || recPhase.value === 'recording')
/** Play it in is on (recording or its review): other edits wait */
const playingIn = computed(() => recPhase.value !== 'idle')
/** the measure the recording line is in, as written */
const recMeasure = computed(() => {
  const s = score.value
  const m = rec.at.value?.measure ?? caret.value.measure
  return s ? measureLabel(s, { ...caret.value, measure: m }) : ''
})
const lengthType = ref<NoteType>('quarter')
const dotted = ref(false)
const length = computed<Length>(() => ({
  type: lengthType.value,
  dots: dotted.value ? 1 : 0,
}))

// --- the selection: measures of one staff or of every staff
const range = shallowRef<Range>()
/** the range was made on touch: it shows its handles */
const handles = ref(false)
/** the measure a selection grown with Shift ← → started from */
let anchor = 0
/** the selection bar's open menu */
const menu = ref<SelectionMenu>()
/** the last copy, pasted with Ctrl V */
const clip = shallowRef<Clip>()
/** the note a dragged palette tile is over, drawn in the accent */
const dropNote = ref<string>()
watch(range, (r) => {
  if (r) return
  menu.value = undefined
  handles.value = false
})
// a selection reaching past the measures there are (after an undo) goes
watch(score, (s) => {
  const r = range.value
  if (r && (!s || r.to >= s.parts[r.part]!.measures.length)) range.value = undefined
})
const barIndex = (s: EditScore, bar: string) =>
  s.parts[0]!.measures.findIndex((m) => m.id === bar)
const sheetRange = computed(() => {
  const s = score.value
  const span = rec.span.value
  if (s && span && recPhase.value === 'review')
    return {
      bars: s.parts[0]!.measures.slice(span.from, span.to + 1).map((m) => m.id),
      staves: allStaves(s, caret.value.part).map((st) => scoreStaff(s, caret.value.part, st)),
    }
  const r = range.value
  if (!s || !r) return undefined
  return {
    bars: s.parts[0]!.measures.slice(r.from, r.to + 1).map((m) => m.id),
    staves: r.staves.map((st) => scoreStaff(s, r.part, st)),
  }
})

// --- To check: the issues Maestro left, as the score stands now
const rows = computed<CheckRow[]>(() =>
  score.value && imported.value && transcription.value
    ? checkRows(score.value, imported.value, transcription.value)
    : [],
)

// --- the selected mark (select mode), and where a drag would put it
const marks = useMarkSelection(score)
const mark = marks.mark
const sheetEl = useTemplateRef('sheetEl')
const pagesEl = useTemplateRef('pagesEl')
// the engraved marks are read again whenever the pages are drawn
watch([shown, score], () => marks.read(pagesEl.value), { flush: 'post' })
/** a dragged mark's goal, or a dragged line end's */
const markGoal = shallowRef<{ measure: number; tick: number; end?: 'start' | 'stop' }>()
// a mark gives way to a range, a selected note and note input
watch(range, (r) => r && marks.clear())
watch(
  () => caret.value.selected,
  (sel) => sel && marks.clear(),
)
watch(writing, (on) => on && marks.clear())
watch(playingIn, (on) => on && marks.clear())

// the helper tip: clicks on empty staff in select mode, the last 10 s
const guides = useGuides()
let emptyClicks: number[] = []
const writeTip = ref<HTMLElement>()
function emptyClick() {
  const now = Date.now()
  emptyClicks = [...emptyClicks.filter((t) => now - t < 10_000), now]
  if (emptyClicks.length < 3 || !guides.offer('write-notes', listening.value || playingIn.value))
    return
  writeTip.value =
    document.querySelector<HTMLElement>('[data-testid="write-notes"]') ??
    undefined
  if (!writeTip.value) guides.close('write-notes')
}
function dismissTip() {
  writeTip.value = undefined
  guides.dismiss('write-notes')
}
// N, the control itself or Turn it on: the tip has done its job
watch(writing, (on) => on && writeTip.value && dismissTip())
const markBar = computed(() => {
  const m = mark.value
  return m && !range.value ? { name: markName(m), family: m.family, symbol: m.symbol } : undefined
})
const markCard = computed(() => {
  const g = markGoal.value
  const s = score.value
  if (!g || g.end || !s || !mark.value) return undefined
  const text = spotText(s, mark.value.part, g)
  return text.charAt(0).toUpperCase() + text.slice(1)
})
/** the piece opened with issues open: To check is offered this visit */
const checking = ref(false)
const openIssues = computed(() => rows.value.filter((r) => r.open).length)
const currentRow = computed(() =>
  checking.value ? rowAt(rows.value, caret.value.measure) : undefined,
)
/** measures that don't add up, by id */
const offBars = computed(() => {
  const s = score.value
  if (!s || !checking.value) return []
  return rows.value
    .filter((r) => r.open && r.off)
    .map((r) => s.parts[0]!.measures[r.measures[0]!]!.id)
})
/** the printed original's crop, height over width */
const cropAspect = ref(0.15)
/** room kept above a line `width` wide for the printed original: the crop,
 * its surround, the header, the card's padding and the gap over the fill
 * label */
const cardRoom = (width: number) => Math.round(width * cropAspect.value) + 86
/** the printed original switch */
const printed = ref(true)
/** the printed original above the current issue's measure */
const original = computed(() => {
  const r = currentRow.value
  const s = score.value
  const line = r?.line === undefined ? undefined : transcription.value?.lines[r.line]
  if (!printed.value || !r?.open || !line || !s || !r.measures.length) return undefined
  return {
    bar: s.parts[0]!.measures[r.measures[0]!]!.id,
    crop: line.crop,
    label: `Printed original · ${line.name.toLowerCase()}, line ${line.line}`,
  }
})
function goToRow(row: CheckRow) {
  const s = score.value
  const at = row.measures[0]
  if (!s || at === undefined) return
  range.value = undefined
  session.moveTo(caretAt({ ...caret.value, part: 0 }, at, caret.value.staff))
}
function nextIssue() {
  const row = nextRow(rows.value, caret.value.measure)
  if (row) goToRow(row)
}

// --- what the panels and the sheet show
const sheet = computed(() => {
  const s = score.value
  if (!s || range.value || mark.value || playingIn.value) return undefined
  const c = caret.value
  return { ...sheetCaret(s, c), off: c.part === 0 && offBars.value.includes(s.parts[0]!.measures[c.measure]!.id) }
})
const accent = computed(() => {
  const s = score.value
  if (!s) return []
  if (dropNote.value) return [dropNote.value]
  if (recPhase.value === 'review') return rec.draftIds.value
  if (recording.value) return []
  if (marks.sheet.value) return marks.sheet.value.ids
  return range.value ? rangeNoteIds(s, range.value) : selectedIds(s, caret.value)
})
const lit = computed(() =>
  recording.value
    ? [...rec.held].map(keyName)
    : score.value
    ? selectedPitches(score.value, caret.value).map((p) => keyName(midiOf(p)))
    : [],
)
const saveLine = computed(() => {
  if (recording.value) return `Playing in · measure ${recMeasure.value}`
  if (recPhase.value === 'review') return 'Played in · not kept yet'
  if (!title.value) return 'New score'
  const maestro = piece.value && maestroOf(piece.value)
  const lead =
    maestro !== undefined ? `Transcribed by Maestro ${maestro}` : 'Editing'
  return saveLineText(lead, saveState.value, savedAt.value)
})
const engraving = computed(
  () => status.value === 'loading' || (status.value === 'ready' && !shown.value.length),
)

// --- the mouse: the note a click would add, under the pointer
const aim = shallowRef<SheetAim>()
const ghost = computed(() => {
  const a = aim.value
  const s = score.value
  if (!a || !s || a.hit || range.value || !writing.value || playingIn.value) return undefined
  const measure = barIndex(s, a.bar)
  if (measure < 0) return undefined
  const { part, staff } = partStaff(s, a.staff)
  const at = { part, staff, voice: caret.value.voice }
  const slot = slotAt(s, at, measure, a.events, a.x)
  const pitch = pitchAt(s, part, measure, staff, a.step)
  return {
    measure,
    beat: beatOf(s, { ...caret.value, ...at, measure, tick: slot.tick }),
    pitch,
    x: slot.x ?? a.x,
    top: a.top,
    space: a.space,
    step: a.step,
  }
})

// --- symbols: Find, the side panel and its Palettes
const find = useTemplateRef('find')
const finding = ref(false)
/** the side panel's open tab */
const sidePanel = ref<string>()
const sideTabs = computed(() => [
  { value: 'palettes', label: 'Palettes' },
  ...(checking.value
    ? [{ value: 'check', label: openIssues.value ? `To check · ${openIssues.value}` : 'To check' }]
    : []),
])
const symbolTarget = (): Target => ({ caret: caret.value, range: range.value })
const where = computed(() =>
  score.value && range.value
    ? `Adds to ${rangeLabel(score.value, range.value).toLowerCase()}`
    : phone.value && score.value
      ? `Adds at the caret · measure ${measureLabel(score.value, caret.value)}`
      : 'Adds at the caret',
)
function addSymbol(symbol: ScoreSymbol, at = symbolTarget()) {
  if (playingIn.value) return
  if (symbol.typed) return find.value?.start(symbol.typed)
  const apply = symbol.apply
  const s = score.value
  if (!apply || !s) return
  session.apply(apply(s, at))
}
function previewSymbol(symbol: ScoreSymbol | undefined) {
  const s = score.value
  void session.preview(symbol?.apply && s ? symbol.apply(s, symbolTarget()).score : undefined)
}
// a tile dragged over the page: the note under it, and the drop
function noteUnder(e: DragEvent) {
  for (const el of document.elementsFromPoint(e.clientX, e.clientY)) {
    const note = el.closest('g.note')
    if (note?.id) return note.id
  }
  return undefined
}
function onDragOver(e: DragEvent) {
  if (!e.dataTransfer?.types.includes(SYMBOL_DRAG)) return
  e.preventDefault()
  e.dataTransfer.dropEffect = 'copy'
  dropNote.value = noteUnder(e)
}
function onDrop(e: DragEvent) {
  const id = e.dataTransfer?.getData(SYMBOL_DRAG)
  const note = noteUnder(e)
  dropNote.value = undefined
  const s = score.value
  const symbol = SYMBOLS.find((x) => x.id === id)
  const at = s && note ? noteCaret(s, note) : undefined
  if (!symbol || !at) return
  e.preventDefault()
  range.value = undefined
  session.moveTo(at)
  addSymbol(symbol, { caret: at })
}

// --- the status line and its keys
// select mode writes nothing: its keys edit what is selected
const CARET_HINTS: KeyHint[] = [
  { keys: 'N', does: 'write notes' },
  { keys: '← →', does: 'move' },
  { keys: 'Ctrl K', does: 'any symbol' },
]
const TYPE_HINTS: KeyHint[] = [
  { keys: 'A–G', does: 'add a note' },
  { keys: 'Shift A–G', does: 'add to the chord' },
  { keys: '↑ ↓', does: 'move it' },
  { keys: '2–7', does: 'note length' },
  { keys: 'Ctrl K', does: 'any symbol' },
]
const WRITE_HINTS: KeyHint[] = [
  { keys: 'Click', does: 'add the note' },
  { keys: 'Shift click', does: 'add to the chord' },
  { keys: 'Right click', does: 'rest' },
  { keys: 'N or Esc', does: 'stop writing' },
]
const MARK_HINTS: KeyHint[] = [
  { keys: 'Drag', does: 'move' },
  { keys: 'Drag an end', does: 'lengthen' },
  { keys: 'X', does: 'flip' },
  { keys: 'Del', does: 'delete' },
  { keys: 'N', does: 'write notes' },
]
const DRAG_HINTS: KeyHint[] = [
  { keys: 'Release', does: 'drop it here' },
  { keys: 'Esc', does: 'put it back' },
]
const RANGE_HINTS: KeyHint[] = [
  { keys: 'Shift ← →', does: 'extend' },
  { keys: '↑ ↓', does: 'transpose' },
  { keys: 'Ctrl ↑ ↓', does: 'octave' },
  { keys: 'Del', does: 'clear' },
]
const TILE_HINTS: KeyHint[] = [
  { keys: '← →', does: 'choose' },
  { keys: 'Enter', does: 'add' },
  { keys: 'Esc', does: 'close' },
]
const FIND_HINTS: KeyHint[] = [
  { keys: '↑ ↓', does: 'choose' },
  { keys: 'Enter', does: 'add' },
  { keys: 'Esc', does: 'close' },
]
const PALETTE_HINTS: KeyHint[] = [
  { keys: 'Click', does: 'add to the selection' },
  { keys: 'Drag', does: 'onto any note' },
  { keys: 'Ctrl K', does: 'search all symbols' },
]
const CHECK_HINTS: KeyHint[] = [
  { keys: 'Alt ↓', does: 'next to check' },
  { keys: '2–7', does: 'note length' },
  { keys: 'Ctrl Z', does: 'undo' },
]
const MORE_HINTS: KeyHint[] = [
  { keys: '↑ ↓', does: 'choose' },
  { keys: 'Enter', does: 'do it' },
  { keys: 'Esc', does: 'close' },
]
const CHOOSE: Record<string, string> = {
  dynamics: 'choose a dynamic',
  articulations: 'choose an articulation',
  hairpins: 'choose a hairpin',
}
const RECORDING_HINTS: KeyHint[] = [
  { keys: 'Space', does: 'stop' },
  { keys: 'Esc', does: 'cancel' },
]
const REVIEW_HINTS: KeyHint[] = [
  { keys: 'Enter', does: 'keep' },
  { keys: 'Space', does: 'listen' },
  { keys: 'Esc', does: 'discard' },
]
const SNAP_WORDS = { eighth: 'eighth notes', '16th': '16th notes', triplets: 'triplets' }
const panel = computed<{ status: StatusPart[]; hints: KeyHint[] }>(() => {
  const s = score.value
  const c = caret.value
  if (!s) return { status: [], hints: [] }
  if (recording.value) {
    const at = rec.at.value
    const m = at?.measure ?? c.measure
    const tick = at ? Math.round(at.share * measureTicks(s, c.part, m)) : c.tick
    const bpm = rec.bpm.value
    return {
      status: [
        { text: 'Playing in', strong: true },
        { text: `measure ${recMeasure.value}` },
        { text: `beat ${beatOf(s, { ...c, measure: m, tick })}` },
        ...(bpm ? [{ text: `tempo ${Math.round(bpm * rec.tempo.value)}` }] : []),
        { text: `snaps to ${SNAP_WORDS[rec.snap.value]}` },
      ],
      hints: RECORDING_HINTS,
    }
  }
  const span = rec.span.value
  if (recPhase.value === 'review' && span) {
    const n = rec.count.value
    return {
      status: [
        { text: rangeLabel(s, { part: c.part, from: span.from, to: span.to, staves: [1] }), strong: true },
        { text: 'played in' },
        { text: `${n} ${n === 1 ? 'note' : 'notes'}` },
      ],
      hints: REVIEW_HINTS,
    }
  }
  const shown = statusLine(s, c)
  if (finding.value) return { ...shown, hints: FIND_HINTS }
  if (sidePanel.value === 'palettes' && !menu.value) {
    // the selected note leads: "C5 · quarter note · measure 5 · beat 1"
    const [pitch] = selectedPitches(s, c)
    const sel = c.selected
    const event = sel && eventAt(s, c, sel.measure, sel.tick)?.event
    if (!range.value && pitch && event && sel)
      return {
        status: [
          { text: pitchName(pitch), strong: true },
          { text: `${lengthName(event.length)} note` },
          { text: `measure ${measureLabel(s, { ...c, measure: sel.measure })}` },
          { text: `beat ${beatOf(s, { ...c, measure: sel.measure, tick: sel.tick })}` },
        ],
        hints: PALETTE_HINTS,
      }
    return { ...shown, hints: PALETTE_HINTS }
  }
  if (sidePanel.value === 'check' && !range.value && !ghost.value) {
    const row = currentRow.value
    if (row?.open && row.off)
      return {
        status: [
          { text: `Measure ${measureLabel(s, c)}`, strong: true },
          { text: offText(row.off), warn: true },
          { text: offBy(row.off) },
        ],
        hints: CHECK_HINTS,
      }
    return { ...shown, hints: CHECK_HINTS }
  }
  return shown
})
function statusLine(s: EditScore, c: Caret): { status: StatusPart[]; hints: KeyHint[] } {
  const m = mark.value
  if (m) {
    const lead = { text: markName(m).split(' · ')[0]!, strong: true }
    const g = markGoal.value
    if (g && !g.end)
      return {
        status: [
          lead,
          { text: spotText(s, m.part, g), accent: true, sep: ' → ' },
          { text: sideText(m) },
        ],
        hints: DRAG_HINTS,
      }
    return {
      status: [lead, { text: markPlace(s, m) }, { text: sideText(m) }],
      hints: g
        ? DRAG_HINTS
        : m.end
          ? MARK_HINTS
          : MARK_HINTS.filter((h) => h.keys !== 'Drag an end'),
    }
  }
  const r = range.value
  if (r) {
    const status: StatusPart[] = [
      { text: rangeLabel(s, r), strong: true },
      { text: staffName(s, r) },
    ]
    const choose = menu.value && CHOOSE[menu.value]
    if (choose) return { status: [...status, { text: choose }], hints: TILE_HINTS }
    const n = notesIn(s, r)
    return {
      status: [...status, { text: `${n} ${n === 1 ? 'note' : 'notes'} selected` }],
      hints: menu.value === 'more' ? MORE_HINTS : RANGE_HINTS,
    }
  }
  const g = ghost.value
  if (g)
    return {
      status: [
        { text: 'Writing notes', strong: true, accent: true },
        { text: `measure ${measureLabel(s, { ...c, measure: g.measure })}` },
        { text: `beat ${g.beat}` },
        { text: pitchName(g.pitch), strong: true },
        { text: `${lengthName(length.value)} note` },
      ],
      hints: WRITE_HINTS,
    }
  if (writing.value)
    return {
      status: [
        { text: 'Writing notes', strong: true, accent: true },
        { text: `measure ${measureLabel(s, c)}` },
        { text: `beat ${beatOf(s, c)}` },
        { text: `voice ${c.voice}` },
        { text: fillText(s, c), accent: true },
      ],
      hints: TYPE_HINTS,
    }
  // phone: "Measure 7 · beat 3 · 2 of 3"
  if (phone.value)
    return {
      status: [
        { text: `Measure ${measureLabel(s, c)}`, strong: true },
        { text: `beat ${beatOf(s, c)}` },
        { text: fillText(s, c).replace(/ beats?$/, ''), accent: true },
      ],
      hints: [],
    }
  return {
    status: [
      { text: `Measure ${measureLabel(s, c)}`, strong: true },
      { text: `beat ${beatOf(s, c)}` },
      { text: `voice ${c.voice}` },
      { text: fillText(s, c), accent: true },
    ],
    hints: CARET_HINTS,
  }
}

// --- the selection bar
const bar = computed(() => {
  const s = score.value
  const r = range.value
  if (!s || !r) return undefined
  const part = s.parts[r.part]!
  const staves = partStaves(part)
  const one = r.staves.length === 1 ? r.staves[0]! : undefined
  return {
    label: rangeLabel(s, r),
    first: measureLabel(s, { ...caret.value, measure: r.from }),
    dynamic: dynamicAt(s, r),
    articulations: articulationsIn(s, r),
    hairpin: hairpinAt(s, r),
    otherStaff:
      staves > 1 && one
        ? one < staves
          ? ('lower' as const)
          : ('upper' as const)
        : undefined,
  }
})

// --- edits
function edit(change: (s: EditScore, c: Caret) => EditResult) {
  if (score.value && !playingIn.value) session.apply(change(score.value, caret.value))
}
/** An edit of the selection; the selection stays. */
function editRange(change: (s: EditScore, r: Range) => EditScore) {
  const r = range.value
  if (r) edit((s, c) => ({ score: change(s, r), caret: c }))
}
/** Selects measures `from`–`to` (either order) of staves of a part; the
 * caret goes to the selection's start. */
function select(part: number, from: number, to: number, staves: number[]) {
  const first = Math.min(from, to)
  range.value = { part, from: first, to: Math.max(from, to), staves }
  session.moveTo(caretAt({ ...caret.value, part }, first, staves[0]!))
}
const allStaves = (s: EditScore, part: number) =>
  Array.from({ length: partStaves(s.parts[part]!) }, (_, i) => i + 1)
/** Shift ← →: the selection grows or shrinks a measure from its far end;
 * with none, it starts at the caret's measure. With Ctrl it covers every
 * staff. */
function extend(dir: 1 | -1, all: boolean) {
  const s = score.value
  if (!s) return
  let r = range.value
  if (!r) {
    r = rangeAt(caret.value)
    anchor = r.from
  }
  const end = r.from === anchor ? r.to : r.from
  const count = s.parts[r.part]!.measures.length
  const next = Math.max(0, Math.min(count - 1, end + dir))
  select(r.part, anchor, next, all ? allStaves(s, r.part) : r.staves)
}
function copy() {
  const s = score.value
  const r = range.value
  if (!s || !r) return
  clip.value = copyRange(s, r)
  // the system clipboard gets it as MusicXML, for other music apps
  void navigator.clipboard
    ?.writeText(writeMusicXml(lineScore(s, r.from, r.to)))
    .catch(() => undefined)
}
/** Ctrl V: the copy at the selection's start, or at the caret's measure;
 * what was pasted is selected. */
function paste() {
  const s = score.value
  const c = clip.value
  if (!s || !c || playingIn.value) return
  const r = range.value
  const at = r ? caretAt(caret.value, r.from, r.staves[0]!) : caret.value
  const result = pasteClip(s, at, c)
  session.apply(result)
  range.value = result.range
  anchor = result.range.from
}
function deleteRange() {
  const r = range.value
  if (!r) return
  range.value = undefined
  edit((s, c) => deleteMeasures(s, c, r.from, r.to))
}
function onBar(action: SelectionAction) {
  const r = range.value
  if (!r) return
  switch (action.kind) {
    case 'slur':
      return editRange(addSlur)
    case 'dynamic':
      return editRange((s) => setDynamic(s, r, action.mark as Dynamic))
    case 'articulation':
      return editRange((s) => toggleArticulation(s, r, action.mark as Articulation))
    case 'hairpin':
      return editRange((s) => setHairpin(s, r, action.mark as Hairpin))
    case 'transpose':
      return editRange((s) => transposeRange(s, r, 'step', action.dir))
    case 'copy':
      return copy()
    case 'paste':
      return paste()
    case 'voice2':
      return editRange(moveToVoice2)
    case 'flip':
      return editRange(flipStems)
    case 'beam':
      return editRange(beamTogether)
    case 'staff':
      return editRange((s) => moveToStaff(s, r, bar.value?.otherStaff === 'upper' ? -1 : 1))
    case 'delete':
      return deleteRange()
  }
}
function sound(pitches: Pitch[]) {
  noteSound.play(pitches.map(midiOf))
}
/** A pitch from a letter, the MIDI keyboard or the on-screen piano: written
 * at the caret in note input, only heard in select mode. */
function addPitch(pitch: Pitch, chord: boolean) {
  if (writing.value)
    edit((s, c) =>
    chord ? addToChord(s, c, pitch, length.value) : addNote(s, c, [pitch], length.value),
  )
  sound([pitch])
}
function fifths() {
  const c = caret.value
  return score.value ? keyIn(score.value.parts[c.part]!, c.measure, c.staff) : 0
}

function act(action: InputAction) {
  if (action.kind === 'length') {
    lengthType.value = action.type
    if (!canDot(length.value)) dotted.value = false
  } else if (action.kind === 'dot') {
    if (!dotted.value && !canDot(length.value)) return
    dotted.value = !dotted.value
  } else if (action.kind === 'rest') {
    if (writing.value) edit((s, c) => addRest(s, c, length.value))
    return
  }
  else if (action.kind === 'tie') return edit((s, c) => addTie(s, c, length.value))
  else
    return edit((s, c) => setAccidental(s, c, action.alter))
  // a length chosen with a note just added changes that note
  if (caret.value.selected) edit((s, c) => setLength(s, c, length.value))
}

const voice = computed({
  get: () => caret.value.voice,
  set: (voice: 1 | 2) => {
    session.moveTo({ ...caret.value, voice, tick: 0, selected: undefined })
  },
})

// --- the music: a click on a notehead selects that note (in its voice); a
// click elsewhere on a staff, over a rest too, adds the note under the
// pointer (Shift: to the chord there; right-click: a rest); a tap only
// places the caret or selects. Shift-click on a note with a note or measures
// selected selects the measures from there to it. A click with measures
// selected drops the selection; a tap inside the range keeps it.
function onPick(place: SheetPick) {
  const s = score.value
  if (!s || playingIn.value) return
  marks.clear()
  const measure = barIndex(s, place.bar)
  if (measure < 0) return
  const { part, staff } = partStaff(s, place.staff)
  const voice = caret.value.voice
  const slot = slotAt(s, { part, staff, voice }, measure, place.events, place.x)
  let at: Caret = { part, measure, staff, voice, tick: slot.tick }
  const r = range.value
  if (
    place.touch &&
    !place.hit &&
    r?.part === part &&
    r.staves.includes(staff) &&
    measure >= r.from &&
    measure <= r.to
  )
    return
  const from = r ? anchor : caret.value.selected?.measure
  if (place.shift && place.hit && from !== undefined && (r?.part ?? caret.value.part) === part) {
    const staves = r?.staves ?? [caret.value.staff]
    anchor = from
    handles.value = false
    return select(part, from, measure, staves.includes(staff) ? staves : allStaves(s, part))
  }
  const selecting = !!r
  range.value = undefined
  if (place.hit && !place.shift && !place.rest) {
    for (const v of [1, 2] as const) {
      const events = voiceAt(s, { part, staff, voice: v }, measure)?.events ?? []
      const hit = withStarts(events).find((e) =>
        e.event.notes.some((n) => n.id === place.hit),
      )
      if (hit)
        at = {
          ...at,
          voice: v,
          tick: hit.start,
          selected: { measure, tick: hit.start },
        }
    }
    return session.moveTo(at)
  }
  // select mode never writes: the click places the caret
  if (!selecting && !place.touch && !writing.value) emptyClick()
  if (selecting || place.touch || !writing.value) return session.moveTo(at)
  if (place.rest) return edit(() => addRest(s, at, length.value))
  const pitch = pitchAt(s, part, measure, staff, place.step)
  const there = eventAt(s, at, measure, slot.tick)
  if (place.shift && there?.event.notes.some((n) => n.pitch))
    edit(() =>
      addToChord(
        s,
        { ...at, selected: { measure, tick: slot.tick } },
        pitch,
        length.value,
      ),
    )
  else edit(() => addNote(s, at, [pitch], length.value))
  sound([pitch])
}
/** A click or tap on a mark selects it. */
function onPickMark(id: string) {
  if (playingIn.value || !marks.pick(id)) return
  range.value = undefined
  if (caret.value.selected) session.moveTo({ ...caret.value, selected: undefined })
}
/** A mark (or a line's end) dragged: where it would go while it moves, the
 * edit once it is let go there. */
function onMarkMove(move: SheetMarkMove | undefined, done: boolean) {
  const to = move && marks.spotOf(move)
  markGoal.value = !done && to ? { ...to, ...(move.end && { end: move.end }) } : undefined
  if (done && to) edit((s, c) => ({ score: marks.moved(s, to, move.end), caret: c }))
}
const flipMark = () => edit((s, c) => ({ score: marks.flipped(s), caret: c }))
const deleteMark = () => edit((s, c) => ({ score: marks.deleted(s), caret: c }))
const swapMark = (symbol: string) =>
  edit((s, c) => ({ score: marks.swapped(s, symbol), caret: c }))
function onSelect(drag: SheetDrag) {
  const s = score.value
  if (!s || playingIn.value) return
  const from = barIndex(s, drag.from)
  const to = barIndex(s, drag.to)
  if (from < 0 || to < 0) return
  const { part, staff } = partStaff(s, drag.staff)
  anchor = from
  handles.value = !!drag.touch
  select(part, from, to, drag.all ? allStaves(s, part) : [staff])
}

// --- the MIDI keyboard and the on-screen piano: keys held together make a
// chord
const held = new Set<number>()
const { connected: midiConnected } = useMidiKeyboard((event) => {
  if (event.type === 'off') {
    rec.keyUp(event.pitch)
    return void held.delete(event.pitch)
  }
  if (rec.keyDown(event.pitch)) return noteSound.play([event.pitch])
  if (playingIn.value) return
  const chord = held.size > 0 && !!caret.value.selected
  held.add(event.pitch)
  addPitch(spellMidi(event.pitch, fifths()), chord)
})
function onPiano(key: string) {
  const m = key.match(/^([A-G])(#?)(-?\d)$/)
  if (!m) return
  const midi = midiOf({
    step: m[1] as Step,
    octave: Number(m[3]),
    ...(m[2] && { alter: 1 }),
  })
  if (rec.tap(midi)) return noteSound.play([midi])
  if (playingIn.value) return
  addPitch(spellMidi(midi, fifths()), false)
}

// --- the computer keyboard
const LENGTH_KEYS: Record<string, NoteType> = {
  '2': '32nd',
  '3': '16th',
  '4': 'eighth',
  '5': 'quarter',
  '6': 'half',
  '7': 'whole',
}
function onKey(e: KeyboardEvent) {
  const target = e.target as HTMLElement
  if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === 'k') {
    e.preventDefault()
    return find.value?.focus()
  }
  // text fields, dialogs and menus keep their keys; a focused radio group
  // (Voice) keeps its arrows
  if (
    target.closest(
      'input, textarea, [contenteditable], [role="dialog"]:not([data-selection-bar]), [role="menu"]',
    ) ||
    (e.key.startsWith('Arrow') && target.closest('[role="radiogroup"]'))
  )
    return
  const s = score.value
  if (!s) return
  const ctrl = e.ctrlKey || e.metaKey
  const key = e.key
  const done = () => {
    e.preventDefault()
    e.stopPropagation()
  }
  // Play it in keeps the keys: Space stops (in review: listens), Esc
  // cancels or drops the draft, Enter keeps it; nothing else edits
  if (playingIn.value) {
    if (key === 'Tab') return
    done()
    if (key === 'Escape') return rec.cancel()
    if (recording.value) return key === ' ' ? rec.stop() : undefined
    if (key === ' ') return void session.listen()
    if (key === 'Enter') return keep()
    return
  }
  if (ctrl && key.toLowerCase() === 'z') {
    done()
    return e.shiftKey ? session.redo() : session.undo()
  }
  if (ctrl && key.toLowerCase() === 'y') return (done(), session.redo())
  if (e.shiftKey && (key === 'ArrowLeft' || key === 'ArrowRight'))
    return (done(), extend(key === 'ArrowRight' ? 1 : -1, ctrl))
  // Esc: a dragged mark goes back, else note input ends
  if (key === 'Escape' && sheetEl.value?.cancel()) return done()
  if (key === 'Escape' && writing.value) return (done(), (writing.value = false))
  if (!ctrl && !e.altKey && key.toLowerCase() === 'n') {
    done()
    writing.value = !writing.value
    return
  }
  if (mark.value && !range.value) {
    if (!ctrl && !e.altKey && key.toLowerCase() === 'x') return (done(), flipMark())
    if (key === 'Delete' || key === 'Backspace') return (done(), deleteMark())
    if (key === 'Escape' && !sidePanel.value) return (done(), marks.clear())
    // anything else goes on from the caret, without the mark
    if (key !== 'Shift' && key !== 'Control' && key !== 'Alt' && key !== 'Meta' && key !== 'Escape')
      marks.clear()
  }
  if (!ctrl && !e.altKey && (key === '<' || key === '>')) {
    done()
    const id = key === '<' ? 'hairpin-crescendo' : 'hairpin-diminuendo'
    return addSymbol(SYMBOLS.find((x) => x.id === id)!)
  }
  if (e.altKey && !ctrl && key === 'ArrowDown' && sidePanel.value === 'check') {
    done()
    return nextIssue()
  }
  const r = range.value
  if (r) {
    const letter = key.toLowerCase()
    if (ctrl && letter === 'c') return (done(), copy())
    if (ctrl && e.altKey && e.code === 'Digit2')
      return (done(), editRange(moveToVoice2))
    if (key === 'ArrowUp' || key === 'ArrowDown') {
      done()
      const dir = key === 'ArrowUp' ? 1 : -1
      if (ctrl && e.shiftKey) {
        if (bar.value?.otherStaff === (dir === 1 ? 'upper' : 'lower'))
          editRange((sc) => moveToStaff(sc, r, dir === 1 ? -1 : 1))
        return
      }
      const by = ctrl ? 'octave' : e.altKey ? 'step' : 'semitone'
      return editRange((sc) => transposeRange(sc, r, by, dir))
    }
    if (key === 'Delete') {
      done()
      return ctrl ? deleteRange() : editRange(clearRange)
    }
    if (!ctrl && !e.altKey && (letter === 's' || letter === 'x' || letter === 'b')) {
      done()
      return editRange(letter === 's' ? addSlur : letter === 'x' ? flipStems : beamTogether)
    }
    if (key === 'Escape') {
      done()
      if (sidePanel.value) sidePanel.value = undefined
      else range.value = undefined
      return
    }
    // anything else goes on from the selection's start, without it
    if (key !== 'Shift' && key !== 'Control' && key !== 'Alt' && key !== 'Meta')
      range.value = undefined
  }
  if (ctrl && key.toLowerCase() === 'v') return (done(), paste())
  if (key === 'ArrowLeft' || key === 'ArrowRight') {
    done()
    return session.moveTo(
      moveCaret(s, caret.value, key === 'ArrowRight' ? 1 : -1, ctrl ? 'measure' : 'event'),
    )
  }
  if (key === 'ArrowUp' || key === 'ArrowDown') {
    done()
    const by = ctrl ? 'octave' : e.altKey ? 'step' : 'semitone'
    edit((sc, c) => movePitch(sc, c, by, key === 'ArrowUp' ? 1 : -1))
    return sound(selectedPitches(score.value!, caret.value))
  }
  if (key === 'Delete') {
    done()
    return edit((sc, c) =>
      ctrl ? deleteMeasures(sc, c, c.measure, c.measure) : clearAtCaret(sc, c),
    )
  }
  if (ctrl && key.toLowerCase() === 's') return (done(), void saveAndStay())
  if (key === 'Escape' && sidePanel.value) return (done(), (sidePanel.value = undefined))
  if (key === 'Escape') {
    done()
    if (caret.value.selected)
      return session.moveTo({ ...caret.value, selected: undefined })
    return back()
  }
  if (ctrl || e.altKey) return
  if (key === ' ') return (done(), void session.listen())

  // select mode: letters and the rest key write nothing
  if (!writing.value && (/^[a-g]$/i.test(key) || key === '0')) return
  if (/^[a-g]$/i.test(key)) {
    done()
    const step = key.toUpperCase() as Step
    return addPitch(letterPitch(s, caret.value, step, e.shiftKey), e.shiftKey)
  }
  const type = LENGTH_KEYS[key]
  if (type) return (done(), act({ kind: 'length', type }))
  const action: InputAction | undefined =
    key === '.'
      ? { kind: 'dot' }
      : key === '0'
        ? { kind: 'rest' }
        : key.toLowerCase() === 't'
          ? { kind: 'tie' }
          : key === '-'
            ? { kind: 'accidental', alter: -1 }
            : key === '='
              ? { kind: 'accidental', alter: 0 }
              : key === '+'
                ? { kind: 'accidental', alter: 1 }
                : undefined
  if (action) {
    done()
    act(action)
  }
}

// the length of the note just selected shows in the input bar
watch(
  () => caret.value.selected,
  (sel) => {
    const s = score.value
    if (!sel || !s) return
    const events = voiceAt(s, caret.value, sel.measure)?.events ?? []
    const at = withStarts(events).find((e) => e.start === sel.tick)
    const type = at?.event.length.type
    if (type && type in TYPE_KEYS) {
      lengthType.value = type
      dotted.value = at.event.length.dots > 0
    }
  },
)
const TYPE_KEYS = Object.fromEntries(
  Object.entries(LENGTH_KEYS).map(([k, t]) => [t, k]),
)

// a focused button acts on Space's keyup too; Listen has already run
function onKeyUp(e: KeyboardEvent) {
  const target = e.target as HTMLElement
  if (e.key === ' ' && target.closest('button') && !target.closest('[role="dialog"], [role="menu"]'))
    e.preventDefault()
}

// --- leaving: back to where the editor was opened from, asking first with
// unsaved changes
const leaveOpen = ref(false)
let leaving = false
let going: RouteLocationRaw | undefined
function keep() {
  session.stopListening()
  rec.keep()
}
function back() {
  rec.cancel()
  if (window.history.state?.back) router.back()
  else void router.push({ name: 'library' })
}
/** Opens the score for practice, where back goes on to where the editor was
 * opened from; a score edited from practice is already open there. */
function openScore() {
  const from = window.history.state?.back as string | undefined
  const was = from && router.resolve(from)
  if (was && was.name === 'practice-piece') return back()
  rec.cancel()
  void router.replace({
    name: 'practice-piece',
    params: { piece: piece.value!.id },
    query: { from: was && was.name === 'collection' ? was.params.collection : undefined },
  })
}
/** Import again…: the Library opens Import for this piece. */
function importAgain() {
  rec.cancel()
  void router.push({ name: 'library', query: { again: piece.value!.id } })
}
onBeforeRouteLeave((to) => {
  if (leaving || !unsaved.value) return true
  going = to.fullPath
  leaveOpen.value = true
  return false
})
function leave() {
  leaving = true
  leaveOpen.value = false
  if (going) void router.push(going)
  else back()
}
async function dontSave() {
  await session.discard()
  leave()
}
async function saveAndLeave() {
  if (await session.save()) leave()
  else leaveOpen.value = false
}
/** Ctrl S: a new piece gets its own address once it is in the library. */
async function saveAndStay() {
  const first = !piece.value
  if ((await session.save()) && first && piece.value) await ownAddress()
}
const ownAddress = () =>
  router.replace({ name: 'edit-piece', params: { piece: piece.value!.id } })

/** the score was saved in another tab since it was opened here */
const changedOpen = ref(false)
watch(saveState, (state) => {
  if (state === 'changed') changedOpen.value = true
})
async function saveCopy() {
  const saved = await session.saveCopy()
  changedOpen.value = false
  if (saved) await ownAddress()
}

// --- a new piece: the empty page under the New piece dialog
const DRAFT: NewScore = {
  title: '',
  composer: '',
  fifths: 0,
  mode: 'major',
  beats: 4,
  beatType: 4,
  tempo: 100,
  staves: 2,
  pickup: false,
}
const isNew = route.params.piece === 'new'
const newOpen = ref(false)
async function create(details: NewScore) {
  // the piece has its title before the dialog closes, so closing isn't Cancel
  const started = session.create(details)
  newOpen.value = false
  await started
}

// --- a draft of unsaved changes from an earlier visit
const restoreOpen = computed(() => !!draft.value)
const draftWhen = computed(() =>
  draft.value ? draftTime(new Date(draft.value.updatedAt)) : '',
)
async function discardDraft() {
  await session.discard()
  // a new piece's draft dropped: the piece is set up afresh
  if (isNew && !piece.value) newOpen.value = true
}

// --- the title menu
const detailsOpen = ref(false)
/** the piece's details as they were when their dialog opened: what the
 * score says now, unsaved edits included */
const details = shallowRef<{ texts: DetailTexts; quarters?: number }>()
function openDetails() {
  if (!piece.value || !score.value) return
  const facts = scoreFacts(writeMusicXml(score.value))
  details.value = {
    texts: detailTexts({ ...piece.value, facts }),
    quarters: facts.tempo?.quarters,
  }
  detailsOpen.value = true
}

/** The caret at the measure written N (?measure=N), once the piece opens. */
function openAt(measure: unknown) {
  const s = score.value
  if (typeof measure !== 'string' || !s) return
  const measures = s.parts[0]!.measures
  const at = measures.findIndex((m) => m.attrs.number === measure)
  if (at >= 0) session.moveTo(caretAt(caret.value, at, caret.value.staff))
}

// the piano's samples (about 19 MB) load once the first page shows or can't
// be engraved, as on Practice; a note played before then brings its own
watch(
  engraving,
  (busy, was) => {
    if (was && !busy)
      requestAnimationFrame(() => setTimeout(() => void noteSound.load()))
  },
  { flush: 'post' },
)
onMounted(async () => {
  window.addEventListener('keydown', onKey, true)
  window.addEventListener('keyup', onKeyUp, true)
  if (isNew) {
    await session.openNew(DRAFT)
    newOpen.value = !draft.value
    return
  }
  await session.open(String(route.params.piece))
  checking.value = rows.value.some((r) => r.open)
  if (checking.value) {
    sidePanel.value = 'check'
    if (typeof route.query.measure !== 'string') return nextIssue()
  }
  openAt(route.query.measure)
})
onBeforeUnmount(() => {
  guides.close('write-notes')
  window.removeEventListener('keydown', onKey, true)
  window.removeEventListener('keyup', onKeyUp, true)
})

// at 100% the page fits the sheet's width, with the sheet's 24px of ground
// each side
const scale = computed(() => {
  const fit = sheetWidth.value ? (sheetWidth.value - 48) / A4.width : PAGE_SCALE
  return (Math.max(0.2, Math.min(PAGE_SCALE, fit)) * zoom.value) / 100
})
/** the page moves aside for the side panel on desktop only */
const panelBeside = computed(() => !!sidePanel.value && layout.value === 'desktop')
/** phone: the piano's lowest octave (C4–B5 to start) */
const octave = ref(4)
const PIANO = {
  desktop: { from: 'C2', to: 'B6' },
  tablet: { from: 'C3', to: 'B5' },
}
const piano = computed(() =>
  phone.value
    ? { from: `C${octave.value}`, to: `B${octave.value + 1}` }
    : PIANO[layout.value as 'desktop' | 'tablet'],
)
/** the page's room between the bars (on phone the page is a card between
 * them) */
const PAGE_PAD = {
  desktop: 'pt-[124px] pb-[156px]',
  tablet: 'pt-[193px] pb-[236px]',
  phone: '',
}
const sheetOpen = computed({
  get: () => onPhone.value && !!sidePanel.value,
  set: (open) => {
    if (!open) sidePanel.value = undefined
  },
})
</script>

<template>
  <div class="absolute inset-0 overflow-hidden" data-testid="editor">
    <EmptyState
      v-if="status === 'missing' || status === 'failed'"
      :icon="status === 'missing' ? 'search-x' : 'triangle-alert'"
      :title="
        status === 'missing'
          ? 'This score isn’t in your library'
          : 'This score couldn’t be opened in the editor'
      "
      :body="
        status === 'missing'
          ? 'It may have been removed. Your other scores are in the Library.'
          : 'Nothing in your library was changed. It can still be practised; choose another score to edit.'
      "
      action="Back to Library"
      class="mt-24"
      @action="back"
    />
    <template v-else>
      <!-- the printed pages, between the panels; white paper in dark mode;
           on phone a paper card between the bars, its music scrolling -->
      <!-- the page moves to the leading side while the side panel is open, and
           fits between the input bar and the input panel so its scrollbar,
           now beside the panel, shows whole -->
      <div
        ref="pagesEl"
        :class="[
          'paper absolute',
          phone
            ? 'inset-x-2 top-[128px] bottom-[186px] overflow-hidden rounded-card border border-hair bg-card'
            : panelBeside
              ? 'start-0 end-[332px] top-[132px] bottom-[164px]'
              : 'start-0 inset-y-0 end-0',
        ]"
        @dragover="onDragOver"
        @dragleave="dropNote = undefined"
        @drop="onDrop"
      >
        <PopoverRoot
          :open="(((!!bar && !phone) || !!markBar) && !finding && !markGoal) || recPhase === 'review'"
        >
          <ScoreSheet
            v-if="score"
            ref="sheetEl"
            mode="edit"
            layout="page"
            :paper="phone ? undefined : 'pages'"
            :pages="shown"
            :page-scale="scale"
            :caret="sheet"
            :accent="accent"
            :draft="recording ? rec.draftIds.value : undefined"
            :recording="rec.at.value"
            :heard="heardAt"
            :range="sheetRange"
            :handles="handles"
            :off="offBars"
            :line="original?.bar"
            :room="original ? cardRoom((700 * zoom) / 100) : 0"
            :writing="writing"
            :mark="marks.sheet.value"
            :mark-card="markCard"
            :class="panelBeside ? '' : PAGE_PAD[layout]"
            @pick="onPick"
            @aim="aim = $event"
            @select="onSelect"
            @pick-mark="onPickMark"
            @mark-move="onMarkMove"
            @resize="(sheetWidth = $event.width), (sheetHeight = $event.height)"
          >
            <template #ghost>
              <GhostNote
                v-if="ghost"
                :x="ghost.x"
                :top="ghost.top"
                :space="ghost.space"
                :step="ghost.step"
                :type="lengthType"
                :dotted="dotted"
                :label="`${pitchName(ghost.pitch)} · ${lengthName(length)}`"
              />
            </template>
            <template #line="{ box }">
              <!-- the card keeps its pointer to itself: no note is added
                   under it -->
              <div
                v-if="original"
                :class="[
                  'absolute',
                  // above the line, clear of its fill label; below it where
                  // the page has no room above
                  box.top < cardRoom(box.right - box.left) ? 'pt-2' : '-translate-y-full pb-[22px]',
                ]"
                :style="{
                  left: `${box.left}px`,
                  top: `${box.top < cardRoom(box.right - box.left) ? box.bottom : box.top}px`,
                  width: `${box.right - box.left}px`,
                }"
                @pointerdown.stop
                @pointermove.stop
              >
                <PrintedOriginal
                  :crop="original.crop"
                  :label="original.label"
                  @hide="printed = false"
                  @aspect="cropAspect = $event"
                />
              </div>
            </template>
            <template #mark="{ box }">
              <PopoverAnchor as-child>
                <div
                  class="pointer-events-none absolute w-px"
                  :style="{ left: `${box.left}px`, top: `${box.top}px`, height: '1px' }"
                />
              </PopoverAnchor>
            </template>
            <template #range="{ box }">
              <PopoverAnchor as-child>
                <div
                  class="pointer-events-none absolute w-px"
                  :style="{
                    left: `${box.left}px`,
                    top: `${box.top}px`,
                    height: `${box.bottom - box.top}px`,
                  }"
                />
              </PopoverAnchor>
            </template>
          </ScoreSheet>
          <ReviewBar
            v-if="recPhase === 'review'"
            :snap="rec.snap.value"
            :listening="listening"
            @listen="session.listen()"
            @again="session.stopListening(); rec.again()"
            @keep="keep"
            @update:snap="rec.setSnap"
          />
          <SelectionBar
            v-else-if="bar && !phone && !finding"
            v-model:menu="menu"
            v-bind="bar"
            :can-paste="!!clip"
            @act="onBar"
          />
          <MarkBar
            v-if="markBar && !finding && !markGoal && !playingIn"
            v-bind="markBar"
            @swap="swapMark"
            @flip="flipMark"
            @delete="deleteMark"
          />
        </PopoverRoot>
      </div>
      <div
        v-if="engraving"
        class="absolute inset-0 flex flex-col items-center justify-center gap-3"
        data-testid="engraving"
      >
        <span
          role="status"
          class="inline-flex h-10 items-center gap-2 rounded-control border border-hair bg-card px-3.5 text-meta font-semibold text-ink-2 shadow-rest"
        >
          <Icon name="loader-circle" :size="16" class="animate-spin text-accent" />
          Engraving the score…
        </span>
        <ProgressTrack label="Engraving the score" class="w-[120px]" />
      </div>

      <EditorTopBar
        v-if="piece || isNew"
        v-model:zoom="zoom"
        :title="title ?? 'Untitled score'"
        :save-line="saveLine"
        :save-failed="saveState === 'failed' || saveState === 'changed'"
        :can-save="canSave && !playingIn"
        :can-open="!!piece && !canSave && !playingIn"
        :saving="saveState === 'saving'"
        :can-undo="canUndo && !playingIn"
        :can-redo="canRedo && !playingIn"
        :listening="listening"
        :menu="!!piece && !playingIn"
        class="absolute inset-x-0 top-0 @rail/shell:inset-x-4 @rail/shell:top-3"
        @back="back"
        @cancel="back"
        @save="saveAndLeave"
        @open="openScore"
        @undo="session.undo()"
        @redo="session.redo()"
        @listen="session.listen()"
        @details="openDetails"
        @import-again="importAgain"
        @export="piece && openExport([piece])"
        @play-in="rec.start()"
      >
        <template #play-it-in="{ compact }">
          <PlayInButton
            v-model:tempo="rec.tempo.value"
            v-model:split="rec.split.value"
            :active="recording"
            :compact="compact"
            :bpm="rec.bpm.value"
            :midi="midiConnected"
            @open="rec.prepare()"
            @start="rec.start()"
            @stop="rec.stop()"
          />
        </template>
      </EditorTopBar>
      <RecordingPill
        v-if="recording"
        :counting="recPhase === 'counting'"
        :measure="recMeasure"
        :class="[
          'absolute left-1/2 -translate-x-1/2',
          { desktop: 'bottom-[176px]', tablet: 'bottom-[244px]', phone: 'bottom-[190px]' }[layout],
        ]"
        @stop="rec.stop()"
      />
      <Tip
        :target="writeTip"
        action="Turn it on"
        @dismiss="dismissTip"
        @action="writing = true"
      >
        <strong>Clicks select in this mode.</strong> To write notes with the
        mouse, turn on <strong>Write notes</strong> (N).
      </Tip>
      <InputBar
        v-model:voice="voice"
        v-model:writing="writing"
        :length="lengthType"
        :dotted="dotted"
        :layout="layout"
        :class="['absolute', phone ? 'inset-x-2 top-16' : 'inset-x-4 top-20']"
        @act="act"
      >
        <FindBox
          ref="find"
          :where="where"
          narrow
          :fill="layout === 'tablet'"
          :top="phone"
          @preview="previewSymbol"
          @add="addSymbol"
          @open="finding = $event"
        >
          <button
            type="button"
            :aria-pressed="sidePanel === 'palettes'"
            :aria-label="phone ? 'Palettes' : undefined"
            :class="[
              'inline-flex shrink-0 items-center rounded-control text-control font-semibold transition-colors duration-150',
              phone ? 'size-11 justify-center' : 'h-9 gap-1.5 px-2.5 pointer-coarse:h-11',
              layout === 'tablet' && 'h-11',
              sidePanel === 'palettes'
                ? 'bg-accent-soft text-accent'
                : 'text-ink pointer-fine:hover:bg-card-hover',
            ]"
            data-testid="palettes-button"
            @click="sidePanel = sidePanel === 'palettes' ? undefined : 'palettes'"
          >
            <Icon name="layout-grid" :size="phone ? 20 : 18" />
            <template v-if="!phone">Palettes</template>
          </button>
          <button
            v-if="checking"
            type="button"
            :aria-pressed="sidePanel === 'check'"
            :aria-label="openIssues ? `To check, ${openIssues} open` : 'To check, all checked'"
            :class="[
              'relative inline-flex shrink-0 items-center rounded-control text-control font-semibold transition-colors duration-150',
              phone ? 'size-11 justify-center' : 'h-9 gap-1.5 px-2.5 pointer-coarse:h-11',
              layout === 'tablet' && 'h-11',
              sidePanel === 'check'
                ? 'bg-accent-soft text-accent'
                : 'text-ink pointer-fine:hover:bg-card-hover',
            ]"
            data-testid="to-check-button"
            @click="sidePanel = sidePanel === 'check' ? undefined : 'check'"
          >
            <Icon
              :name="openIssues ? 'circle-alert' : 'check'"
              :size="phone ? 20 : 18"
              :class="phone && openIssues ? 'text-warn' : undefined"
            />
            <template v-if="!phone">To check</template>
            <span
              v-if="openIssues"
              :class="[
                'inline-grid place-items-center rounded-full bg-warn-soft font-bold text-warn',
                phone
                  ? 'absolute end-0.5 top-0.5 h-4 min-w-4 px-1 text-[10px]'
                  : 'h-5 min-w-5 px-1.5 text-[11px]',
              ]"
              data-testid="to-check-count"
              >{{ openIssues }}</span
            >
          </button>
        </FindBox>
      </InputBar>
      <SidePanel
        v-if="sidePanel && score && !onPhone"
        v-model:tab="sidePanel"
        :tabs="sideTabs"
        :layout="phone ? 'tablet' : layout"
        :class="[
          'absolute',
          {
            desktop: 'end-4 top-[144px] max-h-[calc(100%-320px)]',
            tablet: 'end-4 top-[193px] max-h-[calc(100%-201px)]',
            phone: 'end-2 top-[128px] max-h-[calc(100%-314px)]',
          }[layout],
        ]"
        @close="sidePanel = undefined"
      >
        <template #palettes>
          <PalettesTab @add="addSymbol" />
        </template>
        <template #check>
          <ToCheckTab
            v-model:printed="printed"
            :rows="rows"
            :current="currentRow?.issue"
            :maestro="transcription?.maestro ?? 0"
            @go="goToRow"
            @mark="session.markChecked($event)"
          />
        </template>
      </SidePanel>
      <!-- on a phone: Palettes and To check in one bottom sheet -->
      <BottomSheet v-if="onPhone && score" v-model:open="sheetOpen">
        <DrawerTitle class="sr-only">{{ sidePanel === 'check' ? 'To check' : 'Palettes' }}</DrawerTitle>
        <SidePanel
          v-if="sidePanel"
          v-model:tab="sidePanel"
          :tabs="sideTabs"
          layout="phone"
          @close="sidePanel = undefined"
        >
          <template #palettes>
            <PalettesTab phone @add="addSymbol" />
          </template>
          <template #check>
            <ToCheckTab
              v-model:printed="printed"
              :rows="rows"
              :current="currentRow?.issue"
              :maestro="transcription?.maestro ?? 0"
              @go="goToRow"
              @mark="session.markChecked($event)"
            />
          </template>
        </SidePanel>
      </BottomSheet>
      <!-- narrow: the selection bar docks over the input panel -->
      <SelectionBar
        v-if="bar && phone"
        v-model:menu="menu"
        v-bind="bar"
        :can-paste="!!clip"
        docked
        class="absolute inset-x-2 bottom-2"
        @act="onBar"
        @clear="range = undefined"
      />
      <InputPanel
        v-else-if="score"
        :status="panel.status"
        :hints="panel.hints"
        :lit="ghost ? [keyName(midiOf(ghost.pitch))] : lit"
        :from="piano.from"
        :to="piano.to"
        :octaves="phone ? { down: octave > 2, up: octave < 5 } : undefined"
        :class="[
          'absolute',
          phone ? 'inset-x-2 bottom-2 h-[170px] px-3! py-2.5!' : 'inset-x-4 bottom-3',
          layout === 'tablet' ? 'h-[220px]' : !phone && 'h-[152px]',
        ]"
        @press="onPiano"
        @octave="octave += $event"
      />
    </template>

    <NewPieceDialog
      v-if="isNew"
      v-model:open="newOpen"
      @create="create"
      @cancel="!title && back()"
    />
    <DetailsDialog
      v-if="details"
      v-model:open="detailsOpen"
      in-editor
      :details="details.texts"
      :quarters="details.quarters"
      :save="session.saveDetails"
    />
    <Dialog
      v-model:open="leaveOpen"
      :title="`Save changes to ${title ?? 'Untitled score'}?`"
      :width="500"
    >
      <p class="text-ink-2">
        If you leave without saving, the changes since you last saved are lost.
      </p>
      <template #footer>
        <Button kind="ghost" label="Don’t save" class="me-auto" @press="dontSave" />
        <Button kind="ghost" label="Keep editing" @press="leaveOpen = false" />
        <Button
          label="Save"
          :loading="saveState === 'saving'"
          @press="saveAndLeave"
        />
      </template>
    </Dialog>
    <Dialog
      v-model:open="changedOpen"
      :title="`${title} was changed in another tab`"
      :width="500"
    >
      <p class="text-ink-2">
        Saving here would undo those changes. Save your version as a separate
        score, and both are kept.
      </p>
      <template #footer>
        <Button kind="ghost" label="Keep editing" @press="changedOpen = false" />
        <Button
          label="Save as a copy"
          :loading="saveState === 'saving'"
          @press="saveCopy"
        />
      </template>
    </Dialog>
    <Dialog
      :open="restoreOpen"
      title="Restore unsaved changes?"
      :width="500"
      required
    >
      <p class="text-ink-2">
        You have unsaved changes from {{ draftWhen }}. The editor closed before
        they were saved.
      </p>
      <template #footer>
        <Button kind="ghost" label="Discard" @press="discardDraft" />
        <Button label="Restore" @press="session.restoreDraft()" />
      </template>
    </Dialog>
    <ExportDialog />
  </div>
</template>
