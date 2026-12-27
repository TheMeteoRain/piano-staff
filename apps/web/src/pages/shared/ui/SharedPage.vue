<script setup lang="ts">
// Shared: free scores anyone can add to their Library. It opens on the ways
// in (SharedFront); choosing one, or searching, gives the list. The filters
// are in the address (?level=1&composer=…, ?all for the whole list), so back
// and forward go through them and a list can be linked to.
import { computed, onMounted, ref, watch } from 'vue'
import { useRoute, useRouter, type LocationQueryRaw } from 'vue-router'
import {
  FACETS,
  fileLetter,
  find,
  sortShared,
  type Facet,
  type Facets,
  type SharedPiece,
  type SharedSort,
} from '@piano-staff/core'
import {
  BrowseSkeleton,
  BrowseView,
  PlaceSwitch,
  SharedAction,
  SharedWhich,
  useBrowse,
  useShared,
} from '@/widgets/browse'
import { ProfileButton } from '@/widgets/app-nav'
import { useAdapters } from '@/shared/adapters'
import { useWaitShown } from '@/shared/lib/wait-shown'
import { Button } from '@/shared/ui/button'
import { EmptyState } from '@/shared/ui/empty-state'
import SharedFront from './SharedFront.vue'

const route = useRoute()
const router = useRouter()
const { countUsage } = useAdapters()

const facets = computed<Facets>({
  get: () =>
    Object.fromEntries(
      FACETS.flatMap(({ value }) => {
        const chosen = [route.query[value]].flat().filter((v) => !!v)
        return chosen.length ? [[value, chosen]] : []
      }),
    ),
  set: (next) => void router.replace({ query: { ...next, all: '1' } as LocationQueryRaw }),
})
const search = ref(typeof route.query.q === 'string' ? route.query.q : '')
const sort = ref<SharedSort>('known')
const SORTS = [
  { value: 'known', label: 'Popular' },
  { value: 'easy', label: 'Easiest first' },
  { value: 'title', label: 'Title' },
  { value: 'composer', label: 'Composer' },
]
const shared = useShared(() => facets.value)
const { pieces, status } = shared
onMounted(shared.load)
const waiting = useWaitShown(() => status.value !== 'ready' && status.value !== 'failed')

const front = computed(
  () => !search.value.trim() && !('all' in route.query) && !Object.keys(facets.value).length,
)
const shown = computed(() =>
  sortShared(find(pieces.value, search.value, facets.value), sort.value),
)
const items = computed(() => shown.value.map(shared.item))
const letters = computed(() => {
  const by = sort.value
  return by === 'title' || by === 'composer' ? shown.value.map((p) => fileLetter(p, by)) : undefined
})
const browse = useBrowse({
  order: () => items.value,
  find: (id) => {
    const piece = shared.pieceOf(id)
    return piece && shared.item(piece)
  },
})

const total = computed(() => pieces.value.length.toLocaleString('en'))
const summary = computed(() => {
  if (status.value !== 'ready') return 'Free scores to add to your library'
  const narrowed = search.value.trim() || Object.keys(facets.value).length
  if (!front.value && narrowed)
    return `${shown.value.length.toLocaleString('en')} of ${total.value} scores`
  return `${total.value} free scores`
})

const go = (query: LocationQueryRaw) => void router.push({ query })
function narrow(facet: Facet, value: string) {
  countUsage('filter-used', facet)
  go({ [facet]: value })
}
function composers() {
  sort.value = 'composer'
  go({ all: '1' })
}
function see(piece: SharedPiece) {
  sort.value = 'known'
  go({ all: '1' })
  browse.select(shared.item(piece))
}
function categories() {
  search.value = ''
  go({})
}
watch(front, (on) => on && browse.close())
function clear() {
  search.value = ''
  facets.value = {}
}
</script>

<template>
  <div class="flex flex-col" :class="!waiting && (front || status !== 'ready') ? 'min-h-full' : 'h-full'">
    <!-- phone: Categories goes beside the count, as the title and Profile fill
         the first line -->
    <header class="mb-4 flex shrink-0 flex-wrap items-center gap-x-3 @sidebar/shell:mb-5">
      <PlaceSwitch place="shared" class="me-auto" />
      <Button
        v-if="!front"
        kind="ghost"
        size="touch"
        icon="chevron-left"
        label="Categories"
        class="order-2 mt-1 @rail/shell:order-none @rail/shell:mt-0 @sidebar/shell:h-10"
        @press="categories"
      />
      <ProfileButton />
      <p class="order-1 mt-2 min-w-0 grow basis-1/2 text-body text-ink-2 @rail/shell:basis-full" role="status">{{ summary }}</p>
    </header>
    <EmptyState
      v-if="status === 'failed'"
      icon="wifi-off"
      title="Shared couldn’t be loaded"
      body="Check your connection and try again. Your own scores work without it."
      action="Try again"
      class="mt-16"
      @action="shared.load()"
    />
    <BrowseView
      v-else-if="status === 'ready' && !waiting"
      v-model:search="search"
      v-model:facets="facets"
      v-model:sort="sort as string"
      :browse="browse"
      :items="items"
      :pieces="pieces"
      :sorts="SORTS"
      :letters="letters"
      :front="front"
      placeholder="Title, composer, key or style"
      @press="browse.select"
      @open="shared.open(shared.pieceOf($event.id)!)"
    >
      <template #front>
        <SharedFront :pieces="pieces" @narrow="narrow" @composers="composers" @see="see" />
      </template>
      <template #empty>
        <EmptyState
          icon="search"
          title="No scores match"
          body="Try fewer filters or another word."
          action="Clear search"
          class="py-14"
          @action="clear"
        />
      </template>
      <template #which="{ item }">
        <SharedWhich :piece="shared.pieceOf(item.id)!" :shared="shared" />
      </template>
      <template #action="{ item }">
        <SharedAction :piece="shared.pieceOf(item.id)!" :shared="shared" />
      </template>
    </BrowseView>
    <BrowseSkeleton v-else-if="waiting" />
  </div>
</template>
