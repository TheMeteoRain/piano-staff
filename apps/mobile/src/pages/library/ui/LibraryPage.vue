<script setup lang="ts">
// The library on the phone, as the web phone's: the learner's pieces with a
// search over every stage, the stage switch (All, the default, Backlog,
// Learning, Done), filters, a sort and three looks (first lines, pages,
// names), the empty library before the first import, and importing from the
// header's +. Pressing a piece picks it: the player bar above the tab bar
// plays its opening, opens it in Practice and, by its title, shows its
// preview in place of the list. A piece just imported is picked.
// Backlog sorts by Recently added, the others by Last practised, until the
// learner puts a stage in their own order (a row's Change place).
// Its title is also the way to Shared; under a search come the best few
// scores of Shared that match and aren't here yet. A piece from Shared whose
// score has a newer version there says Update available.
// A row's ⋯ opens the piece's sheet: Practice, Start learning (Backlog),
// Import again…, Select, Details…, Export…, Move to, Change place, Add to collection, Delete; every move shows a toast with
// Undo. The header's ⋯ offers Select: rows get checkboxes, the summary line
// says "Choose pieces · Select all", Cancel (or the back gesture) ends it,
// and a bar at the bottom moves the chosen pieces, adds them to collections,
// exports or deletes them. A deletion shows a toast with Undo.
// A collection (`collectionId`, opened in the Collections tab) is the same
// page over its pieces: "‹ Collections" beside the header buttons and its
// name on a row of its own, a ⋯ sheet (Rename, Add scores, Select, Delete
// collection), the stages counted inside it, and a card when it is empty. Add scores chooses from the whole
// Library (the pieces already in it show checked and can't be changed).
// A collection is renamed in the platform's own prompt; Export… opens the app's
// export sheet, and choosing ends once the chosen pieces' export starts.
// Open score at the end of a reading of photos opens the piece in the editor,
// as does a piece's Edit. A long list sorted by title or composer has the
// alphabet at its side.
import {
  computed,
  nextTick,
  onMounted,
  onUnmounted,
  ref,
  watch,
} from 'nativescript-vue'
import {
  Application,
  Dialogs,
  type AndroidActivityBackPressedEventData,
  type ScrollView,
  type StackLayout,
} from '@nativescript/core'
import {
  collectionNames,
  collectionNamed,
  collectionPieces,
  collectionSummary,
  collectionsValue,
  countLabel,
  detailTexts,
  dismissGuide,
  fileLetter,
  find,
  findable,
  holds,
  librarySummary,
  libraryView,
  practisedLabel,
  addedLabel,
  matchReason,
  mayShowGuide,
  searchWords,
  stageCounts,
  stageLabel,
  type Collection,
  type DetailChanges,
  type Facets,
  type LibrarySort,
  type LibraryStage,
  type Piece,
  type PracticeByPiece,
  maestroOf,
} from '@piano-staff/core'
import { readMissingFacts, saveDetails } from '@piano-staff/core/score-edit'
import { DetailsDialog, PieceTile } from '@/entities/piece'
import {
  collectionChoices,
  StarButton,
  useCollections,
} from '@/features/collections'
import {
  PendingExport,
  openExport,
  useExportJob,
} from '@/features/export-pieces'
import {
  askedAgain,
  ImportScore,
  PendingPhotos,
  useWaitingReading,
} from '@/features/import-score'
import {
  offerUndo,
  stageChoices,
  useDelete,
  useMoveStage,
  useStageToast,
} from '@/features/move-stage'
import { useSyncStatus } from '@/features/sync'
import {
  BrowseTools,
  FilterSheet,
  LetterStrip,
  PAGES_ACROSS,
  PAGE_TILE,
  PiecePreview,
  PlaceSwitch,
  PlayerBar,
  ScoreUpdate,
  SharedAdd,
  SharedWhich,
  useListen,
  useScoreUpdate,
  useShared,
} from '@/widgets/browse'
import { ProfileButton } from '@/widgets/app-nav'
import { useAdapters } from '@/shared/adapters'
import { countText } from '@/shared/lib/count'
import { editing } from '@/shared/lib/editing'
import { libraryChanges } from '@/shared/lib/library-changes'
import {
  activeTab,
  fullScreen,
  goBack,
  openPage,
  taskIn,
} from '@/shared/lib/navigation'
import { usePreference } from '@/shared/lib/preferences'
import { usePressed } from '@/shared/lib/pressed'
import { ChoiceSheet } from '@/shared/ui/choice'
import { EmptyState } from '@/shared/ui/empty-state'
import { Icon } from '@/shared/ui/icon'
import { InlineNotice } from '@/shared/ui/inline-notice'
import { ScreenTitle } from '@/shared/ui/screen-title'
import { SearchField } from '@/shared/ui/search-field'
import { Button } from '@/shared/ui/button'
import type { PieceAction } from '../model/actions'
import { useOwnOrder } from '../model/own-order'
import AppSections from './AppSections.vue'
import CollectionSheet from './CollectionSheet.vue'
import EmptyLibrary from './EmptyLibrary.vue'
import PieceActions from './PieceActions.vue'
import SelectionBar from './SelectionBar.vue'
import StageSwitch from './StageSwitch.vue'

const props = withDefaults(
  defineProps<{
    /** the collection this page shows, in the Collections tab */
    collectionId?: string
    /** the tab's frame the page is in */
    frame?: string
  }>(),
  { collectionId: undefined, frame: 'library' },
)

const { scores, practice, preferences, exporter, photoReader } = useAdapters()
const { deletePieces, deleteCollection: deleteOpenCollection } = useDelete()
const importer = ref<{
  choose(): void
  importAgain(piece: Piece): void
  chooseFile(): Promise<void>
  choosePhotos(): void
  choosePdf(): void
  openReading(): void
  openScore(): void
  signInToCarryOn(): void
}>()

// removing a kept reading that can't carry on shows the toast with Undo;
// it is forgotten once the toast goes
const kept = useWaitingReading()
const stageToast = useStageToast()
watch(kept.removed, (removed) => {
  if (!removed) return
  const key = Date.now()
  stageToast.value = {
    message: `Transcribing ${countLabel(removed.source)} removed`,
    icon: 'check',
    key,
    undo: async () => {
      if (stageToast.value?.key === key) stageToast.value = undefined
      removed.undo()
    },
  }
  const stop = watch(stageToast, (now) => {
    if (now?.key === key) return
    stop()
    if (kept.removed.value === removed) removed.done()
  })
})
const { pressed: importPressed, onTouch: onImportTouch } = usePressed()

const pieces = ref<Piece[]>([])
const records = ref<PracticeByPiece>(new Map())
const loaded = ref(false)
const sync = useSyncStatus()
// signed in on a new device: the first scores are on their way
const bringing = computed(
  () => loaded.value && !pieces.value.length && sync.value.is === 'syncing',
)
const search = ref('')
const {
  list: collections,
  loaded: collectionsLoaded,
  toggle: toggleIn,
  arrange: arrangeIn,
  rename: renameCollection,
} = useCollections()
const collection = computed(() =>
  collections.value.find((c) => c.id === props.collectionId),
)
// the collection was deleted (here or elsewhere): back to Collections
watch(
  [collectionsLoaded, collection],
  ([read, found]) => {
    if (props.collectionId && read && !found) goBack(props.frame)
  },
)

// Add scores: choosing from the whole Library on the collection's page, on
// All; the pieces already in it can't be chosen
const adding = ref<Collection>()

/** the pieces the page is over: the library's, or the open collection's
 * (the whole library while adding pieces to it) */
const inView = computed(() =>
  collection.value && !adding.value
    ? collectionPieces(collection.value, pieces.value)
    : pieces.value,
)
const facets = ref<Facets>({})
const filtering = computed(() => Object.keys(facets.value).length > 0)
const searching = computed(() => search.value.trim() !== '')
const searched = computed(() => searchWords(search.value))
/** the pieces as the search and the filters see them */
const entries = computed(() =>
  inView.value.map((piece) => ({
    ...findable(piece, collectionNames(collections.value, piece.id)),
    piece,
  })),
)
const found = computed(() =>
  find(entries.value, search.value, facets.value).map((e) => e.piece),
)
// a search looks through every stage, whichever one was open
const openStage = ref<LibraryStage>('all')
const searchStage = ref<LibraryStage>('all')
watch(searching, () => (searchStage.value = 'all'))
const stage = computed<LibraryStage>({
  get: () => (searching.value ? searchStage.value : openStage.value),
  set: (next) =>
    searching.value ? (searchStage.value = next) : (openStage.value = next),
})
/** the collection whose own pieces and order are on show */
const inCollection = computed(() => (adding.value ? undefined : collection.value))
const { moveTo, arrange } = useMoveStage(() => void refresh())
const { sort, orderChoices } = useOwnOrder({
  stage: openStage,
  collection: inCollection,
  shown: () => shown.value,
  arrangeIn,
  arrange,
})
const SORTS: { value: LibrarySort; label: string }[] = [
  { value: 'order', label: 'My order' },
  { value: 'practised', label: 'Last practised' },
  { value: 'added', label: 'Recently added' },
  { value: 'title', label: 'Title' },
  { value: 'composer', label: 'Composer' },
]
const sortLabel = computed(() => SORTS.find((s) => s.value === sort.value)!.label)
const sortItems = computed(() =>
  SORTS.map((s) => ({
    label: s.label,
    checked: s.value === sort.value,
    run: () => {
      sort.value = s.value
    },
  })),
)
const sortOpen = ref(false)
const filtersOpen = ref(false)
const counts = computed(() => stageCounts(found.value))
const shown = computed<Piece[]>(() =>
  libraryView(
    found.value,
    { search: '', stage: stage.value, sort: sort.value },
    records.value,
    !!inCollection.value,
  ),
)
/** why the search found a piece, when its title and composer don't say */
const reason = (piece: Piece) =>
  searching.value
    ? matchReason(
        findable(piece, collectionNames(collections.value, piece.id)),
        searched.value,
      )
    : undefined

/** at the end of a piece's line: its stage in a list of several, else when
 * it was last practised or added */
function status(piece: Piece) {
  if (updates.available(piece)) return 'Update available'
  if (stage.value === 'all') return stageLabel(piece.stage)
  const at = records.value.get(piece.id)?.practisedAt
  return at ? practisedLabel(at).split(', ')[0]! : addedLabel(piece.createdAt)
}

// under a search in the Library, the best few of Shared not in it yet
const shared = useShared()
const updates = useScoreUpdate()
watch(searching, (on) => on && !props.collectionId && void shared.load())
const elsewhere = computed(() =>
  searching.value && !props.collectionId && !choosing.value
    ? find(shared.pieces.value, search.value, facets.value).filter(
        (p) => !shared.ownOf(p),
      )
    : [],
)
const openShared = (words?: string) =>
  openPage('shared', props.frame, {
    props: { frame: props.frame, words },
    still: !words,
  })

const look = usePreference('browseLook')
const across = computed(() => (look.value === 'pages' ? PAGES_ACROSS : 1))

// the piece in the player bar, until it is closed, whatever the search and
// the filters do to the list meanwhile
const listen = useListen()
const pickedId = ref<string>()
/** the picked piece of Shared, when it is one */
const pickedShared = computed(
  () => pickedId.value && shared.pieceOf(pickedId.value),
)
const picked = computed(() =>
  pickedShared.value
    ? shared.guest(pickedShared.value)
    : pieces.value.find((p) => p.id === pickedId.value),
)
const previewing = ref(false)
const pickedAt = computed(() =>
  shown.value.findIndex((p) => p.id === pickedId.value),
)
// another version of a score of Shared was picked
watch(
  () => picked.value?.id,
  (id) => {
    if (id && id !== pickedId.value) {
      listen.stop()
      pickedId.value = id
    }
  },
)
/** where the learner is in a piece, for its preview */
function whereIn(piece: Piece) {
  const record = records.value.get(piece.id)
  return record ? `Measure ${record.bar} of ${record.lastBar}` : 'Not started yet'
}
const pickedStageSheet = ref(false)
const pickedStages = computed(() =>
  picked.value
    ? stageChoices(picked.value.stage, (to) => void moveTo([picked.value!], to))
    : [],
)
function pick(piece: Piece) {
  if (listen.now.value !== piece.id) listen.stop()
  pickedId.value = piece.id
}
function closePicked() {
  listen.stop()
  pickedId.value = undefined
  previewing.value = false
}
function hear(piece: Piece) {
  const playing = listen.now.value === piece.id
  pick(piece)
  if (playing) listen.stop()
  else void listen.start(piece)
}
// deleted, or no longer there
watch(picked, (piece) => {
  if (!piece && pickedId.value !== undefined) closePicked()
})

// A row takes a few milliseconds to make, so a large library draws the rows
// that show first and the rest a few at a time behind them.
const FIRST_ROWS = 12
const MORE_ROWS = 6
const drawn = ref(FIRST_ROWS)
/** the pieces drawn so far, those beside each other together */
const rows = computed(() => {
  const list = shown.value.slice(0, drawn.value)
  return Array.from({ length: Math.ceil(list.length / across.value) }, (_, i) =>
    list.slice(i * across.value, (i + 1) * across.value),
  )
})
let moreRows: ReturnType<typeof setTimeout> | undefined
// once mounted: what is listed also depends on refs set up further down
onMounted(() =>
  watch(
    [drawn, () => shown.value.length],
    ([count, all]) => {
      clearTimeout(moreRows)
      if (count < all)
        moreRows = setTimeout(() => (drawn.value += MORE_ROWS), 100)
    },
    { immediate: true },
  ),
)
watch([stage, search, facets, sort], () => (drawn.value = FIRST_ROWS))
onUnmounted(() => clearTimeout(moreRows))

/** the letter each piece files under, for jumping through a long list */
const letters = computed(() => {
  const by = sort.value
  return (by === 'title' || by === 'composer') && shown.value.length > 40
    ? shown.value.map((p) => fileLetter(findable(p), by))
    : []
})
const scroller = ref<{ nativeView: ScrollView }>()
const listed = ref<{ nativeView: StackLayout }>()
let jumped = 0
/** Brings a place in the list to the top, drawing the rows up to it first. */
async function jumpTo(at: number) {
  const mine = ++jumped
  drawn.value = Math.max(drawn.value, at + FIRST_ROWS)
  await nextTick()
  // once the new rows are laid out
  setTimeout(() => {
    const view = scroller.value?.nativeView
    const row = listed.value?.nativeView.getChildAt(Math.floor(at / across.value))
    const place = view && mine === jumped && row?.getLocationRelativeTo(view)
    if (place) view.scrollToVerticalOffset(view.verticalOffset + place.y, false)
  }, 100)
}
// how many of the open collection's pieces are in the library
const collectionCount = computed(() =>
  collection.value
    ? collectionPieces(collection.value, pieces.value).length
    : 0,
)
const summary = computed(() =>
  searching.value || filtering.value
    ? `${shown.value.length} of ${inView.value.length} ${inView.value.length === 1 ? 'score' : 'scores'}`
    : collection.value
    ? collectionSummary(collectionCount.value)
    : librarySummary(pieces.value, records.value, new Date(), stage.value),
)

async function refresh() {
  const [list, practised] = await Promise.all([scores.list(), practice.list()])
  records.value = new Map(practised.map((r) => [r.pieceId, r]))
  pieces.value = list
  if (!loaded.value && !props.collectionId)
    // the Library's rows are drawn: the end of a cold start for Android's
    // start-up timing (am start -W, logcat "Fully drawn")
    setTimeout(() => Application.android?.foregroundActivity?.reportFullyDrawn())
  loaded.value = true
  void updates.look(list)
  // pieces whose score isn't read for its details yet (just added)
  // show them once read
  if ((await readMissingFacts(list, { scores, exporter })).length) void refresh()
}
onMounted(refresh)
watch(libraryChanges, () => void refresh())

// the heads-up about photos, after the first MusicXML import (DESIGN.md,
// Helper guides)
const headsUp = ref(false)
function dismissHeadsUp() {
  dismissGuide(preferences, 'photos-and-pdfs')
  headsUp.value = false
}
function showPhotos() {
  dismissHeadsUp()
  importer.value?.choose()
}

async function onImported(piece: Piece) {
  // the first MusicXML import, before any piece read from photos
  if (
    piece.source === 'file' &&
    !pieces.value.some((p) => maestroOf(p) !== undefined) &&
    mayShowGuide(preferences, 'photos-and-pdfs')
  )
    headsUp.value = true
  libraryChanges.value++
  // shown at its stage with nothing filtered, and picked
  search.value = ''
  facets.value = {}
  if (openStage.value !== 'all') openStage.value = piece.stage
  await refresh()
  pick(piece)
}

/** A score imported again took the place of the piece's own. */
async function onReplaced(piece: Piece, undo: () => Promise<Piece>) {
  libraryChanges.value++
  offerUndo({
    message: `${piece.title} replaced`,
    icon: 'rotate-cw',
    undo: async () => {
      await undo()
      libraryChanges.value++
    },
  })
  await refresh()
  pick(piece)
}
// the editor's Import again…, once the editor has gone
watch(
  [askedAgain, editing],
  async ([id, open]) => {
    if (!id || open || props.collectionId) return
    askedAgain.value = undefined
    const piece = await scores.get(id)
    if (piece) importer.value?.importAgain(piece)
  },
)

// choosing pieces: the chosen ones by id
const choosing = ref(false)
// no message comes over the choosing bar
watch(choosing, (on) => (taskIn.value = on ? props.frame : undefined))
const chosen = ref(new Set<string>())
const held = (piece: Piece) =>
  !!adding.value && holds(adding.value, [piece.id]) === true
function startChoosing() {
  // the picked piece's bar comes back after
  listen.stop()
  previewing.value = false
  chosen.value = new Set()
  choosing.value = true
}
function endChoosing() {
  choosing.value = false
  adding.value = undefined
}
const exportJob = useExportJob()
watch(exportJob, (job) => {
  if (job?.status === 'exporting' && choosing.value) endChoosing()
})
const choosingTitle = computed(() =>
  adding.value ? `Add to ${adding.value.name}` : 'Choose scores',
)
function toggle(piece: Piece) {
  if (held(piece)) return
  const next = new Set(chosen.value)
  if (!next.delete(piece.id)) next.add(piece.id)
  chosen.value = next
  // taking the last one off ends choosing; Add scores keeps its own Cancel
  if (next.size === 0 && !adding.value) endChoosing()
}
/** Select in a piece's menu: choosing starts with that piece. */
function chooseFrom(piece: Piece) {
  startChoosing()
  toggle(piece)
}
const chosenPieces = computed(() =>
  shown.value.filter((p) => chosen.value.has(p.id)),
)
const choosable = computed(() => shown.value.filter((p) => !held(p)))
const allChosen = computed(() =>
  choosable.value.every((p) => chosen.value.has(p.id)),
)
function chooseAll() {
  if (!allChosen.value) chosen.value = new Set(choosable.value.map((p) => p.id))
}
// a piece filtered out of sight is no longer chosen
watch(shown, (list) => {
  const ids = new Set(list.map((p) => p.id))
  if ([...chosen.value].some((id) => !ids.has(id)))
    chosen.value = new Set([...chosen.value].filter((id) => ids.has(id)))
})
const selectHint = computed(() =>
  pieces.value.length === 0
    ? 'Nothing to select yet'
    : shown.value.length === 0
      ? 'No scores here yet'
      : undefined,
)
// the header's ⋯ in the Library: Select
const moreOpen = ref(false)
const moreItems = computed(() => [
  {
    icon: 'list-checks' as const,
    label: 'Select',
    hint: selectHint.value ?? 'Move, collect or export several scores',
    disabled: !!selectHint.value,
    run: startChoosing,
  },
])

// the back gesture ends choosing or closes the preview before it leaves the
// page
let shownNow = false
function onBack(e: AndroidActivityBackPressedEventData) {
  if (!shownNow || activeTab.value !== props.frame) return
  if (choosing.value) endChoosing()
  else if (previewing.value) previewing.value = false
  else return
  e.cancel = true
}
// another tab hides the page without leaving it
watch(activeTab, () => listen.stop())
onMounted(() => Application.android?.on('activityBackPressed', onBack))
onUnmounted(() => Application.android?.off('activityBackPressed', onBack))
function shownn() {
  shownNow = true
  // back from practice: the tab bar returns and the rows show where it ended
  fullScreen.value = false
  if (loaded.value) void refresh()
}
function onLeaving() {
  shownNow = false
  listen.stop()
  endChoosing()
}

const toast = useStageToast()
function startAdding() {
  const c = collection.value
  if (!c) return
  startChoosing()
  adding.value = c
  stage.value = 'all'
}
async function addChosen() {
  const c = adding.value
  const added = chosenPieces.value
  if (!c || added.length === 0) return
  await toggleIn(c, added, true)
  endChoosing()
  const key = Date.now()
  toast.value = {
    message: `${added.length === 1 ? added[0]!.title : `${added.length} scores`} added to ${c.name}`,
    icon: 'bookmark',
    key,
    undo: async () => {
      if (toast.value?.key === key) toast.value = undefined
      await toggleIn(
        collections.value.find((x) => x.id === c.id) ?? c,
        added,
        false,
      )
    },
  }
}

// the chosen pieces' stage when they share one
const chosenStage = computed(() => {
  const stages = new Set(chosenPieces.value.map((p) => p.stage))
  return stages.size === 1 ? [...stages][0] : undefined
})
const chosenStages = computed(() =>
  stageChoices(chosenStage.value, (to) => void moveTo(chosenPieces.value, to)),
)
const chosenCollections = computed(() =>
  collectionChoices(collections.value, chosenPieces.value, toggleIn),
)
const stageSheet = ref(false)
const collectSheet = ref(false)
const chosenLine = computed(
  () =>
    `${chosenPieces.value.length} ${chosenPieces.value.length === 1 ? 'score' : 'scores'}`,
)

/** the piece whose actions sheet is open, as stored now */
const actingId = ref<string>()
const acting = computed(() => pieces.value.find((p) => p.id === actingId.value))
const actionsOpen = ref(false)
function act(piece: Piece) {
  actingId.value = piece.id
  actionsOpen.value = true
}
const pieceMenu = (piece: Piece): PieceAction[] => [
  { icon: 'play', label: 'Practice', run: () => practise(piece) },
  { icon: 'pencil', label: 'Edit', run: () => edit(piece.id) },
  ...(piece.stage === 'backlog'
    ? [
        {
          icon: 'flag' as const,
          label: 'Start learning',
          run: () => void moveTo([piece], 'learning'),
        },
      ]
    : []),
  ...(updates.available(piece)
    ? [
        {
          icon: 'rotate-cw' as const,
          label: 'Update score',
          run: () => void updateScore(piece),
        },
      ]
    : []),
  { icon: 'rotate-cw', label: 'Import again…', run: () => importer.value?.importAgain(piece) },
  { icon: 'list-checks', label: 'Select', run: () => chooseFrom(piece) },
  { icon: 'file', label: 'Details…', run: () => openDetails(piece) },
  { icon: 'download', label: 'Export…', run: () => openExport([piece]) },
  {
    icon: 'folder-input',
    label: 'Move to',
    value: stageLabel(piece.stage),
    sub: stageChoices(piece.stage, (to) => void moveTo([piece], to)),
  },
  ...(!searching.value && !filtering.value && shown.value.length > 1
    ? [
        {
          icon: 'arrow-down-up' as const,
          label: 'Change place',
          sub: orderChoices(piece),
        },
      ]
    : []),
  {
    icon: 'bookmark',
    label: 'Add to collection',
    value: collectionsValue(collectionNames(collections.value, piece.id)),
    sub: collectionChoices(collections.value, [piece], toggleIn),
    checklist: true,
  },
  { icon: 'x', label: 'Delete', warn: true, run: () => void deletePieces([piece]) },
]
/** From its menu: a failure is said in its preview. */
async function updateScore(piece: Piece) {
  await updates.update(piece)
  if (updates.failed.value !== piece.id) return
  pick(piece)
  previewing.value = true
}
const press = (piece: Piece) =>
  choosing.value ? toggle(piece) : pick(piece)
function practise(piece: Piece) {
  openPage('practice', props.frame, {
    props: { pieceId: piece.id, frame: props.frame, collectionId: props.collectionId },
  })
}
/** Opens a score, or `new`, in the editor. */
function edit(pieceId: string) {
  openPage('editor', props.frame, {
    props: { pieceId, frame: props.frame, collectionId: props.collectionId },
    // practice, opened from it, goes back here
    passing: true,
  })
}
/** Write a new score; an empty library first hears of importing one. */
async function write() {
  const guide = 'new-piece-empty-library'
  if (pieces.value.length === 0 && mayShowGuide(preferences, guide)) {
    dismissGuide(preferences, guide)
    const bring = await Dialogs.confirm({
      title: 'Bring in a score to practise',
      message:
        'New score is for writing music from scratch in the editor. To learn a score you already have, import it from a MusicXML file, photos of printed music or a PDF.',
      okButtonText: 'Import a score',
      cancelButtonText: 'Write a new score anyway',
    })
    if (bring) return choose()
  }
  edit('new')
}
// the piece whose details are open; kept while the dialog closes
const detailing = ref<Piece>()
const detailsOpen = ref(false)
function openDetails(piece: Piece) {
  detailing.value = piece
  detailsOpen.value = true
}
async function correctDetails(changes: DetailChanges, anyway: boolean) {
  const saved = await saveDetails(detailing.value!.id, changes, { scores, exporter }, { anyway })
  if (saved.kind === 'saved') libraryChanges.value++
  return saved
}
function deleteChosen() {
  const going = chosenPieces.value
  endChoosing()
  void deletePieces(going)
}

// the open collection's actions
const collectionSheet = ref(false)
async function startRenaming() {
  const c = collection.value
  if (!c) return
  let message = ''
  for (;;) {
    const answer = await Dialogs.prompt({
      title: 'Rename',
      message,
      defaultText: c.name,
      okButtonText: 'Rename',
      cancelButtonText: 'Cancel',
    })
    const name = answer.text?.trim()
    if (!answer.result || !name || name === c.name) return
    // a name in use says so and isn't saved
    if (!collectionNamed(collections.value, name, c.id))
      return renameCollection(c, name)
    message = `There's already a collection called ${name}`
  }
}
async function deleteCollection() {
  const c = collection.value
  if (c) await deleteOpenCollection(c)
}

const choose = () => importer.value?.choose()
</script>

<template>
  <Page
    actionBarHidden="true" androidOverflowEdge="bottom"
    @navigatedTo="shownn"
    @navigatingFrom="onLeaving"
  >
    <GridLayout rows="*, auto">
      <ScrollView ref="scroller">
        <StackLayout :class="['library', { 'library-choosing': choosing }]">
          <!-- a collection puts "‹ Collections" beside the buttons, and its
               name on a row of its own -->
          <GridLayout columns="*, auto" rows="auto, auto">
            <StackLayout
              v-if="collectionId"
              col="0"
              orientation="horizontal"
              class="library-back"
              accessible="true"
              accessibilityRole="button"
              accessibilityLabel="Collections"
              @tap="goBack(frame)"
            >
              <Icon name="chevron-left" :size="16" class="library-back-text" />
              <Label text="Collections" class="library-back-text library-back-label" />
            </StackLayout>
            <PlaceSwitch
              v-if="!collectionId"
              place="library"
              verticalAlignment="center"
              @go="openShared()"
            />
            <GridLayout v-else row="1" colSpan="2" columns="*, auto">
              <ScreenTitle
                :text="collection?.name ?? ''"
                textWrap="true"
                verticalAlignment="center"
              />
              <StarButton v-if="collection" col="1" :collection="collection" />
            </GridLayout>

            <Label
              v-if="choosing"
              col="1"
              text="Cancel"
              class="library-cancel"
              accessibilityRole="button"
              @tap="endChoosing"
            />
            <StackLayout v-else col="1" orientation="horizontal">
              <ProfileButton />
              <GridLayout
                :class="collection ? 'library-more-box' : 'library-more'"
                accessible="true"
                accessibilityRole="button"
                :accessibilityLabel="collection ? `More for ${collection.name}` : 'More'"
                @tap="collection ? (collectionSheet = true) : (moreOpen = true)"
              >
                <Icon name="ellipsis" :size="18" class="library-more-glyph" />
              </GridLayout>
              <GridLayout
                :class="['library-import', { pressed: importPressed }]"
                accessible="true"
                accessibilityRole="button"
                accessibilityLabel="Import"
                @tap="choose"
                @touch="onImportTouch"
              >
                <Icon name="plus" :size="22" class="library-import-glyph" />
              </GridLayout>
            </StackLayout>
          </GridLayout>

          <!-- choosing pieces takes the summary line -->
          <StackLayout
            v-if="choosing"
            orientation="horizontal"
            class="library-summary"
          >
            <Label :text="`${choosingTitle} · `" class="library-summary-text" />
            <!-- 44pt tall, pulled into the line -->
            <Label
              text="Select all"
              :class="['library-select-all', { off: allChosen }]"
              accessibilityRole="button"
              @tap="chooseAll"
            />
          </StackLayout>
          <Label
            v-else
            :text="bringing ? '' : pieces.length === 0 ? 'No scores yet' : summary"
            textWrap="true"
            class="library-summary library-summary-text"
          />

          <SearchField
            v-model="search"
            :placeholder="collectionId ? 'Search this collection' : 'Search yours and shared'"
            :disabled="pieces.length === 0"
            class="library-search"
          />
          <StageSwitch
            v-if="pieces.length > 0"
            v-model="stage"
            :counts="counts"
            class="library-stages"
          />
          <BrowseTools
            v-if="inView.length > 0"
            v-model="look"
            :filters="Object.keys(facets).length"
            :sort="sortLabel"
            class="library-tools"
            @filters="filtersOpen = true"
            @sort="sortOpen = true"
          />

          <InlineNotice
            v-if="headsUp && !searching && photoReader.maestros.length"
            heads-up
            icon="image"
            title="Photos and PDFs work too"
            body="Maestro can transcribe printed music from photos, screenshots or a PDF into a score you can practise."
            action="Show me"
            dismissible
            class="library-heads-up"
            @action="showPhotos"
            @dismiss="dismissHeadsUp"
          />
          <PendingPhotos
            v-if="loaded"
            class="library-pending"
            @open="importer?.openReading()"
            @add="importer?.openScore()"
            @choose="importer?.choosePhotos()"
            @sign-in="importer?.signInToCarryOn()"
          />
          <PendingExport v-if="loaded" class="library-pending" />
          <EmptyState
            v-if="bringing"
            icon="library-big"
            title="Bringing your scores"
            body="They show up here as they arrive."
            class="library-empty"
          />
          <template v-else-if="loaded && pieces.length === 0">
            <EmptyLibrary
              :photos="photoReader.maestros.length > 0"
              class="library-first"
            />
            <AppSections class="library-first" />
          </template>

          <template v-else-if="loaded">
            <StackLayout
              v-if="collection && inView.length === 0"
              class="library-collection-empty"
            >
              <GridLayout class="library-collection-tile">
                <Icon name="bookmark" :size="22" class="library-accent" />
              </GridLayout>
              <Label
                :text="`${collection.name} is empty`"
                textWrap="true"
                class="library-collection-empty-title"
              />
              <Label
                text="Add scores from your library. A score can be in several collections."
                textWrap="true"
                class="library-collection-empty-body"
              />
              <Button
                icon="plus"
                label="Add scores"
                class="library-collection-empty-action"
                @press="startAdding"
              />
            </StackLayout>
            <EmptyState
              v-else-if="shown.length === 0 && elsewhere.length === 0 && (searching || filtering)"
              icon="search"
              :title="searching ? `No scores match “${search.trim()}”` : 'No scores match'"
              :body="
                searching
                  ? 'Search looks at titles, composers, keys and collections.'
                  : 'Try fewer filters.'
              "
              :action="searching ? 'Clear search' : 'Clear filters'"
              class="library-empty"
              @action="((search = ''), (facets = {}))"
            />
            <EmptyState
              v-else-if="shown.length === 0 && elsewhere.length === 0"
              icon="library-big"
              :title="`No scores in ${stage === 'all' ? 'your library' : stageLabel(stage)}`"
              body="Pick another stage to see the rest of your library."
              action="Show all scores"
              class="library-empty"
              @action="stage = 'all'"
            />

            <!-- shortcut: every row stays a plain view, fine for hundreds of
                 pieces; move to a ListView for thousands -->
            <StackLayout
              v-if="shown.length > 0"
              ref="listed"
              :class="['library-list', `library-${look}`]"
              accessibilityLabel="Scores"
            >
              <GridLayout
                v-for="(row, i) in rows"
                :key="`${look}-${row[0]!.id}`"
                :columns="Array(across).fill('*').join(', ')"
                :class="
                  look !== 'pages' && {
                    'library-divider': i > 0,
                    'library-top': i === 0,
                    'library-end': i === rows.length - 1,
                  }
                "
              >
                <PieceTile
                  v-for="(piece, n) in row"
                  :key="piece.id"
                  :col="n"
                  :piece="piece"
                  :look="look"
                  :status="status(piece)"
                  :width="PAGE_TILE"
                  :playing="listen.now.value === piece.id"
                  :loading="listen.now.value === piece.id && listen.loading.value"
                  :current="picked?.id === piece.id"
                  :selected="choosing ? chosen.has(piece.id) || held(piece) : undefined"
                  :held="held(piece)"
                  :collections="collectionNames(collections, piece.id)"
                  :found="reason(piece)"
                  :words="searched"
                  @press="press(piece)"
                  @listen="hear(piece)"
                >
                  <template #menu>
                    <GridLayout
                      class="library-row-more"
                      accessible="true"
                      accessibilityRole="button"
                      :accessibilityLabel="`More for ${piece.title}`"
                      @tap="act(piece)"
                    >
                      <Icon name="ellipsis" :size="20" class="library-row-more-glyph" />
                    </GridLayout>
                  </template>
                </PieceTile>
              </GridLayout>
            </StackLayout>
            <template v-if="elsewhere.length">
              <GridLayout columns="*, auto" class="library-elsewhere">
                <Label text="From Shared" class="section" accessibilityRole="header" marginTop="0" verticalAlignment="center" />
                <Label
                  col="1"
                  :text="`See all ${countText(elsewhere.length)}`"
                  class="library-see-all"
                  accessibilityRole="button"
                  @tap="openShared(search.trim())"
                />
              </GridLayout>
              <StackLayout class="library-list library-more-list">
                <GridLayout
                  v-for="(piece, i) in elsewhere.slice(0, 3)"
                  :key="piece.id"
                  :class="{
                    'library-divider': i > 0,
                    'library-top': i === 0,
                    'library-end': i === Math.min(3, elsewhere.length) - 1,
                  }"
                >
                  <PieceTile
                    :piece="shared.guest(piece)"
                    :look="look === 'pages' ? 'lines' : look"
                    :owned="false"
                    status=""
                    :level="shared.levels(piece)"
                    :versions="shared.choicesOf(piece).length"
                    :words="searched"
                    :width="PAGE_TILE"
                    :playing="listen.now.value === shared.guest(piece).id"
                    :loading="listen.now.value === shared.guest(piece).id && listen.loading.value"
                    :current="pickedShared === piece"
                    @press="pick(shared.guest(piece))"
                    @listen="hear(shared.guest(piece))"
                  />
                </GridLayout>
              </StackLayout>
            </template>
          </template>
        </StackLayout>
      </ScrollView>
      <LetterStrip v-if="letters.length" :letters="letters" @jump="jumpTo" />

      <PiecePreview
        v-if="picked && previewing"
        :piece="picked"
        :at="pickedAt"
        :count="shown.length"
        :where="pickedShared ? undefined : whereIn(picked)"
        @close="previewing = false"
      >
        <SharedWhich v-if="pickedShared" :piece="pickedShared" :shared="shared" />
        <ScoreUpdate v-else :piece="picked" />
        <template #actions>
          <Button
            v-if="!pickedShared"
            kind="ghost"
            icon="folder-input"
            label="Move"
            @press="pickedStageSheet = true"
          />
        </template>
      </PiecePreview>
      <PlayerBar
        v-if="picked && !choosing"
        row="1"
        :piece="picked"
        :listen="listen"
        :line="pickedShared && shared.line(pickedShared)"
        :wrong="!!pickedShared && shared.failed.value === pickedShared.id"
        @listen="hear(picked)"
        @open="pickedShared ? shared.open(pickedShared, frame) : practise(picked)"
        @preview="previewing = true"
        @close="closePicked"
      >
        <SharedAdd v-if="pickedShared" :piece="pickedShared" :shared="shared" />
      </PlayerBar>
      <StackLayout class="library-overlay" isPassThroughParentEnabled="true">
        <SelectionBar
          v-if="choosing"
          :count="chosenPieces.length"
          :add-to="adding?.name"
          @stage="stageSheet = true"
          @collect="collectSheet = true"
          @export="openExport(chosenPieces)"
          @add="addChosen"
          @delete="deleteChosen"
        />
      </StackLayout>

      <!-- a Page holds one view, so the sheets' anchors sit here -->
      <ImportScore
        ref="importer"
        :write="!collectionId"
        @imported="onImported"
        @replaced="onReplaced"
        @open="(piece: Piece) => edit(piece.id)"
        @write="write"
      />
      <ChoiceSheet v-model:open="moreOpen" :items="moreItems" />
      <ChoiceSheet v-model:open="sortOpen" title="Sort by" :items="sortItems" />
      <FilterSheet
        v-model:open="filtersOpen"
        v-model:facets="facets"
        :pieces="entries"
        :search="search"
        :count="shown.length"
      />
      <ChoiceSheet
        v-model:open="collectSheet"
        title="Add to collection"
        :subtitle="chosenLine"
        :items="chosenCollections"
        boxes
      />
      <ChoiceSheet
        v-model:open="stageSheet"
        title="Move to"
        :subtitle="chosenLine"
        :items="chosenStages"
      />
      <ChoiceSheet
        v-model:open="pickedStageSheet"
        title="Move to"
        :subtitle="picked?.title"
        :items="pickedStages"
      />
      <PieceActions
        v-model:open="actionsOpen"
        :piece="acting"
        :record="acting && records.get(acting.id)"
        :items="acting ? pieceMenu(acting) : []"
      />
      <DetailsDialog
        v-if="detailing"
        v-model:open="detailsOpen"
        :details="detailTexts(detailing)"
        :quarters="detailing.facts?.tempo?.quarters"
        :save="correctDetails"
        @editor="edit(detailing.id)"
      />
      <CollectionSheet
        v-if="collection"
        v-model:open="collectionSheet"
        :collection="collection"
        :count="collectionCount"
        :select-hint="selectHint"
        @rename="startRenaming"
        @add="startAdding"
        @select="startChoosing"
        @delete="deleteCollection"
      />
    </GridLayout>
  </Page>
</template>

<style>
.library {
  padding: 16 16 24 16;
}
.library-pending {
  margin-top: 24;
}
.library-heads-up {
  margin-top: 18;
}
.library-choosing {
  padding-bottom: 96;
}
.library-back {
  height: 44;
  margin-left: -4;
  vertical-align: center;
}
.library-back-text {
  vertical-align: center;
  color: var(--accent);
}
.library-back-label {
  margin-left: 4;
  font-family: Figtree-SemiBold;
  font-size: 17;
}
.library-cancel {
  height: 44;
  vertical-align: center;
  font-family: Figtree-SemiBold;
  font-size: 16;
  color: var(--accent);
}
.library-more,
.library-more-box {
  width: 44;
  height: 44;
  margin-left: 12;
  border-radius: 8;
  vertical-align: center;
}
.library-more-box {
  border-width: 1;
  border-color: var(--hair);
  background-color: var(--card);
}
.library-more-glyph {
  horizontal-align: center;
  vertical-align: center;
  color: var(--ink);
}
.library-import {
  width: 44;
  height: 44;
  margin-left: 12;
  border-radius: 8;
  background-color: var(--accent);
  vertical-align: center;
}
.library-import.pressed {
  background-color: var(--accent-pressed);
}
.library-import-glyph {
  horizontal-align: center;
  vertical-align: center;
  color: var(--on-accent);
}
.library-summary {
  margin-top: 8;
}
.library-summary-text {
  font-size: 15;
  color: var(--ink-2);
  vertical-align: center;
}
.library-select-all {
  height: 44;
  margin: -12 0;
  vertical-align: center;
  font-family: Figtree-SemiBold;
  font-size: 15;
  color: var(--accent);
}
.library-select-all.off {
  opacity: 0.4;
}
.library-search {
  margin-top: 16;
}
.library-stages {
  margin-top: 16;
}
.library-tools {
  margin-top: 12;
}
.library-elsewhere {
  margin-top: 24;
}
.library-see-all {
  height: 44;
  vertical-align: center;
  font-family: Figtree-SemiBold;
  font-size: 15;
  color: var(--accent);
}
.library-list.library-more-list {
  margin-top: 4;
}
.library-first {
  margin-top: 28;
}
.library-accent {
  horizontal-align: center;
  vertical-align: center;
  color: var(--accent);
}
.library-collection-empty {
  margin-top: 24;
  padding: 48 24;
  border-radius: 12;
  border-width: 1;
  border-color: var(--hair);
  background-color: var(--card);
  box-shadow: var(--elevation-rest);
}
.library-collection-tile {
  width: 48;
  height: 48;
  border-radius: 12;
  background-color: var(--accent-soft);
  horizontal-align: center;
}
.library-collection-empty-title {
  margin-top: 16;
  text-align: center;
  font-family: Figtree-Bold;
  font-size: 18;
  color: var(--ink);
}
.library-collection-empty-body {
  margin-top: 8;
  text-align: center;
  font-size: 15;
  color: var(--ink-2);
}
.library-collection-empty-action {
  margin-top: 20;
  horizontal-align: center;
}
.library-empty {
  margin-top: 64;
}
.library-list {
  margin-top: 16;
  border-radius: 12;
  border-width: 1;
  border-color: var(--hair);
  background-color: var(--card);
}
/* pages stand on the page itself */
.library-list.library-pages {
  margin-top: 12;
  border-width: 0;
  background-color: transparent;
}
/* the wash of a picked piece follows the list's corners */
.library-top .piece-tile-on {
  border-radius: 11 11 0 0;
}
.library-end .piece-tile-on {
  border-radius: 0 0 11 11;
}
.library-top.library-end .piece-tile-on {
  border-radius: 11;
}
.library-divider {
  border-top-width: 1;
  border-color: var(--hair);
}
.library-row-more {
  width: 44;
  height: 44;
  border-radius: 8;
}
.library-row-more-glyph {
  horizontal-align: center;
  vertical-align: center;
  color: var(--ink-2);
}
.library-overlay {
  vertical-align: bottom;
}
</style>
