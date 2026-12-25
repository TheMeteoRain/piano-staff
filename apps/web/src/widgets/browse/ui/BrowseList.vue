<script setup lang="ts">
// The scrolling list of pieces, as first lines, first pages or names. It
// fits as many in a row as its own width has room for, draws only the rows
// in sight (Shared holds thousands), and keeps its place when the look or
// the width changes. Sorted by title or composer (`letters`), a long list
// has the alphabet at its side. A piece dragged over an `ordering` list says
// which place it is over, and the others make room. What floats over the
// list's end is cleared by --list-end. The `menu` slot is a piece's own; `after`
// follows the pieces, and `empty` stands in for them.
import {
  computed,
  nextTick,
  onBeforeUnmount,
  onMounted,
  ref,
  useTemplateRef,
  watch,
} from 'vue'
import type { BrowseLook } from '@piano-staff/core'
import type { Browse } from '../model/browse'
import type { BrowseItem } from '../model/item'
import { inSight, keptTop, layoutOf, revealTop } from '../model/layout'
import PieceTile from './PieceTile.vue'

const props = defineProps<{
  items: BrowseItem[]
  /** more pieces under the list, drawn in its layout under the `after` slot */
  more?: BrowseItem[]
  look: BrowseLook
  words: string[]
  browse: Browse
  /** the letter each piece files under, when the list is sorted by it */
  letters?: string[]
  /** a list of something else starts at its top: the search, the filters */
  place: string
  /** set while pieces are chosen */
  selected?: (id: string) => boolean
  held?: (id: string) => boolean
  dragged?: string
  draggable?: boolean
  /** the dragged piece can be put at a place in the list */
  ordering?: boolean
}>()
const emit = defineEmits<{
  press: [item: BrowseItem]
  open: [item: BrowseItem]
  drag: [e: DragEvent, item: BrowseItem]
  dragEnd: []
  /** the dragged piece is over this place in the list */
  over: [at: number]
  /** it is dropped there */
  put: []
  /** a right click on a piece of the list, or the Menu key */
  menu: [e: MouseEvent, item: BrowseItem]
}>()

const scroller = useTemplateRef('scroller')
const size = ref({ width: 0, height: 0 })
const top = ref(0)
let observer: ResizeObserver | undefined
onMounted(() => {
  const el = scroller.value!
  const measure = () => (size.value = { width: el.clientWidth, height: el.clientHeight })
  measure()
  observer = new ResizeObserver(measure)
  observer.observe(el)
})
onBeforeUnmount(() => observer?.disconnect())

const layout = computed(() => layoutOf(props.look, size.value.width))
const narrow = computed(() => size.value.width < 560)
const drawn = computed(() => {
  const { from, to } = inSight(layout.value, props.items.length, top.value, size.value.height)
  const shown = props.items.slice(from, to).map((item, i) => ({ item, at: from + i }))
  // the browser ends a drag whose element goes, so it stays, out of sight too
  const at = props.items.findIndex((i) => i.id === props.dragged)
  return at < 0 || (at >= from && at < to) ? shown : [...shown, { item: props.items[at]!, at }]
})
const place = (at: number) => {
  const { columns, row } = layout.value
  return {
    top: `${Math.floor(at / columns) * row}px`,
    left: `${((at % columns) * 100) / columns}%`,
    width: `${100 / columns}%`,
    height: `${row}px`,
  }
}
function onOver(e: DragEvent) {
  if (!props.ordering || !props.dragged) return
  e.preventDefault()
  if (e.dataTransfer) e.dataTransfer.dropEffect = 'move'
  const box = scroller.value!.getBoundingClientRect()
  const { columns, row } = layout.value
  const column = Math.floor(((e.clientX - box.left) * columns) / size.value.width)
  const line = Math.floor((e.clientY - box.top + scroller.value!.scrollTop) / row)
  const at = line * columns + Math.max(0, Math.min(columns - 1, column))
  emit('over', Math.max(0, Math.min(props.items.length - 1, at)))
}
// a list that takes on the learner's order by a drop stays where it is
let put = false
function onPut(e: DragEvent) {
  if (!props.ordering || !props.dragged) return
  e.preventDefault()
  put = true
  setTimeout(() => (put = false), 1000)
  emit('put')
}
/** the last tile of a row leaves its line to the panel's edge */
const atEdge = (at: number) => at % layout.value.columns === layout.value.columns - 1

function scrollTo(y: number) {
  if (!scroller.value) return
  scroller.value.scrollTop = y
  top.value = scroller.value.scrollTop
}
watch(layout, async (now, was) => {
  const kept = keptTop(was, now, scroller.value?.scrollTop ?? 0)
  await nextTick()
  scrollTo(kept)
})
watch(
  () => props.place,
  async () => {
    if (put) return
    await nextTick()
    scrollTo(0)
  },
)
// the player bar and the page take room from the list first
watch(props.browse.reveals, async () => {
  await nextTick()
  requestAnimationFrame(() => {
    const at = props.items.findIndex((i) => i.id === props.browse.current.value?.id)
    const el = scroller.value
    if (at >= 0 && el) scrollTo(revealTop(layout.value, at, el.scrollTop, el.clientHeight))
  })
})

const ALPHABET = [...'ABCDEFGHIJKLMNOPQRSTUVWXYZ']
const starts = computed(() => {
  const first = new Map<string, number>()
  if (props.items.length > 40)
    props.letters?.forEach((l, i) => first.has(l) || first.set(l, i))
  return first
})
const jump = (letter: string) =>
  scrollTo(Math.floor(starts.value.get(letter)! / layout.value.columns) * layout.value.row)
</script>

<template>
  <div
    class="flex min-h-0 min-w-0 flex-1 overflow-hidden rounded-card border border-hair bg-card shadow-rest"
  >
    <div
      ref="scroller"
      class="min-w-0 flex-1 scroll-pb-(--list-end) overflow-y-auto overscroll-contain pb-(--list-end) [scrollbar-color:var(--hair-strong)_transparent] [scrollbar-width:thin]"
      @scroll.passive="top = scroller!.scrollTop"
      @dragenter="onOver"
      @dragover="onOver"
      @drop="onPut"
    >
      <slot v-if="items.length === 0" name="empty" />
      <ul
        v-else
        aria-label="Pieces"
        class="relative"
        :style="{ height: `${Math.ceil(items.length / layout.columns) * layout.row}px` }"
      >
        <li
          v-for="{ item, at } in drawn"
          :key="item.id"
          :aria-setsize="items.length"
          :aria-posinset="at + 1"
          :style="place(at)"
          :class="[
            'absolute duration-200',
            dragged ? 'transition-[top,left,opacity]' : 'transition-opacity',
            atEdge(at) && '*:border-r-0',
            dragged === item.id &&
              'outline-2 -outline-offset-2 outline-accent outline-dashed *:opacity-30',
          ]"
          :draggable="draggable"
          @dragstart="emit('drag', $event, item)"
          @dragend="emit('dragEnd')"
          @contextmenu="emit('menu', $event, item)"
        >
          <PieceTile
            :item="item"
            :look="look"
            :words="words"
            :browse="browse"
            :narrow="narrow"
            :current="!selected && browse.current.value?.id === item.id"
            :selected="selected?.(item.id)"
            :held="held?.(item.id)"
            @press="emit('press', item)"
            @open="emit('open', item)"
          >
            <template v-if="$slots.menu" #menu><slot name="menu" :item="item" /></template>
          </PieceTile>
        </li>
      </ul>
      <template v-if="more?.length">
        <slot name="after" />
        <ul
          aria-label="Pieces from Shared"
          class="grid"
          :style="{
            gridTemplateColumns: `repeat(${layout.columns}, minmax(0, 1fr))`,
            gridAutoRows: `${layout.row}px`,
          }"
        >
          <li v-for="(item, i) in more" :key="item.id" :class="atEdge(i) && '*:border-r-0'">
            <PieceTile
              :item="item"
              :look="look"
              :words="words"
              :browse="browse"
              :narrow="narrow"
              :current="browse.current.value?.id === item.id"
              @press="emit('press', item)"
              @open="emit('open', item)"
            />
          </li>
        </ul>
      </template>
    </div>
    <div
      v-if="starts.size"
      role="group"
      aria-label="Jump to a letter"
      class="mb-(--list-end) flex shrink-0 flex-col justify-between py-1.5 pe-1.5 @rail/shell:mb-0"
    >
      <button
        v-for="letter in ALPHABET"
        :key="letter"
        type="button"
        :disabled="!starts.has(letter)"
        class="min-h-0 flex-1 rounded-xs px-1.5 text-tab leading-none font-semibold text-accent disabled:text-ink-2 disabled:opacity-40 enabled:pointer-fine:hover:bg-accent-soft"
        @click="jump(letter)"
      >
        {{ letter }}
      </button>
    </div>
  </div>
</template>
