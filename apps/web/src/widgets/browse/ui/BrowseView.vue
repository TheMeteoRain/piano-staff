<script setup lang="ts">
// Browsing pieces, the same in the Library, a collection and Shared: the
// search, the row of tools, the list, the page beside it and the player bar.
// Keys: / goes to the search and Enter in it picks the first piece; with a
// piece picked, left and right step, Space plays and Escape closes the page,
// then the bar.
import { computed, onBeforeUnmount, onMounted, useTemplateRef, watch } from 'vue'
import { useRoute } from 'vue-router'
import {
  searchWords,
  type BrowseLook,
  type Facets,
  type Findable,
} from '@piano-staff/core'
import { useAdapters } from '@/shared/adapters'
import { usePreference } from '@/shared/lib/preferences'
import { SearchField } from '@/shared/ui/search-field'
import type { Browse } from '../model/browse'
import type { BrowseItem } from '../model/item'
import BrowseList from './BrowseList.vue'
import BrowseTools from './BrowseTools.vue'
import PagePreview from './PagePreview.vue'
import PlayerBar from './PlayerBar.vue'

const props = defineProps<{
  browse: Browse
  items: BrowseItem[]
  more?: BrowseItem[]
  /** what the filters narrow down */
  pieces: Findable[]
  placeholder: string
  sorts?: { value: string; label: string }[]
  letters?: string[]
  /** what the list is of, besides the search, the filters and the sort */
  place?: string
  /** the `front` slot shows instead of the tools and the list */
  front?: boolean
  selected?: (id: string) => boolean
  held?: (id: string) => boolean
  draggable?: boolean
  dragged?: string
  ordering?: boolean
}>()
const search = defineModel<string>('search', { required: true })
const facets = defineModel<Facets>('facets', { required: true })
const sort = defineModel<string>('sort')
const emit = defineEmits<{
  press: [item: BrowseItem]
  open: [item: BrowseItem]
  drag: [e: DragEvent, item: BrowseItem]
  dragEnd: []
  over: [at: number]
  put: []
  menu: [e: MouseEvent, item: BrowseItem]
}>()

const look = usePreference('browseLook')
const words = computed(() => searchWords(search.value))
const { countUsage } = useAdapters()
const route = useRoute()
// a search counts once, not at every letter; what was typed isn't sent
watch(
  () => words.value.length > 0,
  (on) => on && countUsage('search-used', String(route.name)),
)
const place = computed(() =>
  JSON.stringify([props.place, search.value, facets.value, sort.value]),
)
const field = useTemplateRef('field')
const choosing = computed(() => !!props.selected)

function onKey(e: KeyboardEvent) {
  if (e.defaultPrevented || e.ctrlKey || e.metaKey || e.altKey) return
  if (document.querySelector('[role=dialog],[role=menu]')) return
  const target = e.target as HTMLElement
  const typing = target.closest('input, textarea, select, [contenteditable]')
  if (e.key === '/' && !typing) {
    e.preventDefault()
    field.value?.focus()
    return
  }
  const { browse } = props
  if (!browse.current.value || typing || choosing.value) return
  // the arrows belong to the stages and the look switch while they have focus
  if (target.closest('[role=radiogroup]')) return
  if (e.key === 'ArrowLeft') browse.step(-1)
  else if (e.key === 'ArrowRight') browse.step(1)
  else if (e.key === ' ' && !target.closest('button, a')) browse.toggle(browse.current.value)
  else if (e.key === 'Escape') {
    if (browse.pageOpen.value) browse.showPage(false)
    else browse.close()
  } else return
  e.preventDefault()
}
onMounted(() => window.addEventListener('keydown', onKey))
onBeforeUnmount(() => window.removeEventListener('keydown', onKey))
function onSearchKey(e: KeyboardEvent) {
  if (e.key === 'Escape' && search.value) {
    e.preventDefault()
    search.value = ''
  }
  const first = props.items[0] ?? props.more?.[0]
  if (e.key === 'Enter' && first && search.value.trim()) emit('press', first)
}
</script>

<template>
  <div class="flex min-h-0 flex-1 flex-col">
    <SearchField
      ref="field"
      v-model="search"
      large
      :placeholder="placeholder"
      :no-matches="!front && items.length === 0"
      class="shrink-0"
      @keydown="onSearchKey"
    />
    <slot v-if="front" name="front" />
    <template v-else>
      <BrowseTools
        v-model:facets="facets"
        v-model:sort="sort"
        :look="look"
        :pieces="pieces"
        :search="search"
        :sorts="sorts"
        :count="items.length"
        class="my-3.5 shrink-0"
        @update:look="look = $event as BrowseLook"
      >
        <template v-if="$slots.lead" #lead><slot name="lead" /></template>
      </BrowseTools>
      <div class="relative flex min-h-[300px] flex-1 gap-4 @container/area">
        <BrowseList
          :items="items"
          :more="more"
          :look="look"
          :words="words"
          :browse="browse"
          :letters="letters"
          :place="place"
          :selected="selected"
          :held="held"
          :draggable="draggable"
          :dragged="dragged"
          :ordering="ordering"
          @over="emit('over', $event)"
          @put="emit('put')"
          :class="browse.current.value && browse.pageOpen.value && '@max-[620px]/area:invisible'"
          @press="emit('press', $event)"
          @open="emit('open', $event)"
          @drag="(e, item) => emit('drag', e, item)"
          @drag-end="emit('dragEnd')"
          @menu="(e, item) => emit('menu', e, item)"
        >
          <template v-if="$slots.menu" #menu="{ item }"><slot name="menu" :item="item" /></template>
          <template #after><slot name="after" /></template>
          <template #empty><slot name="empty" /></template>
        </BrowseList>
        <PagePreview
          v-if="browse.current.value && browse.pageOpen.value"
          :browse="browse"
          :item="browse.current.value"
        >
          <template #which><slot name="which" :item="browse.current.value" /></template>
          <template #actions><slot name="actions" :item="browse.current.value" /></template>
          <template #notice><slot name="notice" :item="browse.current.value" /></template>
        </PagePreview>
      </div>
    </template>
    <PlayerBar v-if="browse.current.value && !choosing" :browse="browse" :item="browse.current.value">
      <template #which><slot name="which" :item="browse.current.value" /></template>
      <template #action><slot name="action" :item="browse.current.value" /></template>
    </PlayerBar>
  </div>
</template>
