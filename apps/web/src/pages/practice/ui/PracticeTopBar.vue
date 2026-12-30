<script setup lang="ts">
// The floating top bar (DESIGN.md, Practice is immersive): back, the title
// with "Measure n of N", the centred Sheet | Falling notes toggle, zoom, the
// layout (Page, Two pages where there is room, Continuous; icons only when it
// has three), the pin, the cog (Practice settings) and More at the end: Edit (opens the editor at that
// measure), Move to, Add to collection and Page breaks. Tablet keeps it in one row
// with an icon back button and an icon-only layout; narrow (`phone`) it shows
// back, the title, the icon-only toggle and its own More (the `more` slot),
// which holds zoom and the layout too, with the cog before it. A score of Shared that isn't in the
// Library (no `stage`) has Add to library, and no Edit or Move to.
import { computed } from 'vue'
import type { SheetLayout } from '@piano-staff/core'
import { Button } from '@/shared/ui/button'
import type { Choice } from '@/shared/ui/choice'
import { Icon } from '@/shared/ui/icon'
import { MoreMenu, type MenuItem } from '@/shared/ui/more-menu'
import { SegmentedControl } from '@/shared/ui/segmented'
import { Stepper } from '@/shared/ui/stepper'

export type PracticeView = 'sheet' | 'falling'

const props = defineProps<{
  title: string
  composer: string
  bar: string
  lastBar: string
  mode: 'phone' | 'tablet' | 'desktop'
  /** the sheet area has room for Two pages */
  twoPages: boolean
  /** the piece prints on one page, so Two pages has nothing to pair */
  onePage: boolean
  /** the pages show their breaks */
  pageBreaks: boolean
  /** the piece's stage, and the stages to move it to */
  stage?: string
  stages: Choice[]
  /** the Add to collection checklist */
  collections: Choice[]
  adding?: boolean
  addFailed?: boolean
}>()
const emit = defineEmits<{
  back: []
  pageBreaks: []
  edit: []
  add: []
  settings: []
  about: []
}>()
const view = defineModel<PracticeView>('view', { required: true })
/** percent */
const zoom = defineModel<number>('zoom', { required: true })
const layout = defineModel<SheetLayout>('layout', { required: true })
const pinned = defineModel<boolean>('pinned', { required: true })
const menuOpen = defineModel<boolean>('menuOpen', { required: true })

const VIEWS = [
  { value: 'sheet', label: 'Sheet', icon: 'music' as const },
  {
    value: 'falling',
    label: 'Falling notes',
    icon: 'align-end-horizontal' as const,
  },
]
const LAYOUTS = [
  { value: 'page', label: 'Page', icon: 'file-text' as const },
  { value: 'two-pages', label: 'Two pages', icon: 'columns-2' as const },
  { value: 'continuous', label: 'Continuous', icon: 'align-justify' as const },
]
const viewModel = computed({
  get: () => view.value,
  set: (v: string) => (view.value = v as PracticeView),
})
const layoutModel = computed({
  get: () => layout.value,
  set: (v: string) => (layout.value = v as SheetLayout),
})
const layouts = computed(() =>
  props.twoPages
    ? LAYOUTS.map((l) =>
        l.value === 'two-pages' && props.onePage
          ? { ...l, disabled: true, hint: 'This score fits on one page' }
          : l,
      )
    : LAYOUTS.filter((l) => l.value !== 'two-pages'),
)
const menu = computed<MenuItem[]>(() => [
  ...(props.stage
    ? [
        { icon: 'pencil' as const, label: 'Edit', key: 'E', run: () => emit('edit') },
        { icon: 'folder-input' as const, label: 'Move to', value: props.stage, sub: props.stages },
        {
          icon: 'bookmark' as const,
          label: 'Add to collection',
          sub: props.collections,
          subWidth: 250,
          checklist: true,
        },
      ]
    : []),
  // the page breaks belong to Page: on for good with Two pages, off with
  // Continuous
  ...(view.value === 'sheet'
    ? [
        {
          icon: 'square-split-vertical' as const,
          label: 'Page breaks',
          group: !!props.stage,
          checked: props.pageBreaks,
          disabled: layout.value !== 'page',
          hint:
            layout.value === 'continuous'
              ? 'Show in Page layout'
              : layout.value === 'two-pages'
                ? 'Always shown with Two pages'
                : undefined,
          run: () => emit('pageBreaks'),
        },
      ]
    : []),
])
const percent = (z: number) => `${z}%`
</script>

<template>
  <header
    :class="[
      'flex items-center rounded-card border border-hair bg-card shadow-raised',
      mode === 'phone' ? 'h-14 gap-1 px-1.5' : 'h-[58px] gap-3 px-2.5',
    ]"
  >
    <button
      v-if="mode === 'desktop'"
      type="button"
      class="flex h-10 shrink-0 items-center gap-1.5 rounded-control border border-hair bg-card px-3 text-control font-semibold text-ink pointer-fine:hover:border-hair-strong pointer-fine:hover:bg-card-hover"
      @click="emit('back')"
    >
      <Icon name="chevron-left" :size="18" />
      {{ stage ? 'Library' : 'Back' }}
    </button>
    <Button
      v-else
      :kind="mode === 'phone' ? 'icon-plain' : 'icon'"
      :size="mode === 'phone' ? 'touch' : 'md'"
      icon="chevron-left"
      :label="stage ? 'Back to Library' : 'Back'"
      @press="emit('back')"
    />
    <div
      :class="[
        'relative min-w-0',
        mode === 'phone' && 'flex-1 text-center',
        // up to the centred toggle, less Add to library where it is shown
        mode === 'desktop' &&
          (stage ? 'max-w-[calc(50%-292px)]' : 'max-w-[calc(50%-452px)]'),
      ]"
    >
      <p class="truncate text-meta text-ink-2" data-testid="bar-readout">
        Measure <b class="font-bold text-ink">{{ bar }}</b> of {{ lastBar
        }}<template v-if="composer && mode !== 'phone'">
          · {{ composer }}</template
        >
      </p>
      <h1
        :class="[
          'text-ink',
          mode === 'phone'
            ? 'text-[15px] leading-5 font-semibold'
            : 'text-title font-bold',
        ]"
      >
        <!-- takes the whole block, the measure line too -->
        <button
          type="button"
          title="About this score"
          class="group inline-flex max-w-full items-center gap-1.5 rounded-xs align-top after:absolute after:-inset-y-1 after:inset-x-0 after:content-['']"
          @click="emit('about')"
        >
          <span class="truncate underline-offset-3 pointer-fine:group-hover:underline">{{ title }}</span>
          <Icon name="info" :size="16" class="shrink-0 text-ink-2" />
        </button>
      </h1>
    </div>
    <Button
      v-if="mode !== 'phone' && !stage"
      :kind="mode === 'tablet' ? 'icon' : 'ghost'"
      icon="plus"
      :label="addFailed ? 'Try again' : 'Add to library'"
      :loading="adding"
      :title="mode === 'tablet' ? 'Add to library' : 'Keeps your place and practice time'"
      class="shrink-0"
      @press="emit('add')"
    />
    <SegmentedControl
      v-model="viewModel"
      :items="VIEWS"
      :icons-only="mode === 'phone'"
      aria-label="View"
      data-testid="view-toggle"
      :class="mode === 'desktop' && 'absolute left-1/2 -translate-x-1/2'"
    />
    <template v-if="mode === 'phone'">
      <Button
        kind="icon-plain"
        size="touch"
        icon="settings"
        label="Practice settings"
        @press="emit('settings')"
      />
      <slot name="more" />
    </template>
    <template v-else>
      <Stepper
        v-model="zoom"
        :min="50"
        :max="200"
        :step="10"
        :format="percent"
        :aria-label="view === 'sheet' ? 'Zoom' : 'Note speed'"
        class="ml-auto"
      />
      <SegmentedControl
        v-if="view === 'sheet'"
        v-model="layoutModel"
        :items="layouts"
        :icons-only="mode === 'tablet' || twoPages"
        :wide="twoPages"
        aria-label="Layout"
      />
      <button
        type="button"
        :aria-pressed="pinned"
        aria-label="Keep the controls shown"
        title="Keep the controls shown"
        :class="[
          'grid size-10 shrink-0 place-items-center rounded-control border transition-colors duration-150 pointer-coarse:size-11',
          pinned
            ? 'border-accent bg-accent-soft-solid text-accent'
            : 'border-hair bg-card text-ink pointer-fine:hover:border-hair-strong pointer-fine:hover:bg-card-hover',
        ]"
        @click="pinned = !pinned"
      >
        <Icon name="pin" :size="18" />
      </button>
      <Button
        kind="icon"
        icon="settings"
        label="Practice settings"
        title="Practice settings"
        class="pointer-coarse:size-11"
        @press="emit('settings')"
      />
      <!-- nothing is in it for a score of Shared in the falling view -->
      <MoreMenu
        v-if="menu.length"
        v-model:open="menuOpen"
        bar
        label="More"
        :width="250"
        :items="menu"
      />
    </template>
  </header>
</template>
