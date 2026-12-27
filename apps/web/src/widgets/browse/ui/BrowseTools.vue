<script setup lang="ts">
// The row above a browsing list: what leads it (the stages), the filters, the
// sort and how pieces show. It is always one row: the filters are a button
// each while they fit, and fold into one Filters button when they don't, with
// Visibility kept beside it. The
// row measures itself, so it holds whatever the names and the window are.
// Where even that is too long the lead takes a row of its own.
import {
  computed,
  onBeforeUnmount,
  onMounted,
  ref,
  useTemplateRef,
  watch,
} from 'vue'
import {
  FACETS,
  facetChoices,
  type BrowseLook,
  type Facet,
  type Facets,
  type Findable,
} from '@piano-staff/core'
import { useAdapters } from '@/shared/adapters'
import { Icon } from '@/shared/ui/icon'
import { SegmentedControl } from '@/shared/ui/segmented'
import FilterMenu from './FilterMenu.vue'

const props = defineProps<{
  /** what the filters narrow down */
  pieces: Findable[]
  search: string
  sorts?: { value: string; label: string }[]
  count: number
}>()
const facets = defineModel<Facets>('facets', { required: true })
const sort = defineModel<string>('sort')
const look = defineModel<BrowseLook>('look', { required: true })
const { countUsage } = useAdapters()

const LOOKS: { value: BrowseLook; label: string; icon: 'align-justify' | 'layout-grid' | 'list' }[] = [
  { value: 'lines', label: 'First lines', icon: 'align-justify' },
  { value: 'pages', label: 'Pages', icon: 'layout-grid' },
  { value: 'names', label: 'Names', icon: 'list' },
]
// every filter's choices, worked out once for the row and its menus
const choices = computed(
  () =>
    new Map(
      FACETS.map(({ value }) => [
        value,
        facetChoices(props.pieces, props.search, facets.value, value),
      ]),
    ),
)
const of = (facet: Facet) => choices.value.get(facet)!
const offered = computed(() =>
  FACETS.map((f) => f.value).filter(
    // a Library all of one kind has nothing to tell apart
    (f) => of(f).length > (f === 'visibility' && !facets.value.visibility ? 1 : 0),
  ),
)

const GAP = 12
const row = useTemplateRef('row')
const lead = useTemplateRef('lead')
const each = useTemplateRef('each')
const folded = useTemplateRef('folded')
const end = useTemplateRef('end')
const fold = ref(true)
const stacked = ref(false)
let observer: ResizeObserver | undefined
// a choice changes what the row needs; the open menu's button stays in place
const menuOpen = ref(false)
watch(menuOpen, (open) => !open && measure(), { flush: 'post' })
function measure() {
  if (menuOpen.value) return
  const width = row.value!.clientWidth
  const wide = (el: HTMLElement | null) => (el?.offsetWidth ? el.offsetWidth + GAP : 0)
  const leads = [...(lead.value?.children ?? [])].reduce(
    (n, el) => n + (el as HTMLElement).scrollWidth + GAP,
    0,
  )
  const rest = end.value!.offsetWidth
  stacked.value = leads > 0 && leads + wide(folded.value) + rest > width
  fold.value = (stacked.value ? 0 : leads) + wide(each.value) + rest > width
}
onMounted(() => {
  observer = new ResizeObserver(measure)
  for (const el of [row.value, lead.value, each.value, folded.value, end.value])
    if (el) observer.observe(el)
  measure()
})
onBeforeUnmount(() => observer?.disconnect())
const OUT = 'invisible absolute top-0 left-0'
</script>

<template>
  <div
    ref="row"
    class="relative flex items-center gap-x-3 gap-y-2.5 overflow-x-clip"
    :class="stacked && 'flex-wrap'"
  >
    <div v-if="$slots.lead" ref="lead" :class="stacked ? 'basis-full' : 'shrink-0'">
      <slot name="lead" />
    </div>
    <div class="flex min-w-0 flex-1 items-center gap-2 @rail/shell:gap-3" :class="stacked && 'basis-full'">
    <!-- both are laid out, so what each needs is known; one is out of sight -->
    <div ref="each" class="flex w-max gap-2" :class="fold && OUT" :inert="fold">
      <FilterMenu
        v-for="facet in offered"
        :key="facet"
        v-model="facets"
        :facet="facet"
        :offered="offered"
        :choices="of"
        :count="count"
        @update:open="menuOpen = $event"
      />
      <button
        v-if="Object.keys(facets).length"
        type="button"
        class="h-9 rounded-control px-2.5 text-control font-semibold whitespace-nowrap text-ink-2 pointer-coarse:h-11 pointer-fine:hover:text-ink"
        @click="facets = {}"
      >
        Clear filters
      </button>
    </div>
    <div v-if="offered.length" ref="folded" class="flex w-max shrink-0 gap-2" :class="!fold && OUT" :inert="!fold">
      <!-- one press away also when the others fold; on a phone it is in Filters -->
      <div v-if="offered.includes('visibility')" class="hidden @rail/shell:block">
        <FilterMenu v-model="facets" facet="visibility" :offered="offered" :choices="of" :count="count" @update:open="menuOpen = $event" />
      </div>
      <FilterMenu v-model="facets" :offered="offered" :choices="of" :count="count" @update:open="menuOpen = $event" />
    </div>
    <!-- on a narrow phone the sort's name shortens, so the switch stays whole -->
    <div ref="end" class="ms-auto flex min-w-0 items-center @rail/shell:shrink-0 gap-2 @rail/shell:gap-3">
      <label
        v-if="sorts"
        class="relative inline-flex h-9 min-w-0 items-center text-meta font-semibold text-ink pointer-coarse:h-11"
      >
        <span class="sr-only">Sort by</span>
        <select
          v-model="sort"
          @change="countUsage('sort-changed', ($event.target as HTMLSelectElement).value)"
          class="h-full min-w-0 cursor-pointer appearance-none rounded-xs bg-transparent pr-5 text-ellipsis [field-sizing:content]"
        >
          <option v-for="s in sorts" :key="s.value" :value="s.value">{{ s.label }}</option>
        </select>
        <Icon name="chevron-down" :size="14" class="pointer-events-none absolute right-0 text-ink-2" />
      </label>
      <SegmentedControl
        :model-value="look"
        :items="LOOKS"
        icons-only
        wide
        aria-label="Show as"
        class="shrink-0 pointer-coarse:*:h-[38px]!"
        @update:model-value="look = $event as BrowseLook"
      />
    </div>
    </div>
  </div>
</template>
