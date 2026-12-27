<script setup lang="ts">
// A piece in a list, as its first line of music, its first page or its name.
// The whole tile is one button; the play button and the `menu` slot (shown
// on hover, always on touch) sit above it. While pieces are chosen
// (`selected` set) the tile is a checkbox, shown in the play button's place;
// a `held` one can't be changed. `current` is the piece in the player bar.
import { Checkbox } from '@/shared/ui/checkbox'
import { Icon } from '@/shared/ui/icon'
import { FirstLine, FirstPage } from '@/entities/music'
import { collectionMark, type BrowseLook } from '@piano-staff/core'
import type { Browse } from '../model/browse'
import type { BrowseItem } from '../model/item'
import CollectionMark from './CollectionMark.vue'
import ListenButton from './ListenButton.vue'
import MarkedText from './MarkedText.vue'
import PieceTag from './PieceTag.vue'

// `selected` stays undefined when not given (not choosing), not false
withDefaults(
  defineProps<{
    item: BrowseItem
    look: BrowseLook
    browse: Browse
    words: string[]
    /** a list too narrow for the names' columns */
    narrow?: boolean
    current?: boolean
    selected?: boolean
    held?: boolean
  }>(),
  { selected: undefined },
)
const emit = defineEmits<{ press: []; open: [] }>()
/** what a screen reader adds to the title and composer */
const describe = ({ status, found, collections, tags }: BrowseItem) =>
  [status, ...(tags ?? []), found, collections?.length && collectionMark(collections).label].filter(Boolean).join(', ')
const versions = (n?: number) => (n && n > 1 ? `${n} versions` : '')
const measures = (bars?: string) =>
  bars ? `${bars} ${bars === '1' ? 'measure' : 'measures'}` : ''
</script>

<template>
  <div
    :data-current="current || undefined"
    :class="[
      'group relative h-full transition-colors duration-150',
      look === 'pages' ? 'rounded-control p-2' : 'border-b border-hair',
      look === 'lines' && 'border-r px-4 pt-3 pb-2',
      look === 'names' &&
        (narrow
          ? 'grid grid-cols-[auto_minmax(0,1fr)_auto] content-center items-center gap-x-3.5 px-3.5'
          : 'grid grid-cols-[auto_minmax(0,2fr)_minmax(0,1.4fr)_136px_100px_132px] items-center gap-x-4 px-4'),
      current || (selected && !held) ? 'bg-accent-soft' : 'pointer-fine:hover:bg-card-hover',
      look === 'names' && $slots.menu && selected === undefined && 'pointer-coarse:pe-14',
      held && 'opacity-50',
    ]"
  >
    <button
      type="button"
      :role="selected === undefined ? undefined : 'checkbox'"
      :aria-checked="selected"
      :aria-disabled="held || undefined"
      :aria-current="current || undefined"
      :aria-label="[item.title, item.composer].filter(Boolean).join(', ')"
      :aria-description="describe(item)"
      class="absolute inset-0 z-[1] outline-none focus-visible:rounded-xs focus-visible:outline-2 focus-visible:-outline-offset-3 focus-visible:outline-accent"
      @click="emit('press')"
      @dblclick="emit('open')"
    />

    <template v-if="look === 'pages'">
      <FirstPage
        :music="item.music"
        :title="item.title"
        :composer="item.composer"
        class="h-[216px]"
      >
        <template #title><MarkedText :text="item.title" :words="words" /></template>
        <template #composer><MarkedText :text="item.composer" :words="words" /></template>
      </FirstPage>
      <!-- on the page's bottom left corner, a little over its edge -->
      <div class="pointer-events-none absolute top-2 left-1 flex h-[208px] flex-col items-start justify-end gap-2">
        <PieceTag v-for="tag in item.tags" :key="tag" :tag="tag" class="shadow-rest" />
      </div>
      <p class="flex items-baseline justify-between gap-2.5 px-0.5 pt-2 text-meta text-ink-2">
        <span :class="['flex min-w-0 items-center gap-1 truncate', item.update && 'font-semibold text-accent']">
          <Icon v-if="item.checked" name="check" :size="13" />{{ item.status }}
        </span>
        <CollectionMark
          v-if="item.collections?.length"
          :names="item.collections"
          :size="14"
          class="z-[2] me-auto ms-2"
          @click="emit('press')"
        />
        <span class="truncate"
          ><mark v-if="item.found" class="bg-transparent text-accent">{{ item.found }}</mark
          ><template v-else>{{ versions(item.versions) }}</template></span
        >
      </p>
    </template>

    <template v-else-if="look === 'lines'">
      <div class="flex items-center gap-3">
        <Checkbox v-if="selected !== undefined" decorative :model-value="selected" />
        <ListenButton v-else :item="item" :browse="browse" />
        <div class="min-w-0 flex-1">
          <p class="flex items-baseline gap-2.5">
            <span class="min-w-0 flex-1 truncate text-title text-ink"
              ><MarkedText :text="item.title" :words="words"
            /></span>
            <span
              class="flex shrink-0 items-center gap-1 text-meta transition-opacity duration-150"
              :class="[
                item.update ? 'font-semibold text-accent' : 'text-ink-2',
                $slots.menu && selected === undefined && 'pointer-fine:group-hover:opacity-0 pointer-fine:group-focus-within:opacity-0 pointer-fine:group-has-data-[state=open]:opacity-0',
              ]"
            >
              <Icon v-if="item.checked" name="check" :size="13" />{{ item.status }}
            </span>
          </p>
          <div class="flex items-center gap-2.5">
            <p class="truncate empty:hidden text-meta text-ink-2">
              <MarkedText :text="item.composer" :words="words" /><template
                v-if="versions(item.versions)"
              >
                · {{ versions(item.versions) }}</template
              ><template v-if="item.found">
                · <mark class="rounded-[2px] bg-accent-soft-solid font-semibold text-accent">{{ item.found }}</mark></template
              >
            </p>
            <PieceTag v-for="tag in item.tags" :key="tag" :tag="tag" />
            <CollectionMark
              v-if="item.collections?.length"
              :names="item.collections"
              :size="14"
              class="z-[2] -mt-0.5"
              @click="emit('press')"
            />
          </div>
        </div>
        <span
          v-if="$slots.menu && selected === undefined"
          class="relative z-[2] hidden shrink-0 pointer-coarse:block"
          ><slot name="menu"
        /></span>
      </div>
      <FirstLine :music="item.music" class="mt-1 h-[60px] [--staff-space:3.9px]" />
    </template>

    <template v-else>
      <Checkbox
        v-if="selected !== undefined"
        decorative
        :model-value="selected"
        :class="narrow && 'row-span-2'"
      />
      <ListenButton
        v-else
        :item="item"
        :browse="browse"
        :class="[narrow ? 'row-span-2' : 'pointer-fine:size-8']"
      />
      <span class="flex min-w-0 items-baseline gap-2.5">
        <span class="truncate text-title text-ink"
          ><MarkedText :text="item.title" :words="words"
        /></span>
        <CollectionMark
          v-if="item.collections?.length"
          :names="item.collections"
          :size="14"
          class="z-[2]"
          @click="emit('press')"
        />
        <template v-if="!narrow">
          <PieceTag v-for="tag in item.tags" :key="tag" :tag="tag" />
        </template>
      </span>
      <span
        :class="[
          'flex min-w-0 items-center gap-2.5 text-meta text-ink-2',
          narrow && 'col-start-2 col-end-4 row-start-2',
        ]"
      >
        <span class="truncate empty:hidden"
          ><MarkedText :text="item.composer" :words="words" /><template v-if="item.found">
            · <mark class="rounded-[2px] bg-accent-soft-solid font-semibold text-accent">{{ item.found }}</mark></template
          ></span
        >
        <template v-if="narrow">
          <PieceTag v-for="tag in item.tags" :key="tag" :tag="tag" />
        </template>
      </span>
      <template v-if="!narrow">
        <span class="truncate text-meta text-ink-2">{{ item.key }}</span>
        <span class="truncate text-meta text-ink-2">{{
          item.versions === undefined ? measures(item.bars) : versions(item.versions) || '1 version'
        }}</span>
      </template>
      <span
        :class="[
          'flex items-center justify-end gap-1 truncate text-meta',
          item.update ? 'font-semibold text-accent' : 'text-ink-2',
          $slots.menu &&
            selected === undefined &&
            'transition-opacity duration-150 pointer-fine:group-hover:opacity-0 pointer-fine:group-focus-within:opacity-0 pointer-fine:group-has-data-[state=open]:opacity-0',
          narrow && 'col-start-3 row-start-1',
        ]"
        ><Icon v-if="item.checked" name="check" :size="13" />{{ item.status }}</span
      >
    </template>

    <div
      v-if="look === 'pages' && selected === undefined"
      class="absolute right-4 bottom-14 z-[2] rounded-control shadow-raised"
    >
      <ListenButton :item="item" :browse="browse" />
    </div>
    <Checkbox
      v-else-if="look === 'pages'"
      decorative
      :model-value="selected"
      class="absolute top-4 left-4"
    />
    <div
      v-if="$slots.menu && selected === undefined"
      :class="[
        'absolute z-[2] transition-opacity duration-150 pointer-fine:opacity-0 pointer-fine:group-hover:opacity-100 pointer-fine:focus-within:opacity-100 pointer-fine:has-data-[state=open]:opacity-100',
        look === 'pages'
          ? 'top-3.5 right-3.5 pointer-coarse:top-auto pointer-coarse:right-1 pointer-coarse:bottom-0'
          : 'right-3',
        look === 'lines' && 'top-3.5 pointer-coarse:hidden',
        look === 'names' && 'top-1/2 -translate-y-1/2 pointer-coarse:right-1.5',
      ]"
    >
      <slot name="menu" />
    </div>
    <span
      v-if="browse.listen.now.value === item.id"
      aria-hidden="true"
      class="absolute inset-x-0 bottom-0 z-[3] h-[3px] origin-left bg-accent"
      :style="{ transform: `scaleX(${browse.listen.share.value})` }"
    />
  </div>
</template>
