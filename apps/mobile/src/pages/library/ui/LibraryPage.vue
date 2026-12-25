<script setup lang="ts">
// The library on the phone, as the web phone's: the learner's pieces as rows
// with search and the stage switch (Learning, the default, Backlog, Done,
// All), the empty library before the first import, and importing from the
// header's +. The featured slot above the rows holds the piece just imported
// (it starts in Backlog) until it is marked done, and otherwise Continue:
// the most recently practised piece in Learning; both show in Learning only.
// Backlog sorts by Recently added, Learning by Last practised.
// A row's ⋯ opens the piece's sheet: Practice, Start learning (Backlog),
// Details…, Move to, Add to collection, Delete; every move shows a toast with
// Undo. The header's ⋯ offers Select: rows get checkboxes, the summary line
// says "Choose pieces · Select all", Cancel (or the back gesture) ends it,
// and a bar at the bottom moves the chosen pieces, adds them to collections,
// exports or deletes them. A deletion shows a toast with Undo.
// A collection (`collectionId`, opened in the Collections tab) is the same
// page over its pieces: "‹ Collections" beside the header buttons and its
// name on a row of its own, a ⋯ sheet (Rename, Add pieces, Select, Delete
// collection), the stages counted inside it (opening on All), no featured
// piece, and a card when it is empty. Add pieces chooses from the whole
// Library (the pieces already in it show checked and can't be changed).
// A collection is renamed in the platform's own prompt; Export… opens the app's
// export sheet, and choosing ends once the chosen pieces' export starts.
// Open score at the end of a reading of photos opens the piece in Practice:
// the phone has no editor, so it has no Edit and no New piece either.
import {
  computed,
  onMounted,
  onUnmounted,
  ref,
  watch,
} from 'nativescript-vue'
import { Application, Dialogs, type AndroidActivityBackPressedEventData } from '@nativescript/core'
import {
  collectionNames,
  collectionNamed,
  collectionPieces,
  collectionSummary,
  collectionsValue,
  continueLine,
  countLabel,
  detailTexts,
  dismissGuide,
  holds,
  initials,
  librarySummary,
  libraryView,
  mayShowGuide,
  stageCounts,
  stageLabel,
  stageSort,
  type Collection,
  type DetailChanges,
  type LibraryStage,
  type Piece,
  type PracticeByPiece,
  maestroOf,
} from '@piano-staff/core'
import { readMissingFacts, saveDetails } from '@piano-staff/core/score-edit'
import { DetailsDialog, PieceRow } from '@/entities/piece'
import {
  collectionChoices,
  useCollections,
} from '@/features/collections'
import {
  PendingExport,
  openExport,
  useExportJob,
} from '@/features/export-pieces'
import {
  ImportScore,
  PendingPhotos,
  useWaitingReading,
} from '@/features/import-score'
import {
  StageToast,
  stageChoices,
  useDelete,
  useMoveStage,
  useStageToast,
} from '@/features/move-stage'
import { useAdapters } from '@/shared/adapters'
import { libraryChanges } from '@/shared/lib/library-changes'
import {
  activeTab,
  fullScreen,
  goBack,
  openPage,
} from '@/shared/lib/navigation'
import { usePreference } from '@/shared/lib/preferences'
import { usePressed } from '@/shared/lib/pressed'
import { ChoiceSheet } from '@/shared/ui/choice'
import { EmptyState } from '@/shared/ui/empty-state'
import { Icon } from '@/shared/ui/icon'
import { InlineNotice } from '@/shared/ui/inline-notice'
import { Panel } from '@/shared/ui/panel'
import { ScreenTitle } from '@/shared/ui/screen-title'
import { SearchField } from '@/shared/ui/search-field'
import { Button } from '@/shared/ui/button'
import type { PieceAction } from '../model/actions'
import CollectionSheet from './CollectionSheet.vue'
import EmptyLibrary from './EmptyLibrary.vue'
import FeaturedPiece from './FeaturedPiece.vue'
import PieceActions from './PieceActions.vue'
import SelectionBar from './SelectionBar.vue'
import StageSwitch from './StageSwitch.vue'
import StartDrill from './StartDrill.vue'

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
const profileName = usePreference('profileName')
const importer = ref<{
  choose(): void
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
const justImported = ref<Piece>()
const search = ref('')
const {
  list: collections,
  loaded: collectionsLoaded,
  toggle: toggleIn,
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

/** the pieces the page is over: the library's, or the open collection's
 * (the whole library while adding pieces to it) */
const inView = computed(() =>
  collection.value && !adding.value
    ? collectionPieces(collection.value, pieces.value)
    : pieces.value,
)
// the Library opens on Learning, a collection on All
const stage = ref<LibraryStage>(props.collectionId ? 'all' : 'learning')
const sort = computed(() => stageSort(stage.value))
const counts = computed(() => stageCounts(inView.value))
const shown = computed(() =>
  libraryView(
    inView.value,
    { search: search.value.trim(), stage: stage.value, sort: sort.value },
    records.value,
  ),
)

// the most recently practised piece still in the library, in Learning
const continued = computed(() => {
  for (const record of records.value.values()) {
    const piece = pieces.value.find((p) => p.id === record.pieceId)
    if (piece?.stage === 'learning') return { piece, record }
  }
  return undefined
})
const featured = computed(() => {
  if (search.value.trim() || stage.value !== 'learning' || props.collectionId)
    return undefined
  // the piece just imported shows here though it starts in Backlog: this
  // panel is the way to it from Learning, until it is marked done
  const imported = justImported.value
  return imported && imported.stage !== 'done'
    ? imported
    : continued.value?.piece
})
const continuing = computed(() =>
  featured.value && featured.value.id === continued.value?.piece.id
    ? continueLine(continued.value.record)
    : undefined,
)
// under Continue, the pieces in the order they were practised
const recentHeading = computed(
  () => !!continuing.value && sort.value === 'practised',
)
const withHeading = computed(
  () => recentHeading.value || stage.value === 'backlog',
)
const listed = computed(() =>
  shown.value.filter((p) => p.id !== featured.value?.id),
)
// A row takes a few milliseconds to make, so a large library draws the rows
// that show first and the rest a few at a time behind them.
const FIRST_ROWS = 12
const MORE_ROWS = 6
const drawn = ref(FIRST_ROWS)
const rows = computed(() => listed.value.slice(0, drawn.value))
let moreRows: ReturnType<typeof setTimeout> | undefined
// once mounted: what is listed also depends on refs set up further down
onMounted(() =>
  watch(
    [drawn, () => listed.value.length],
    ([count, all]) => {
      clearTimeout(moreRows)
      if (count < all)
        moreRows = setTimeout(() => (drawn.value += MORE_ROWS), 100)
    },
    { immediate: true },
  ),
)
watch([stage, search], () => (drawn.value = FIRST_ROWS))
onUnmounted(() => clearTimeout(moreRows))
// how many of the open collection's pieces are in the library
const collectionCount = computed(() =>
  collection.value
    ? collectionPieces(collection.value, pieces.value).length
    : 0,
)
const summary = computed(() =>
  collection.value
    ? collectionSummary(collectionCount.value)
    : librarySummary(pieces.value, records.value, new Date(), stage.value),
)

async function refresh() {
  const [list, practised] = await Promise.all([scores.list(), practice.list()])
  records.value = new Map(practised.map((r) => [r.pieceId, r]))
  pieces.value = list
  // the just-imported piece as stored now (moved, renamed), until deleted
  const imported = justImported.value
  if (imported) justImported.value = list.find((p) => p.id === imported.id)
  if (!loaded.value && !props.collectionId)
    // the Library's rows are drawn: the end of a cold start for Android's
    // start-up timing (am start -W, logcat "Fully drawn")
    setTimeout(() => Application.android?.foregroundActivity?.reportFullyDrawn())
  loaded.value = true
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

function onImported(piece: Piece) {
  // the first MusicXML import, before any piece read from photos
  if (
    piece.source === 'file' &&
    !pieces.value.some((p) => maestroOf(p) !== undefined) &&
    mayShowGuide(preferences, 'photos-and-pdfs')
  )
    headsUp.value = true
  justImported.value = piece
  libraryChanges.value++
}

// choosing pieces: the chosen ones by id
const choosing = ref(false)
const chosen = ref(new Set<string>())
// Add pieces: choosing from the whole Library on the collection's page, on
// All; the pieces already in it can't be chosen
const adding = ref<Collection>()
const held = (piece: Piece) =>
  !!adding.value && holds(adding.value, [piece.id]) === true
function startChoosing() {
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
  adding.value ? `Add to ${adding.value.name}` : 'Choose pieces',
)
function toggle(piece: Piece) {
  if (held(piece)) return
  const next = new Set(chosen.value)
  if (!next.delete(piece.id)) next.add(piece.id)
  chosen.value = next
}
// the pieces on show: the listed ones, and the featured one, which can be
// from another stage (a just-imported piece starts in Backlog)
const onShow = computed(() =>
  featured.value && !shown.value.some((p) => p.id === featured.value!.id)
    ? [featured.value, ...shown.value]
    : shown.value,
)
const chosenPieces = computed(() =>
  onShow.value.filter((p) => chosen.value.has(p.id)),
)
const choosable = computed(() => onShow.value.filter((p) => !held(p)))
const allChosen = computed(() =>
  choosable.value.every((p) => chosen.value.has(p.id)),
)
function chooseAll() {
  if (!allChosen.value) chosen.value = new Set(choosable.value.map((p) => p.id))
}
// a piece filtered out of sight is no longer chosen
watch(onShow, (list) => {
  const ids = new Set(list.map((p) => p.id))
  if ([...chosen.value].some((id) => !ids.has(id)))
    chosen.value = new Set([...chosen.value].filter((id) => ids.has(id)))
})
const selectHint = computed(() =>
  pieces.value.length === 0
    ? 'Nothing to select yet'
    : onShow.value.length === 0
      ? 'No pieces here yet'
      : undefined,
)
// the header's ⋯ in the Library: Select
const moreOpen = ref(false)
const moreItems = computed(() => [
  {
    icon: 'list-checks' as const,
    label: 'Select',
    hint: selectHint.value ?? 'Move or collect several pieces',
    disabled: !!selectHint.value,
    run: startChoosing,
  },
])

// the back gesture ends choosing before it leaves the page
let shownNow = false
function onBack(e: AndroidActivityBackPressedEventData) {
  if (!shownNow || !choosing.value || activeTab.value !== props.frame) return
  e.cancel = true
  endChoosing()
}
onMounted(() => Application.android?.on('activityBackPressed', onBack))
onUnmounted(() => Application.android?.off('activityBackPressed', onBack))
function onShown() {
  shownNow = true
  // back from practice: the tab bar returns and the rows show where it ended
  fullScreen.value = false
  if (loaded.value) void refresh()
}
function onLeaving() {
  shownNow = false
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
    message: `${added.length === 1 ? added[0]!.title : `${added.length} pieces`} added to ${c.name}`,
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

const { moveTo } = useMoveStage(() => void refresh())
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
    `${chosenPieces.value.length} ${chosenPieces.value.length === 1 ? 'piece' : 'pieces'}`,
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
  ...(piece.stage === 'backlog'
    ? [
        {
          icon: 'flag' as const,
          label: 'Start learning',
          run: () => void moveTo([piece], 'learning'),
        },
      ]
    : []),
  { icon: 'file', label: 'Details…', run: () => openDetails(piece) },
  { icon: 'download', label: 'Export…', run: () => openExport([piece]) },
  {
    icon: 'flag',
    label: 'Move to',
    value: stageLabel(piece.stage),
    sub: stageChoices(piece.stage, (to) => void moveTo([piece], to)),
  },
  {
    icon: 'bookmark',
    label: 'Add to collection',
    value: collectionsValue(collectionNames(collections.value, piece.id)),
    sub: collectionChoices(collections.value, [piece], toggleIn),
    checklist: true,
  },
  { icon: 'x', label: 'Delete', warn: true, run: () => void deletePieces([piece]) },
]
const open = (piece: Piece) =>
  choosing.value ? toggle(piece) : practise(piece)
function practise(piece: Piece) {
  openPage('practice', props.frame, {
    props: { pieceId: piece.id, frame: props.frame },
  })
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

function openProfile() {
  // Profile and Settings are pages of the Library tab
  activeTab.value = 'library'
  openPage('profile', 'library')
}
const choose = () => importer.value?.choose()
</script>

<template>
  <Page
    actionBarHidden="true"
    @navigatedTo="onShown"
    @navigatingFrom="onLeaving"
  >
    <GridLayout>
      <ScrollView>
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
            <ScreenTitle
              :text="collection?.name ?? 'Library'"
              :row="collectionId ? 1 : 0"
              col="0"
              :colSpan="collectionId ? 2 : 1"
              textWrap="true"
              verticalAlignment="center"
            />

            <Label
              v-if="choosing"
              col="1"
              text="Cancel"
              class="library-cancel"
              accessibilityRole="button"
              @tap="endChoosing"
            />
            <StackLayout v-else col="1" orientation="horizontal">
              <!-- Profile (and Settings inside it) is reached from here -->
              <StackLayout
                class="avatar-button"
                accessibilityLabel="Profile"
                accessibilityRole="button"
                @tap="openProfile"
              >
                <Label
                  v-if="initials(profileName)"
                  :text="initials(profileName)"
                  class="avatar-initials-button"
                />
                <Icon v-else name="user-round" :size="20" class="avatar-icon" />
              </StackLayout>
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
            :text="pieces.length === 0 ? 'No scores yet' : summary"
            textWrap="true"
            class="library-summary library-summary-text"
          />

          <SearchField
            v-model="search"
            placeholder="Search scores"
            :disabled="pieces.length === 0"
            class="library-search"
          />
          <StageSwitch
            v-if="pieces.length > 0"
            v-model="stage"
            :counts="counts"
            class="library-stages"
          />

          <InlineNotice
            v-if="headsUp && photoReader.maestros.length"
            heads-up
            icon="image"
            title="Photos and PDFs work too"
            body="Maestro can transcribe printed music from photos, screenshots or a PDF into a piece you can practise."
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
          <template v-if="loaded && pieces.length === 0">
            <EmptyLibrary
              :photos="photoReader.maestros.length > 0"
              class="library-first"
              @file="importer?.chooseFile()"
              @photos="importer?.choosePhotos()"
              @pdf="importer?.choosePdf()"
            />
            <StartDrill class="library-first" />
          </template>

          <template v-else-if="loaded">
            <FeaturedPiece
              v-if="featured"
              :piece="featured"
              :label="continuing ? 'Continue' : 'Just imported'"
              :detail="
                continuing
                  ? continuing.detail
                  : `not started${featured.composer ? ` · ${featured.composer}` : ''}`
              "
              :action="continuing ? 'Continue' : 'Start practising'"
              :play="!!continuing"
              :selected="choosing ? chosen.has(featured.id) : undefined"
              class="library-featured"
              @start="practise(featured)"
              @toggle="toggle(featured)"
            >
              <template #menu>
                <GridLayout
                  class="library-row-more"
                  accessible="true"
                  accessibilityRole="button"
                  :accessibilityLabel="`More for ${featured.title}`"
                  @tap="act(featured)"
                >
                  <Icon name="ellipsis" :size="20" class="library-row-more-glyph" />
                </GridLayout>
              </template>
            </FeaturedPiece>

            <Label
              v-if="recentHeading && listed.length > 0"
              text="Recently practised"
              class="library-heading"
            />
            <Label
              v-else-if="stage === 'backlog' && listed.length > 0"
              text="Backlog"
              class="library-heading"
            />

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
                text="Add pieces from your library. A piece can be in several collections."
                textWrap="true"
                class="library-collection-empty-body"
              />
              <Button
                icon="plus"
                label="Add pieces"
                class="library-collection-empty-action"
                @press="startAdding"
              />
            </StackLayout>
            <EmptyState
              v-else-if="shown.length === 0 && search.trim()"
              icon="search"
              :title="`No pieces match “${search.trim()}”`"
              body="Search looks at titles and composers. Check the spelling, or import the piece."
              action="Clear search"
              class="library-empty"
              @action="search = ''"
            />
            <EmptyState
              v-else-if="shown.length === 0"
              icon="library-big"
              :title="`No pieces in ${stage === 'all' ? 'your library' : stageLabel(stage)}`"
              body="Pick another stage to see the rest of your library."
              action="Show all pieces"
              class="library-empty"
              @action="stage = 'all'"
            />

            <!-- shortcut: every row stays a plain view, fine for hundreds of
                 pieces; move to a ListView for thousands -->
            <Panel
              v-if="listed.length > 0"
              :class="['library-list', { 'library-list-headed': withHeading }]"
              accessibilityLabel="Pieces"
            >
              <StackLayout
                v-for="(piece, i) in rows"
                :key="piece.id"
                :class="{ 'library-divider': i > 0 }"
              >
                <PieceRow
                  :piece="piece"
                  :record="records.get(piece.id)"
                  :selected="choosing ? chosen.has(piece.id) || held(piece) : undefined"
                  :held="held(piece)"
                  :collections="collectionNames(collections, piece.id)"
                  @open="open(piece)"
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
                </PieceRow>
              </StackLayout>
            </Panel>
          </template>
        </StackLayout>
      </ScrollView>

      <!-- above the choosing bar while it shows -->
      <StackLayout class="library-overlay" isPassThroughParentEnabled="true">
        <StageToast class="library-toast" />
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
      <ImportScore ref="importer" @imported="onImported" @open="practise" />
      <ChoiceSheet v-model:open="moreOpen" :items="moreItems" />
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
.library-first {
  margin-top: 28;
}
.library-featured {
  margin-top: 24;
}
.library-heading {
  margin-top: 28;
  font-family: Figtree-Bold;
  font-size: 18;
  letter-spacing: -0.01;
  color: var(--ink);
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
  margin-top: 24;
  padding: 4 16;
}
.library-list-headed {
  margin-top: 16;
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
.library-toast {
  margin: 0 16 12 16;
}
</style>
