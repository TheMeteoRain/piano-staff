<script lang="ts">
/** the piece whose score was opened right after its import: the Library shows
 * it when the learner comes back */
let opened: string | undefined
</script>

<script setup lang="ts">
// The library: the learner's pieces, browsed (widgets/browse) by their first
// lines, first pages or names, with a search over every stage, the stage
// switch (Learning, the default, Backlog, Done, All; in the URL as ?stage=),
// filters and a sort. Its title is also the way to Shared; under a search
// here come the best few pieces of Shared that match. Pressing a piece puts
// it in the player bar, with Open; pressing it twice opens it.
// Then the empty library before the first import,
// and importing by button or by dropping a file anywhere on the window; the
// piece just imported is shown at its stage (Backlog) and picked.
// Select turns on choosing pieces: they get checkboxes, the header offers
// Select all and Cancel, and a bar at the bottom moves the chosen ones to a
// stage, adds them to a collection, exports or deletes them. A piece's own
// menu (a dropdown, a bottom sheet on a phone) practises, selects,
// edits, corrects its details, exports,
// moves it to a stage or deletes it; on desktop a piece can also be dragged
// onto the stage switch. Every move
// and deletion shows a toast with Undo. New piece opens the
// score editor with the New piece dialog; with an empty Library it first
// offers the helper guide that steers to Import. Backlog sorts by Recently added. Pieces are
// dragged into the learner's own order (My order), which collections open in.
// A piece from Shared whose score has a newer version there says Update
// available, once the pieces are on screen and Shared's list is read.
// After the first MusicXML import a heads-up says photos and PDFs work too.
// A collection (/collections/<id>) is the same page over its pieces:
// "‹ Collections" above its name as the title, with a ⋯ menu (Rename
// inline, Delete collection; in one column it sits with the header's actions
// and also adds pieces and selects; on a phone a sheet), the
// stages counted inside it (opening on All), and Add pieces, which chooses
// pieces from the whole Library to add to it, on
// the collection's own page (the pieces already in it show checked and
// can't be changed); an empty one says so. Choosing pieces ends on any
// navigation (another collection, the Library, back and forward).
// A piece's menu and the choosing bar add pieces to collections.
import {
  computed,
  nextTick,
  onBeforeUnmount,
  onMounted,
  ref,
  useTemplateRef,
  watch,
} from 'vue'
import { RouterLink, useRoute, useRouter } from 'vue-router'
import {
  collectionNames,
  collectionsValue,
  collectionNamed,
  collectionPieces,
  collectionSummary,
  addedLabel,
  detailTexts,
  factsLine,
  pieceFacts,
  fileLetter,
  find,
  findable,
  holds,
  initials,
  librarySummary,
  matchReason,
  practisedLabel,
  searchWords,
  libraryView,
  STAGES,
  stageCounts,
  stageLabel,
  stageSort,
  placesFor,
  reordered,
  withAt,
  type Collection,
  type DetailChanges,
  type Facets,
  type LibrarySort,
  type LibraryStage,
  type Piece,
  type PieceStage,
  type PracticeByPiece,
  maestroOf,
} from '@piano-staff/core'
import { readMissingFacts, saveDetails } from '@piano-staff/core/score-edit'
import { pieceMusic } from '@/entities/music'
import { DetailsDialog } from '@/entities/piece'
import {
  ExportDialog,
  PendingExport,
  openExport,
  useExportDialog,
} from '@/features/export-pieces'
import {
  collectionChoices,
  useCollections,
} from '@/features/collections'
import { ImportScore, KeptRemovedToast, PendingPhotos } from '@/features/import-score'
import {
  StageToast,
  stageChoices,
  useDelete,
  useMoveStage,
  useStageToast,
} from '@/features/move-stage'
import {
  BrowseView,
  PlaceSwitch,
  ScoreUpdate,
  SharedAction,
  SharedWhich,
  BrowseSkeleton,
  UpdateQuestion,
  useBrowse,
  useScoreUpdate,
  useShared,
  type BrowseItem,
} from '@/widgets/browse'
import { useAdapters } from '@/shared/adapters'
import { useGuides } from '@/shared/lib/guides'
import { libraryChanges } from '@/shared/lib/library-changes'
import { notFound } from '@/shared/lib/not-found'
import { usePreference } from '@/shared/lib/preferences'
import { useOnPhone } from '@/shared/lib/on-phone'
import { useWaitShown } from '@/shared/lib/wait-shown'
import { RAIL_WIDTH, useShellWidth } from '@/shared/lib/shell'
import { Button } from '@/shared/ui/button'
import { ChoiceMenu, ChoiceSheet } from '@/shared/ui/choice'
import { EmptyState } from '@/shared/ui/empty-state'
import { GuideDialog } from '@/shared/ui/guide'
import { Icon } from '@/shared/ui/icon'
import { InlineNotice } from '@/shared/ui/inline-notice'
import CollectionSheet from './CollectionSheet.vue'
import EmptyLibrary from './EmptyLibrary.vue'
import { MoreMenu, type MenuItem } from '@/shared/ui/more-menu'
import PieceActions from './PieceActions.vue'
import SelectionBar from './SelectionBar.vue'
import NewPieceButton from './NewPieceButton.vue'
import StageSwitch from './StageSwitch.vue'
import StartDrill from './StartDrill.vue'

const { scores, practice, exporter, openedFiles, photoReader } = useAdapters()
const { deletePieces, deleteCollection: deleteOpenCollection } = useDelete()
const profileName = usePreference('profileName')
const router = useRouter()
const route = useRoute()
const importer = useTemplateRef('importer')
const guides = useGuides()

const pieces = ref<Piece[]>([])
const records = ref<PracticeByPiece>(new Map())
const loaded = ref(false)
const waiting = useWaitShown(() => !loaded.value)
const search = ref('')
const facets = ref<Facets>({})
const {
  list: collections,
  toggle: toggleIn,
  arrange: arrangeIn,
  rename: renameCollection,
  star,
  loaded: collectionsLoaded,
  refresh: refreshCollections,
} = useCollections()
// the collection open (/collections/<id>), once the collections are read
const collectionId = computed(() =>
  route.name === 'collection' ? String(route.params.collection) : undefined,
)
const collection = computed(() =>
  collections.value.find((c) => c.id === collectionId.value),
)
/** the pieces the page is over: the library's, or the open collection's
 * (the whole library while adding pieces to it) */
const inView = computed(() =>
  collection.value && !adding.value
    ? collectionPieces(collection.value, pieces.value)
    : pieces.value,
)
const STAGE_VALUES: string[] = ['all', ...STAGES.map((s) => s.value)]
// the stage is in the URL, so back and forward and links keep it; the
// Library opens on Learning, a collection on All, and the URL stays plain
const defaultStage = computed<LibraryStage>(() =>
  collectionId.value ? 'all' : 'learning',
)
const stage = computed<LibraryStage>({
  get: () => {
    const asked = String(route.query.stage ?? '')
    return STAGE_VALUES.includes(asked)
      ? (asked as LibraryStage)
      : defaultStage.value
  },
  set: (next) => {
    const to = router.resolve({
      query: {
        ...route.query,
        stage: next === defaultStage.value ? undefined : next,
      },
    })
    ownRoute = to.fullPath
    void router.push(to)
  },
})
// the page's own stage changes keep choosing pieces; any other navigation
// (the sidebar, a chip, back and forward) ends it with nothing done
let ownRoute: string | undefined
watch(
  () => route.fullPath,
  (path) => {
    if (choosing.value && path !== ownRoute) endChoosing()
    ownRoute = undefined
  },
)
// a collection opens in its own order, and so does a stage of the Library once
// the learner put it in one, until they pick another sort there
const ownOrder = usePreference('ownOrder')
const ordered = (s: LibraryStage) => ownOrder.value.split(',').includes(s)
function keepOrdered(s: LibraryStage, on: boolean) {
  const others = ownOrder.value.split(',').filter((o) => o && o !== s)
  ownOrder.value = [...others, ...(on ? [s] : [])].join(',')
}
const picked = ref<LibrarySort>()
watch([stage, collectionId], () => (picked.value = undefined))
const sort = computed<LibrarySort>({
  get: () =>
    picked.value ??
    (inCollection.value || (!collectionId.value && ordered(stage.value))
      ? 'order'
      : stageSort(stage.value)),
  set: (next) => {
    picked.value = next
    if (!collectionId.value) keepOrdered(stage.value, next === 'order')
  },
})
/** the collection whose own pieces and order are on show */
const inCollection = computed(() => (adding.value ? undefined : collection.value))
const announcement = ref('')

const SORTS = [
  { value: 'order', label: 'My order' },
  { value: 'practised', label: 'Last practised' },
  { value: 'added', label: 'Recently added' },
  { value: 'title', label: 'Title' },
  { value: 'composer', label: 'Composer' },
]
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
const searching = computed(() => search.value.trim() !== '')
// a search looks through every stage, whichever one was open
const searchStage = ref<LibraryStage>('all')
watch(searching, () => (searchStage.value = 'all'))
const stageShown = computed<LibraryStage>({
  get: () => (searching.value ? searchStage.value : stage.value),
  set: (next) => (searching.value ? (searchStage.value = next) : (stage.value = next)),
})
const counts = computed(() => stageCounts(found.value))
const shown = computed(() =>
  libraryView(
    found.value,
    { search: '', stage: stageShown.value, sort: sort.value },
    records.value,
    !!inCollection.value,
  ),
)
const letters = computed(() => {
  const by = sort.value
  return by === 'title' || by === 'composer'
    ? shown.value.map((p) => fileLetter(findable(p), by))
    : undefined
})
const updates = useScoreUpdate()
/** at the end of a piece's line: an update of its score, its stage in a
 * list of several, else when it was last practised or added */
function status(piece: Piece) {
  if (updates.available(piece)) return 'Update available'
  if (stageShown.value === 'all') return stageLabel(piece.stage)
  const at = records.value.get(piece.id)?.practisedAt
  return at ? practisedLabel(at).split(', ')[0]! : addedLabel(piece.createdAt)
}
const item = (piece: Piece): BrowseItem => ({
  id: piece.id,
  title: piece.title,
  composer: piece.composer,
  music: pieceMusic(piece, { scores, exporter }),
  status: status(piece),
  update: updates.available(piece),
  tags: findable(piece).visibility,
  collections: collectionNames(collections.value, piece.id),
  key: piece.facts?.keys[0],
  bars: piece.bars,
  facts: (read) =>
    pieceFacts(piece, {
      read,
      record: records.value.get(piece.id),
      collections: collectionNames(collections.value, piece.id),
    }),
  found: searching.value
    ? matchReason(
        findable(piece, collectionNames(collections.value, piece.id)),
        searchWords(search.value),
      )
    : undefined,
})
/** the list as a drop would leave it, while a piece is dragged over it */
const arranged = computed(() =>
  dragged.value && dropAt.value !== undefined
    ? withAt(shown.value, dragged.value, dropAt.value)
    : shown.value,
)
const items = computed(() => arranged.value.map(item))

// under a search in the Library, the best few pieces of Shared not in it yet
const shared = useShared()
watch(searching, (on) => on && void shared.load())
const elsewhere = computed(() =>
  searching.value && !collectionId.value && !choosing.value
    ? find(shared.pieces.value, search.value, facets.value).filter((p) => !shared.ownOf(p))
    : [],
)
const more = computed(() => elsewhere.value.slice(0, 3).map(shared.item))

const byId = computed(() => new Map(pieces.value.map((p) => [p.id, p])))
const browse = useBrowse({
  order: () => [...items.value, ...more.value],
  find: (id) => {
    const piece = byId.value.get(id)
    if (piece) return item(piece)
    const free = shared.pieceOf(id)
    return free && shared.item(free)
  },
})
/** where the learner is in a piece, for the player bar */
function whereIn(piece: Piece) {
  const record = records.value.get(piece.id)
  return record ? `Measure ${record.bar} of ${record.lastBar}` : 'Not started yet'
}
const factsOf = (piece: Piece) =>
  [
    piece.bars && `${piece.bars} ${piece.bars === '1' ? 'measure' : 'measures'}`,
    factsLine(piece.facts),
    piece.arranger && `arr. ${piece.arranger}`,
  ]
    .filter(Boolean)
    .join(' · ')
// another place starts afresh
watch(collectionId, () => {
  browse.close()
  search.value = ''
  facets.value = {}
})
// choosing pieces: the chosen ones by id
const choosing = ref(false)
const chosen = ref(new Set<string>())
const summary = computed(() =>
  searching.value || Object.keys(facets.value).length
    ? `${shown.value.length} of ${inView.value.length} ${inView.value.length === 1 ? 'score' : 'scores'}`
    : collection.value
    ? collectionSummary(collectionCount.value)
    : librarySummary(pieces.value, records.value, new Date(), stage.value),
)
// how many of the open collection's pieces are in the library
const collectionCount = computed(() =>
  collection.value ? collectionPieces(collection.value, pieces.value).length : 0,
)
// the phone's sheet of the open collection's actions
const collectionSheet = ref(false)

// renaming the open collection in place of its title: Enter saves, Esc
// cancels; a name in use says so and isn't saved
const renamingCollection = ref(false)
const newName = ref('')
const nameField = useTemplateRef<HTMLInputElement>('nameField')
const nameTaken = computed(() =>
  collection.value && collectionNamed(collections.value, newName.value, collection.value.id)
    ? `There's already a collection called ${newName.value.trim()}`
    : '',
)
async function startRenaming() {
  if (!collection.value) return
  newName.value = collection.value.name
  renamingCollection.value = true
  await nextTick()
  nameField.value?.select()
}
async function saveName() {
  const c = collection.value
  if (!renamingCollection.value || !c) return
  if (!newName.value.trim() || nameTaken.value) return
  renamingCollection.value = false
  if (newName.value.trim() !== c.name) await renameCollection(c, newName.value)
}
async function deleteCollection() {
  const c = collection.value
  if (!c) return
  // the Collections screen shows the toast; leaving first, as this page's
  // address leads nowhere once the collection is gone
  await router.push({ name: 'collections' })
  await deleteOpenCollection(c)
}
// deleted meanwhile in another tab or on another device
const collectionGone = computed(
  () => !!collectionId.value && collectionsLoaded.value && !collection.value,
)
watch(
  collectionGone,
  async (gone) => {
    if (!gone) return
    // one just made in another tab is not in the list read before
    await refreshCollections()
    if (collectionGone.value) void router.replace(notFound(route))
  },
  { immediate: true },
)
const shellWidth = useShellWidth()
const narrow = computed(() => shellWidth.value < RAIL_WIDTH)
const collectionMenu = computed<MenuItem[]>(() => [
  { icon: 'pencil', label: 'Rename', run: () => void startRenaming() },
  ...(narrow.value
    ? [
        { icon: 'plus' as const, label: 'Add pieces', run: startAdding },
        {
          icon: 'list-checks' as const,
          label: 'Select',
          disabled: !!selectHint.value,
          run: startChoosing,
        },
      ]
    : []),
  {
    icon: 'trash-2',
    label: 'Delete collection',
    group: true,
    warn: true,
    run: () => void deleteCollection(),
  },
])

// Add pieces: choosing from the whole Library on the collection's page,
// on All; the pieces already in it can't be chosen
const adding = ref<Collection>()
const toast = useStageToast()
function startAdding() {
  const c = collection.value
  if (!c) return
  startChoosing()
  adding.value = c
  if (stage.value !== 'all') stage.value = 'all'
}
const held = (piece: Piece) =>
  !!adding.value && holds(adding.value, [piece.id]) === true
const isChosen = (id: string) => chosen.value.has(id) || isHeld(id)
const isHeld = (id: string) => !!adding.value && holds(adding.value, [id]) === true
async function addChosen() {
  const c = adding.value
  const added = chosenPieces.value
  if (!c || added.length === 0) return
  await toggleIn(c, added, true)
  endChoosing()
  const key = Date.now()
  toast.value = {
    message: `${added.length === 1 ? added[0]!.title : `${added.length} pieces`} added to ${c.name}`,
    icon: 'bookmark',
    key,
    undo: async () => {
      if (toast.value?.key === key) toast.value = undefined
      await toggleIn(collections.value.find((x) => x.id === c.id) ?? c, added, false)
    },
  }
}
// the Add to collection checklist for the chosen pieces
const chosenCollections = computed(() =>
  collectionChoices(collections.value, chosenPieces.value, toggleIn),
)
const collectSheet = ref(false)

async function refresh() {
  const [list, practised] = await Promise.all([scores.list(), practice.list()])
  records.value = new Map(practised.map((r) => [r.pieceId, r]))
  pieces.value = list
  loaded.value = true
  void updates.look(list)
  // pieces whose score isn't read for its details yet (just added)
  // show them once read
  if ((await readMissingFacts(list, { scores, exporter })).length) void refresh()
}

// a change from another device
watch(libraryChanges, refresh)

async function onImported(piece: Piece) {
  // the first MusicXML import, before any piece read from photos
  if (
    piece.source === 'file' &&
    !pieces.value.some((p) => maestroOf(p) !== undefined)
  )
    guides.offer('photos-and-pdfs')
  announcement.value = `${piece.title} was added to your library`
  libraryChanges.value++
  await refresh()
  // one being opened is shown when the learner comes back
  if (opened !== piece.id) await show(piece)
}

/** Brings a piece into the list, at its stage and with nothing filtered, and
 * picks it. */
async function show(piece: Piece) {
  search.value = ''
  facets.value = {}
  if (!collectionId.value && stage.value !== 'all' && stage.value !== piece.stage)
    await router.replace({
      query: { ...route.query, stage: piece.stage === defaultStage.value ? undefined : piece.stage },
    })
  browse.select(item(piece))
}

/** Open score at the end of a reading: the editor, which opens To check
 * when there are measures to look at */
function onOpen(piece: Piece) {
  opened = piece.id
  void router.push({ name: 'edit-piece', params: { piece: piece.id } })
}

const selectHint = computed(() =>
  pieces.value.length === 0
    ? 'Nothing to select yet'
    : onShow.value.length === 0
      ? 'No pieces here yet'
      : undefined,
)
// while choosing, the list runs on to the bottom of the window (to the tab bar
// on a phone) behind the floating bar, and scrolls its last pieces clear of it
const underChoosingBar = computed(() => [
  'mb-[calc(-1*var(--under-main))]',
  phone.value
    ? // room for the tab bar (main ends 4px short of the window), also when the page scrolls
      "[--list-end:108px] after:h-[calc(var(--tab-bar)+env(safe-area-inset-bottom)-4px)] after:shrink-0 after:content-['']"
    : '[--list-end:152px] @rail/shell:[--list-end:96px]',
])
function startChoosing() {
  // the picked piece waits behind the choosing bar, and its bar comes back after
  browse.listen.stop()
  browse.showPage(false)
  chosen.value = new Set()
  choosing.value = true
}
const choosingTitle = computed(() =>
  adding.value ? `Add to ${adding.value.name}` : 'Choose pieces',
)
function endChoosing() {
  choosing.value = false
  adding.value = undefined
}
// Select in a piece's menu: choosing starts with that piece
function chooseFrom(piece: Piece) {
  startChoosing()
  toggle(piece)
}
function toggle(piece: Piece) {
  if (held(piece)) return
  const next = new Set(chosen.value)
  if (!next.delete(piece.id)) next.add(piece.id)
  chosen.value = next
  // taking the last one off ends choosing; Add pieces keeps its own Cancel
  if (next.size === 0 && !adding.value) endChoosing()
}
const onShow = shown
const chosenPieces = computed(() => onShow.value.filter((p) => chosen.value.has(p.id)))
const choosable = computed(() => onShow.value.filter((p) => !held(p)))
const allChosen = computed(() => choosable.value.every((p) => chosen.value.has(p.id)))
function chooseAll() {
  chosen.value = new Set(choosable.value.map((p) => p.id))
}
// a piece filtered out of sight is no longer chosen
watch(onShow, (list) => {
  const ids = new Set(list.map((p) => p.id))
  if ([...chosen.value].some((id) => !ids.has(id)))
    chosen.value = new Set([...chosen.value].filter((id) => ids.has(id)))
})
const exportOpen = useExportDialog()
// capture: seen before an open dialog closes on the same Escape
function onKey(e: KeyboardEvent) {
  if (e.key !== 'Escape' || !choosing.value || exportOpen.value) return
  // spent here, so it doesn't close the picked piece too; an open sheet still needs it
  if (!document.querySelector('[role=dialog]')) e.preventDefault()
  endChoosing()
}
const phone = useOnPhone()
/** the last press chose or let go of a piece, so a double click ending in it opens nothing */
let toggled = false
function press(pressed: BrowseItem) {
  const piece = byId.value.get(pressed.id)
  toggled = choosing.value
  if (choosing.value && piece) toggle(piece)
  else if (!choosing.value) browse.select(pressed)
}
function openItem({ id }: BrowseItem) {
  if (choosing.value || toggled) return
  const piece = byId.value.get(id)
  const free = shared.pieceOf(id)
  if (piece) practise(piece)
  else if (free) shared.open(free)
}
// the phone's sheet draws Edit with a pencil, the desktop menu with a note
const pieceMenu = (piece: Piece): MenuItem[] => [
  { icon: 'play', label: 'Practice', run: () => practise(piece) },
  ...(piece.stage === 'backlog'
    ? [{ icon: 'flag' as const, label: 'Start learning', run: () => startLearning(piece) }]
    : []),
  ...(updates.available(piece)
    ? [{ icon: 'rotate-cw' as const, label: 'Update score', run: () => void updateScore(piece) }]
    : []),
  { icon: phone.value ? 'pencil' : 'music', label: 'Edit', key: 'E', run: () => edit(piece) },
  { icon: 'list-checks', label: 'Select', run: () => chooseFrom(piece) },
  { icon: 'file', label: 'Details…', run: () => openDetails(piece) },
  { icon: 'download', label: 'Export…', run: () => openExport([piece]) },
  {
    icon: 'folder-input',
    label: 'Move to',
    value: stageLabel(piece.stage),
    group: true,
    sub: stageChoices(piece.stage, (to) => void moveTo([piece], to)),
  },
  ...(canOrder.value && shown.value.length > 1
    ? [{ icon: 'arrow-down-up' as const, label: 'Change place', sub: orderChoices(piece) }]
    : []),
  {
    icon: 'bookmark',
    label: 'Add to collection',
    value: phone.value
      ? collectionsValue(collectionNames(collections.value, piece.id))
      : undefined,
    sub: collectionChoices(collections.value, [piece], toggleIn),
    subWidth: 250,
    checklist: true,
  },
  { icon: 'x', label: 'Delete', group: true, warn: true, run: () => void deletePieces([piece]) },
]
/** From a piece's menu; its page says what went wrong. */
async function updateScore(piece: Piece) {
  await updates.update(piece)
  if (updates.failed.value !== piece.id) return
  browse.select(item(piece))
  browse.showPage(true)
}
/** the piece whose actions sheet (phone) or right-click menu is open, as stored now */
const actingId = ref<string>()
const acting = computed(() => pieces.value.find((p) => p.id === actingId.value))
const actionsOpen = ref(false)
function act(piece: Piece) {
  actingId.value = piece.id
  actionsOpen.value = true
}
const pointerMenu = useTemplateRef('pointerMenu')
/** a right click on a piece does what its ⋯ does; while choosing there is no ⋯ */
function onPieceMenu(e: MouseEvent, { id }: BrowseItem) {
  e.preventDefault()
  const piece = byId.value.get(id)
  if (choosing.value || !piece) return
  if (phone.value) return act(piece)
  actingId.value = id
  pointerMenu.value?.openAt(e)
}

function practise(piece: Piece) {
  void router.push({ name: 'practice-piece', params: { piece: piece.id } })
}
function edit(piece: Piece) {
  void router.push({ name: 'edit-piece', params: { piece: piece.id } })
}
function writeNewPiece() {
  void router.push({ name: 'edit-piece', params: { piece: 'new' } })
}
function newPiece() {
  if (!(pieces.value.length === 0 && guides.offer('new-piece-empty-library')))
    writeNewPiece()
}

const guideOpen = computed({
  get: () => guides.showing.value === 'new-piece-empty-library',
  set: (on) => {
    if (!on) guides.dismiss('new-piece-empty-library')
  },
})
const headsUp = computed(
  () => !!photoReader && guides.showing.value === 'photos-and-pdfs',
)
function showPhotos() {
  guides.dismiss('photos-and-pdfs')
  importer.value?.choose(true)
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
  if (saved.kind === 'saved') {
    libraryChanges.value++
    await refresh()
  }
  return saved
}
const { moveTo, arrange } = useMoveStage(refresh)
function startLearning(piece: Piece) {
  void moveTo([piece], 'learning')
}
// the chosen pieces' stage when they share one
const chosenStage = computed(() => {
  const stages = new Set(chosenPieces.value.map((p) => p.stage))
  return stages.size === 1 ? [...stages][0] : undefined
})
const chosenStages = computed(() =>
  stageChoices(chosenStage.value, (to) => void moveTo(chosenPieces.value, to)),
)
const stageSheet = ref(false)

// dragging a card onto the stage switch (desktop, fine pointers)
const fine = window.matchMedia('(pointer: fine)').matches
const dragged = ref<Piece>()
// nothing follows the cursor: the list outlines where the piece would go
const noImage = new Image()
noImage.src = 'data:image/gif;base64,R0lGODlhAQABAIAAAAAAAP///yH5BAEAAAAALAAAAAABAAEAAAIBRAA7'
const PIECE_TYPE = 'application/x-piano-staff-piece'
function onDrag(e: DragEvent, { id }: BrowseItem) {
  const piece = byId.value.get(id)!
  e.dataTransfer?.setData(PIECE_TYPE, piece.id)
  if (e.dataTransfer) e.dataTransfer.effectAllowed = 'move'
  e.dataTransfer?.setDragImage(noImage, 0, 0)
  dragged.value = piece
}
function endDrag() {
  dragged.value = undefined
  dropAt.value = undefined
}
function onSwitchDrop(to: PieceStage) {
  const piece = dragged.value
  endDrag()
  if (piece) void moveTo([piece], to)
}

// the learner's own order: a piece dragged to a place in the list, of its own
// stage or one opened by holding it over the switch, or moved with its menu
const dropAt = ref<number>()
const canOrder = computed(
  () => !searching.value && !choosing.value && !Object.values(facets.value).some(Boolean),
)
watch(
  stageShown,
  (now) => {
    if (!dragged.value || !canOrder.value) return
    // it stays in the list, where the browser needs it for the drag to go on
    dropAt.value = now === 'all' || now === dragged.value.stage ? undefined : 0
  },
  { flush: 'sync' },
)
let putting = false
async function onPut() {
  const piece = dragged.value
  if (!piece || dropAt.value === undefined) return endDrag()
  // shown where it was dropped until it is stored there
  putting = true
  try {
    await putAt(piece, arranged.value)
  } finally {
    putting = false
    endDrag()
  }
}
/** Stores the list on show in this order, `piece` having moved in it. */
async function putAt(piece: Piece, list: Piece[]) {
  const on = stageShown.value
  const stageTo = on !== 'all' && on !== piece.stage ? on : undefined
  if (!stageTo && list.every((p, i) => p.id === shown.value[i]?.id)) return
  const c = inCollection.value
  const was = sort.value
  // from another sort the whole list takes on the order it has on show
  const taken = was !== 'order'
  const places = c ? [] : placesFor(list, taken ? undefined : piece.id)
  const moved = places.map(({ piece: p, place }) => ({
    piece: p,
    to: { place, ...(p.id === piece.id && stageTo ? { stage: stageTo } : {}) },
  }))
  if (stageTo && !moved.some((m) => m.piece.id === piece.id))
    moved.push({ piece, to: { stage: stageTo } as (typeof moved)[number]['to'] })
  if (c) await arrangeIn(c, reordered(c.pieceIds, list.map((p) => p.id)))
  await arrange(
    moved,
    stageTo
      ? `${piece.title} moved to ${stageLabel(stageTo)}`
      : taken
        ? `${c?.name ?? (on === 'all' ? 'Library' : stageLabel(on))} is now in your own order`
        : undefined,
    async () => {
      if (c) await arrangeIn(c, c.pieceIds)
      if (!taken) return
      if (stageShown.value === on) sort.value = was
      else if (!c) keepOrdered(on, false)
    },
  )
  if (taken) sort.value = 'order'
  announcement.value = `${piece.title} moved to place ${list.indexOf(piece) + 1} of ${list.length}`
}
/** where a piece's menu can move it in the list */
function orderChoices(piece: Piece) {
  const at = shown.value.findIndex((p) => p.id === piece.id)
  const last = shown.value.length - 1
  return [
    { label: 'To the top', to: 0, on: at > 1 },
    { label: 'Up', to: at - 1, on: at > 0 },
    { label: 'Down', to: at + 1, on: at < last },
    { label: 'To the end', to: last, on: at < last - 1 },
  ]
    .filter((c) => c.on)
    .map(({ label, to }) => ({
      label,
      run: () => void putAt(piece, withAt(shown.value, piece, to)),
    }))
}
function deleteChosen() {
  const going = chosenPieces.value
  endChoosing()
  void deletePieces(going)
}

// a score file (or photos) dropped anywhere on the window is imported,
// never opened by the browser in place of the app
const dragging = ref(false)
let dragDepth = 0
const hasFiles = (e: DragEvent) => !!e.dataTransfer?.types.includes('Files')
function onDragEnter(e: DragEvent) {
  if (!hasFiles(e)) return
  dragDepth++
  dragging.value = true
}
function onDragOver(e: DragEvent) {
  if (hasFiles(e)) e.preventDefault()
}
function onDragLeave(e: DragEvent) {
  if (!hasFiles(e)) return
  dragDepth = Math.max(0, dragDepth - 1)
  if (dragDepth === 0) dragging.value = false
}
function onDrop(e: DragEvent) {
  if (!hasFiles(e)) return
  e.preventDefault()
  dragDepth = 0
  dragging.value = false
  const files = [...e.dataTransfer!.files]
  // photos and PDFs of printed music go to Import from photos and PDF
  const printed = files.filter(
    (f) => f.type.startsWith('image/') || f.type === 'application/pdf' || /\.pdf$/i.test(f.name),
  )
  if (printed.length) void importer.value?.addFiles(printed)
  else if (files[0]) void importer.value?.importFile(files[0])
}
const DRAG_EVENTS = {
  dragenter: onDragEnter,
  dragover: onDragOver,
  dragleave: onDragLeave,
  drop: onDrop,
} as const

let stopOpened: (() => void) | undefined
onMounted(() => {
  void refresh().then(() => {
    const piece = opened && byId.value.get(opened)
    opened = undefined
    if (piece) return show(piece)
  })
  // the desktop app opened with a score imports it
  stopOpened = openedFiles?.((file) => void importer.value?.importFile(file))
  window.addEventListener('keydown', onKey, true)
  for (const [name, handler] of Object.entries(DRAG_EVENTS))
    window.addEventListener(name, handler as EventListener)
})
onBeforeUnmount(() => {
  stopOpened?.()
  guides.close('photos-and-pdfs')
  window.removeEventListener('keydown', onKey, true)
  for (const [name, handler] of Object.entries(DRAG_EVENTS))
    window.removeEventListener(name, handler as EventListener)
})

const choose = () => importer.value?.choose()
</script>

<template>
  <div class="flex flex-col" :class="pieces.length > 0 || waiting ? 'h-full' : 'min-h-full pb-4'">
    <!-- a collection's page puts "‹ Collections" above the title: on phone
         beside the actions, the title then on a row of its own -->
    <header
      :class="[
        'grid shrink-0 grid-cols-[minmax(0,1fr)_auto] items-center gap-x-3',
        collectionId
          ? `[grid-template-areas:'back_actions'_'title_title'_'summary_summary'] @rail/shell:[grid-template-areas:'back_back'_'title_actions'_'summary_summary'] @sidebar/shell:[grid-template-areas:'back_back'_'title_actions'_'summary_actions']`
          : `[grid-template-areas:'title_actions'_'summary_summary'] @sidebar/shell:[grid-template-areas:'title_actions'_'summary_actions']`,
      ]"
    >
      <div v-if="collectionId" class="[grid-area:back] @rail/shell:mb-1">
        <RouterLink
          :to="{ name: 'collections' }"
          class="-ms-1 inline-flex h-11 items-center gap-1 rounded-control pe-1 text-[17px] font-semibold text-accent @rail/shell:h-7 @rail/shell:text-control pointer-coarse:@rail/shell:h-11"
        >
          <Icon name="chevron-left" :size="16" />
          Collections
        </RouterLink>
      </div>
      <div class="flex min-w-0 items-center gap-2 [grid-area:title]">
        <form
          v-if="renamingCollection && collection"
          class="min-w-0 flex-1"
          @submit.prevent="saveName"
        >
          <input
            ref="nameField"
            v-model="newName"
            aria-label="Collection name"
            :aria-invalid="!!nameTaken"
            :aria-describedby="nameTaken ? 'collection-name-error' : undefined"
            class="-mx-2 block w-full min-w-0 rounded-control border border-accent bg-card px-2 text-display text-ink outline-none focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-accent aria-invalid:border-warn"
            @keydown.esc.prevent="renamingCollection = false"
            @blur="renamingCollection = false"
          />
        </form>
        <h1
          v-else-if="collectionId"
          :title="collection?.name"
          class="min-w-0 truncate text-display"
        >
          {{ collection?.name }}
        </h1>
        <PlaceSwitch v-else place="library" />
        <button
          v-if="collection && !renamingCollection"
          type="button"
          :aria-label="`Star ${collection.name}`"
          :aria-pressed="!!collection.starredAt"
          :class="[
            'grid size-9 shrink-0 place-items-center rounded-control transition-colors duration-150 pointer-coarse:size-11 pointer-fine:hover:bg-accent-soft',
            collection.starredAt ? 'text-accent' : 'text-ink-2 pointer-fine:hover:text-ink',
          ]"
          @click="star(collection, !collection.starredAt)"
        >
          <Icon name="star" :size="phone ? 20 : 18" :fill="collection.starredAt ? 'currentColor' : 'none'" />
        </button>
        <MoreMenu
          v-if="collection && !narrow && !renamingCollection"
          plain
          :label="`More for ${collection.name}`"
          :items="collectionMenu"
        />
      </div>
      <div
        class="mt-2 flex min-w-0 flex-wrap items-center gap-x-2.5 gap-y-1 text-body text-ink-2 [grid-area:summary]"
      >
        <!-- phone: choosing pieces takes the summary line -->
        <p v-if="choosing" class="@rail/shell:hidden">
          {{ choosingTitle }} ·
          <button
            type="button"
            :disabled="allChosen"
            class="-my-2.5 h-11 font-semibold text-accent disabled:opacity-40"
            @click="chooseAll"
          >
            Select all
          </button>
        </p>
        <!-- its room is kept, and nothing said, until the pieces are read -->
        <p v-if="!loaded || waiting">&nbsp;</p>
        <p
          v-else-if="pieces.length === 0"
          :class="choosing && 'hidden @rail/shell:block'"
        >
          No scores yet<span class="hidden @rail/shell:inline"
            >. Scores you import stay on this device.</span
          >
        </p>
        <p
          v-else-if="nameTaken && renamingCollection"
          id="collection-name-error"
          class="font-semibold text-warn"
        >
          {{ nameTaken }}
        </p>
        <p v-else :class="choosing && 'hidden @rail/shell:block'">
          {{ summary }}
        </p>
      </div>

      <!-- choosing pieces: the header's actions give way -->
      <div
        v-if="choosing"
        class="flex items-center gap-2.5 justify-self-end [grid-area:actions]"
      >
        <p class="hidden text-body font-bold text-ink @rail/shell:block">
          {{ choosingTitle }}
        </p>
        <span class="hidden @rail/shell:inline-flex">
          <Button
            kind="ghost"
            size="touch"
            :label="`Select all ${choosable.length}`"
            :disabled="allChosen"
            class="@sidebar/shell:h-10"
            @press="chooseAll"
          />
        </span>
        <span class="hidden @rail/shell:inline-flex">
          <Button
            kind="ghost"
            size="touch"
            label="Cancel"
            class="@sidebar/shell:h-10"
            @press="endChoosing"
          />
        </span>
        <!-- phone: a text button, as a sheet's Cancel -->
        <button
          type="button"
          class="h-11 text-title font-semibold text-accent @rail/shell:hidden"
          @click="endChoosing"
        >
          Cancel
        </button>
      </div>
      <div
        v-else
        class="flex items-center gap-3 justify-self-end [grid-area:actions]"
      >
        <!-- phone: Profile (and Settings inside it) is reached from here;
             elsewhere the sidebar has them -->
        <RouterLink
          v-if="phone"
          to="/profile"
          aria-label="Profile"
          class="grid size-11 place-items-center rounded-full border border-hair-strong bg-thumb text-ink-2 pointer-fine:hover:bg-card-hover"
        >
          <span
            v-if="initials(profileName)"
            class="text-[15px] font-bold text-ink"
            >{{ initials(profileName) }}</span
          >
          <Icon v-else name="user-round" :size="20" />
        </RouterLink>
        <!-- one column: in a collection the ⋯ holds the collection's actions -->
        <button
          v-if="collection && phone"
          type="button"
          :aria-label="`More for ${collection.name}`"
          aria-haspopup="dialog"
          class="grid size-11 place-items-center rounded-control border border-hair bg-card text-ink transition-colors duration-150 active:bg-thumb"
          @click="collectionSheet = true"
        >
          <Icon name="ellipsis" :size="18" />
        </button>
        <MoreMenu
          v-else-if="collection && narrow && !renamingCollection"
          large
          :label="`More for ${collection.name}`"
          :items="collectionMenu"
        />
        <span v-else-if="!collection" class="@rail/shell:hidden">
          <MoreMenu
            large
            label="More"
            :items="[
              {
                icon: 'list-checks',
                label: 'Select',
                hint: 'Move, collect or export several pieces',
                disabled: !!selectHint,
                run: startChoosing,
              },
            ]"
          />
        </span>
        <!-- an empty collection has the button in its own card -->
        <span v-if="collection" class="hidden" :class="inView.length > 0 && '@rail/shell:inline-flex'">
          <Button
            kind="ghost"
            size="touch"
            icon="plus"
            label="Add pieces"
            class="@sidebar/shell:h-10"
            @press="startAdding"
          />
        </span>
        <span :title="selectHint" class="hidden @rail/shell:inline-flex">
          <Button
            kind="ghost"
            size="touch"
            label="Select"
            :disabled="!!selectHint"
            class="@sidebar/shell:h-10"
            @press="startChoosing"
          />
        </span>
        <NewPieceButton v-if="!collectionId" @import="choose" @write="newPiece" />
        <Button
          v-else
          kind="primary"
          size="touch"
          icon="plus"
          label="Import"
          class="w-11 gap-0 px-0 @rail/shell:w-auto @rail/shell:gap-2 @rail/shell:px-4 @sidebar/shell:h-10 [&>span]:sr-only @rail/shell:[&>span]:not-sr-only"
          @press="choose"
        />
      </div>

    </header>

    <InlineNotice
      v-if="headsUp"
      heads-up
      icon="image"
      title="Photos and PDFs work too"
      body="Maestro can transcribe printed music from photos, screenshots or a PDF into a piece you can practise."
      action="Show me"
      dismissible
      class="mt-[18px]"
      @action="showPhotos"
      @dismiss="guides.dismiss('photos-and-pdfs')"
    />

    <BrowseSkeleton v-if="waiting" class="mt-4 @sidebar/shell:mt-5" />
    <template v-else-if="loaded">
      <PendingPhotos
        :class="pieces.length === 0 ? 'mt-7' : 'mt-6'"
        @open="importer?.openPhotos()"
        @choose="importer?.choosePhotos()"
        @sign-in="importer?.signInToCarryOn()"
      />
      <PendingExport class="mt-6" />
      <template v-if="pieces.length === 0">
        <EmptyLibrary
          :photos="!!photoReader"
          class="mt-7"
          @file="importer?.chooseFile()"
          @photos="importer?.choosePhotos()"
          @pdf="importer?.choosePdf()"
          @new="newPiece"
        />
        <StartDrill class="mt-7 @rail/shell:mt-[26px]" />
      </template>

      <template v-else>
        <section
          v-if="collection && inView.length === 0"
          class="mt-6 flex shrink-0 flex-col items-center rounded-card border border-hair bg-card px-6 py-12 text-center shadow-rest"
        >
          <span
            class="grid size-12 place-items-center rounded-card bg-accent-soft text-accent"
          >
            <Icon name="bookmark" :size="22" />
          </span>
          <h2 class="mt-4 text-section text-balance wrap-break-word text-ink">
            {{ collection.name }} is empty
          </h2>
          <p class="mt-2 text-body text-ink-2">
            Add pieces from your library. A piece can be in several collections.
          </p>
          <Button
            icon="plus"
            label="Add pieces"
            :size="phone ? 'touch' : 'md'"
            class="mt-5"
            @press="startAdding"
          />
        </section>
        <BrowseView
          v-else
          v-model:search="search"
          v-model:facets="facets"
          v-model:sort="sort as string"
          :browse="browse"
          :items="items"
          :more="more"
          :pieces="entries"
          :sorts="SORTS"
          :letters="letters"
          :place="`${collectionId} ${stageShown}`"
          :placeholder="collectionId ? 'Search this collection' : 'Search yours and shared'"
          :selected="choosing ? isChosen : undefined"
          :held="isHeld"
          :draggable="fine && !choosing"
          :dragged="dragged?.id"
          :ordering="canOrder"
          class="mt-4 @sidebar/shell:mt-5"
          :class="choosing && underChoosingBar"
          @press="press"
          @open="openItem"
          @drag="onDrag"
          @drag-end="putting || endDrag()"
          @over="dropAt = $event"
          @put="onPut"
          @menu="onPieceMenu"
        >
          <template #lead>
            <StageSwitch
              v-model="stageShown"
              :counts="counts"
              :drag-from="dragged?.stage"
              @move="onSwitchDrop"
            />
          </template>
          <template #menu="{ item: { id, title } }">
            <button
              v-if="phone"
              type="button"
              :aria-label="`More for ${title}`"
              class="grid size-11 place-items-center rounded-control text-ink-2 active:bg-accent-soft"
              @click="act(byId.get(id)!)"
            >
              <Icon name="ellipsis" :size="20" />
            </button>
            <MoreMenu v-else :label="`More for ${title}`" :items="pieceMenu(byId.get(id)!)" />
          </template>
          <template #which="{ item: { id } }">
            <SharedWhich v-if="shared.pieceOf(id)" :piece="shared.pieceOf(id)!" :shared="shared" />
            <template v-else>
              <p class="truncate text-control font-semibold text-ink">
                {{ whereIn(byId.get(id)!) }}
              </p>
              <p class="truncate text-meta text-ink-2 @max-[960px]/shell:hidden">
                {{ factsOf(byId.get(id)!) }}
              </p>
            </template>
          </template>
          <template #action="{ item: { id } }">
            <SharedAction v-if="shared.pieceOf(id)" :piece="shared.pieceOf(id)!" :shared="shared" />
            <Button
              v-else
              size="touch"
              label="Open"
              class="@sidebar/shell:h-10"
              @press="practise(byId.get(id)!)"
            />
          </template>
          <template #actions="{ item: { id } }">
            <ChoiceMenu
              v-if="byId.has(id)"
              :items="stageChoices(byId.get(id)!.stage, (to) => void moveTo([byId.get(id)!], to))"
            >
              <Button
                kind="ghost"
                size="touch"
                icon="folder-input"
                label="Move"
                :title="`Move to: ${stageLabel(byId.get(id)!.stage)}`"
                class="@sidebar/shell:h-9"
              />
            </ChoiceMenu>
          </template>
          <template #notice="{ item: { id } }">
            <ScoreUpdate v-if="byId.has(id)" :piece="byId.get(id)!" class="mb-5" />
          </template>
          <template #after>
            <div class="flex items-center justify-between gap-3 px-4 pt-5 pb-2">
              <h2 class="text-title text-ink">From Shared</h2>
              <RouterLink
                :to="{ name: 'shared', query: { q: search.trim() } }"
                class="inline-flex items-center gap-0.5 rounded-xs text-control font-semibold text-accent pointer-coarse:min-h-11"
                >See all {{ elsewhere.length.toLocaleString('en') }}
                <Icon name="chevron-right" :size="16"
              /></RouterLink>
            </div>
          </template>
          <template #empty>
            <EmptyState
              v-if="searching || Object.keys(facets).length"
              icon="search"
              :title="searching ? `No pieces match “${search.trim()}”` : 'No pieces match'"
              :body="
                searching
                  ? 'Search looks at titles, composers, keys and collections.'
                  : 'Try fewer filters.'
              "
              :action="searching ? 'Clear search' : 'Clear filters'"
              class="py-12"
              @action="((search = ''), (facets = {}))"
            />
            <EmptyState
              v-else
              icon="library-big"
              :title="`No pieces in ${stage === 'all' ? 'your library' : stageLabel(stage)}`"
              body="Pick another stage to see the rest of your library."
              action="Show all pieces"
              class="py-12"
              @action="stage = 'all'"
            />
          </template>
        </BrowseView>
      </template>
    </template>

    <p class="sr-only" role="status">{{ announcement }}</p>

    <div
      v-if="dragging"
      class="pointer-events-none fixed inset-3 z-40 grid place-items-center rounded-card border-[1.5px] border-dashed border-accent bg-card-60 backdrop-blur-sm"
    >
      <p
        class="flex items-center gap-3 rounded-card border border-hair bg-card px-5 py-3.5 text-title shadow-raised"
      >
        <Icon name="file-music" :size="20" class="text-accent" />
        Drop the file to import it
      </p>
    </div>

    <!-- above the choosing bar while it shows -->
    <StageToast
      :class="[
        'fixed inset-x-4 z-30 mx-auto w-fit max-w-[calc(100%-32px)]',
        choosing
          ? 'bottom-[calc(104px+var(--tab-bar)+env(safe-area-inset-bottom))] @rail/shell:bottom-[92px]'
          : 'bottom-[calc(24px+var(--player-bar)+var(--tab-bar)+env(safe-area-inset-bottom))]',
      ]"
    />
    <KeptRemovedToast
      class="fixed inset-x-4 bottom-[calc(24px+var(--player-bar)+var(--tab-bar)+env(safe-area-inset-bottom))] z-30 mx-auto w-fit max-w-[calc(100%-32px)]"
    />
    <SelectionBar
      v-if="choosing"
      :count="chosenPieces.length"
      :phone="phone"
      :stages="chosenStages"
      :collections="chosenCollections"
      :add-to="adding?.name"
      @export="openExport(chosenPieces)"
      @stage="stageSheet = true"
      @collect="collectSheet = true"
      @add="addChosen"
      @delete="deleteChosen"
    />
    <ChoiceSheet
      v-model:open="collectSheet"
      title="Add to collection"
      :subtitle="`${chosenPieces.length} ${chosenPieces.length === 1 ? 'piece' : 'pieces'}`"
      :items="chosenCollections"
      boxes
    />
    <ChoiceSheet
      v-model:open="stageSheet"
      title="Move to"
      :subtitle="`${chosenPieces.length} ${chosenPieces.length === 1 ? 'piece' : 'pieces'}`"
      :items="chosenStages"
    />
    <MoreMenu
      ref="pointerMenu"
      pointer
      :label="`More for ${acting?.title}`"
      :items="acting ? pieceMenu(acting) : []"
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
      @editor="edit(detailing)"
    />
    <UpdateQuestion />
    <CollectionSheet
      v-if="collection"
      v-model:open="collectionSheet"
      :collection="collection"
      :count="collectionCount"
      @rename="startRenaming"
      :select-hint="selectHint"
      @add="startAdding"
      @select="startChoosing"
      @delete="deleteCollection"
    />
    <ExportDialog @started="endChoosing" />
    <GuideDialog
      v-model:open="guideOpen"
      icon="music"
      title="Bring in a piece to practise"
      primary="Import a piece"
      primary-icon="plus"
      own="Write a new piece anyway"
      @primary="choose"
      @own="writeNewPiece"
    >
      New piece is for writing music from scratch in the editor. To learn a
      piece you already have, import it from a MusicXML file, photos of printed
      music or a PDF.
    </GuideDialog>
    <ImportScore ref="importer" @imported="onImported" @open="onOpen" />
  </div>
</template>
