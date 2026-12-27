<script setup lang="ts">
// Shared, as on the web phone: free scores anyone can add to their Library.
// It opens on the ways in (SharedFront); choosing one, or searching, gives
// the list, with the Library's filters, looks, player bar and preview. The
// back gesture goes from the preview to the list, to the ways in, and then
// to the Library, which Shared opens over.
import { computed, onMounted, onUnmounted, ref, watch } from 'nativescript-vue'
import {
  Application,
  type AndroidActivityBackPressedEventData,
  type EventData,
  type ListView,
} from '@nativescript/core'
import {
  find,
  searchWords,
  sortShared,
  type Facet,
  type Facets,
  type SharedPiece,
  type SharedSort,
} from '@piano-staff/core'
import { holdPictures, PieceTile } from '@/entities/piece'
import {
  BrowseSkeleton,
  BrowseTools,
  FilterSheet,
  PAGES_ACROSS,
  PAGE_TILE,
  PiecePreview,
  PlaceSwitch,
  PlayerBar,
  SharedAdd,
  SharedWhich,
  useListen,
  useShared,
} from '@/widgets/browse'
import SharedFront from './SharedFront.vue'
import { ProfileButton } from '@/widgets/app-nav'
import { activeTab, fullScreen, goBack } from '@/shared/lib/navigation'
import { countText } from '@/shared/lib/count'
import { usePreference } from '@/shared/lib/preferences'
import { ChoiceSheet } from '@/shared/ui/choice'
import { EmptyState } from '@/shared/ui/empty-state'
import { Icon } from '@/shared/ui/icon'
import { SearchField } from '@/shared/ui/search-field'

const props = withDefaults(
  defineProps<{ frame: string; words?: string }>(),
  { words: '' },
)

const search = ref(props.words)
const facets = ref<Facets>({})
/** the whole list was asked for */
const all = ref(false)
const sort = ref<SharedSort>('known')
const SORTS: { value: SharedSort; label: string }[] = [
  { value: 'known', label: 'Popular' },
  { value: 'easy', label: 'Easiest first' },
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
const filters = computed(() => Object.keys(facets.value).length)
const searching = computed(() => search.value.trim() !== '')
const searched = computed(() => searchWords(search.value))
const front = computed(() => !searching.value && !filters.value && !all.value)

const shared = useShared(() => facets.value)
const { pieces, status } = shared
onMounted(shared.load)
const shown = computed(() =>
  sortShared(find(pieces.value, search.value, facets.value), sort.value),
)
const summary = computed(() => {
  if (status.value !== 'ready') return 'Free scores to add to your library'
  return !front.value && (searching.value || filters.value)
    ? `${countText(shown.value.length)} of ${countText(pieces.value.length)} scores`
    : `${countText(pieces.value.length)} free scores`
})

const look = usePreference('browseLook')
/** the scores, those beside each other together */
const rows = computed(() => {
  const across = look.value === 'pages' ? PAGES_ACROSS : 1
  return Array.from({ length: Math.ceil(shown.value.length / across) }, (_, i) =>
    shown.value.slice(i * across, (i + 1) * across),
  )
})
// another look has rows of another height, and another list starts at its top
const listKey = computed(() =>
  JSON.stringify([look.value, sort.value, search.value, facets.value]),
)
function onList(e: EventData) {
  const native = (e.object as ListView).android
  // a handle to drag through a long list
  native?.setFastScrollEnabled(true)
  native?.setSelector(new android.graphics.drawable.ColorDrawable(0))
  native?.setOnScrollListener(
    new android.widget.AbsListView.OnScrollListener({
      onScrollStateChanged: (_, state) =>
        holdPictures(
          state !== android.widget.AbsListView.OnScrollListener.SCROLL_STATE_IDLE,
        ),
      onScroll: () => {},
    }),
  )
}

const listen = useListen()
const picked = ref<SharedPiece>()
const guest = computed(() => picked.value && shared.guest(picked.value))
const previewing = ref(false)
const pickedAt = computed(() => shown.value.findIndex((p) => p.id === picked.value?.id))
function pick(piece: SharedPiece) {
  if (listen.now.value !== shared.guest(piece).id) listen.stop()
  picked.value = piece
}
// another version was picked while one plays
watch(guest, (now, was) => now?.id !== was?.id && listen.now.value === was?.id && listen.stop())
function hear(piece: SharedPiece) {
  const { id } = shared.guest(piece)
  const playing = listen.now.value === id
  pick(piece)
  if (playing) listen.stop()
  else void listen.start(shared.guest(piece))
}
function closePicked() {
  listen.stop()
  picked.value = undefined
  previewing.value = false
}
const tile = (piece: SharedPiece) => {
  const score = shared.guest(piece)
  const own = !!shared.ownOf(piece)
  return {
    piece: score,
    owned: own,
    versions: shared.choicesOf(piece).length,
    words: searched.value,
    status: own ? 'In library' : '',
    level: shared.levels(piece),
    playing: listen.now.value === score.id,
    loading: listen.now.value === score.id && listen.loading.value,
    current: picked.value?.id === piece.id,
  }
}

function narrow(facet: Facet, value: string) {
  facets.value = { [facet]: [value] }
  all.value = true
}
function composers() {
  sort.value = 'composer'
  all.value = true
}
function see(piece: SharedPiece) {
  sort.value = 'known'
  all.value = true
  pick(piece)
}
function categories() {
  search.value = ''
  facets.value = {}
  all.value = false
}
watch(front, (on) => on && closePicked())
function clear() {
  search.value = ''
  facets.value = {}
  all.value = true
}

let shownNow = false
function onBack(e: AndroidActivityBackPressedEventData) {
  if (!shownNow || activeTab.value !== props.frame) return
  if (previewing.value) previewing.value = false
  else if (!front.value) categories()
  else return
  e.cancel = true
}
onMounted(() => Application.android?.on('activityBackPressed', onBack))
onUnmounted(() => Application.android?.off('activityBackPressed', onBack))
// another tab hides the page without leaving it
watch(activeTab, () => listen.stop())
function onShown() {
  shownNow = true
  fullScreen.value = false
}
function onLeaving() {
  shownNow = false
  listen.stop()
}
</script>

<template>
  <Page
    actionBarHidden="true" androidOverflowEdge="bottom"
    @navigatedTo="onShown"
    @navigatingFrom="onLeaving"
  >
    <GridLayout rows="auto, *, auto">
      <StackLayout class="shared-head">
        <GridLayout columns="*, auto, auto">
          <PlaceSwitch place="shared" @go="goBack(frame)" />
          <StackLayout
            v-if="!front"
            col="1"
            orientation="horizontal"
            accessible="true"
            accessibilityRole="button"
            accessibilityLabel="Categories"
            class="shared-categories"
            @tap="categories"
          >
            <Icon name="chevron-left" :size="16" class="shared-link" />
            <Label text="Categories" class="shared-link shared-link-label" />
          </StackLayout>
          <ProfileButton col="2" />
        </GridLayout>
        <Label :text="summary" class="shared-summary" accessibilityLiveRegion="1" />
        <SearchField
          v-model="search"
          placeholder="Title, composer, key or style"
          :disabled="status !== 'ready'"
          class="shared-search"
        />
        <BrowseTools
          v-if="!front"
          v-model="look"
          :filters="filters"
          :sort="sortLabel"
          class="shared-tools"
          @filters="filtersOpen = true"
          @sort="sortOpen = true"
        />
      </StackLayout>

      <EmptyState
        v-if="status === 'failed'"
        row="1"
        icon="wifi-off"
        title="Shared couldn’t be loaded"
        body="Check your connection and try again. Your own scores work without it."
        action="Try again"
        class="shared-empty"
        @action="shared.load()"
      />
      <BrowseSkeleton v-else-if="status !== 'ready'" row="1" />
      <ScrollView v-else-if="front" row="1">
        <SharedFront :pieces="pieces" @narrow="narrow" @composers="composers" @see="see" />
      </ScrollView>
      <EmptyState
        v-else-if="shown.length === 0"
        row="1"
        icon="search"
        title="No scores match"
        body="Try fewer filters or another word."
        action="Clear search"
        class="shared-empty"
        @action="clear"
      />
      <ListView
        v-else
        :key="listKey"
        row="1"
        :items="rows"
        separatorColor="transparent"
        :class="['shared-list', `shared-${look}`]"
        accessibilityLabel="Scores"
        @loaded="onList"
        @unloaded="holdPictures(false)"
      >
        <template #default="{ item }">
          <GridLayout
            :columns="look === 'pages' ? Array(PAGES_ACROSS).fill('*').join(', ') : '*'"
            :class="look === 'pages' ? 'shared-page-row' : 'shared-row'"
          >
            <PieceTile
              v-for="(piece, n) in item as SharedPiece[]"
              :key="n"
              :col="n"
              v-bind="tile(piece)"
              :look="look"
              :width="PAGE_TILE"
              @press="pick(piece)"
              @listen="hear(piece)"
            />
          </GridLayout>
        </template>
      </ListView>

      <PiecePreview
        v-if="guest && picked && previewing"
        rowSpan="2"
        :piece="guest"
        :at="pickedAt"
        :count="shown.length"
        @close="previewing = false"
      >
        <SharedWhich :piece="picked" :shared="shared" />
      </PiecePreview>
      <PlayerBar
        v-if="guest && picked"
        row="2"
        :piece="guest"
        :listen="listen"
        :line="shared.line(picked)"
        :wrong="shared.failed.value === picked.id"
        @listen="hear(picked)"
        @open="shared.open(picked, frame)"
        @preview="previewing = true"
        @close="closePicked"
      >
        <SharedAdd :piece="picked" :shared="shared" />
      </PlayerBar>

      <ChoiceSheet v-model:open="sortOpen" title="Sort by" :items="sortItems" />
      <FilterSheet
        v-model:open="filtersOpen"
        v-model:facets="facets"
        :pieces="pieces"
        :search="search"
        :count="shown.length"
      />
    </GridLayout>
  </Page>
</template>

<style>
.shared-head {
  padding: 16 16 12 16;
}
.shared-categories {
  height: 44;
  margin-right: 12;
}
.shared-link {
  vertical-align: center;
  color: var(--accent);
}
.shared-link-label {
  margin-left: 4;
  font-family: Figtree-SemiBold;
  font-size: 15;
}
.shared-summary {
  margin-top: 8;
  font-size: 15;
  color: var(--ink-2);
}
.shared-search {
  margin-top: 16;
}
.shared-tools {
  margin-top: 12;
}
.shared-empty {
  margin-top: 40;
}
/* the list runs from edge to edge */
.shared-list {
  border-top-width: 1;
  border-color: var(--hair);
}
.shared-list.shared-pages {
  border-top-width: 0;
}
.shared-row {
  border-bottom-width: 1;
  border-color: var(--hair);
  background-color: var(--card);
}
.shared-page-row {
  padding: 0 16;
}
</style>
