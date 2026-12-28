<script setup lang="ts">
// The editor's top bar (DESIGN.md, Score editor › Saving › Phone and
// tablet). Desktop (and landscape tablet, its controls at 44px on touch):
// a 58px floating card with Library back, the title over the save line,
// then undo, redo, Listen (Space), Play it in (the page's `play-it-in` slot,
// told whether the bar is compact), the zoom stepper, Cancel and Save.
// Portrait tablet: the floating 60px bar without a Library back (Cancel is
// the one way out), Listen as a 44px icon, and every control at 44px. Phone: a
// 56px full-width card bar: ×, the title (16/700) over the save line
// (12px), undo, ⋯ (a 260px menu: Redo, Listen and a Zoom row with the
// stepper; Play it in there starts recording with the settings it has) and
// Save at 36px. With nothing to save, Open stands in Save's place and opens
// the score for practice (Save, disabled, for a new piece being set up); a
// failed save turns the save line to warn (13/600). The title is a button
// (a chevron shows on hover, always on touch) opening the title menu, a
// 280px card menu: Details…, Import again…, and after a divider Export… (the piece as last
// saved). A piece not saved yet has no menu.
import { computed } from 'vue'
import {
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuPortal,
  DropdownMenuRoot,
  DropdownMenuSeparator,
  DropdownMenuTrigger,
} from 'reka-ui'
import { RAIL_WIDTH, SIDEBAR_WIDTH, useShellWidth } from '@/shared/lib/shell'
import { Button } from '@/shared/ui/button'
import { Icon } from '@/shared/ui/icon'
import { Stepper } from '@/shared/ui/stepper'
import RecordMark from './RecordMark.vue'

defineProps<{
  title: string
  /** "Editing · unsaved changes" */
  saveLine: string
  saveFailed: boolean
  canSave: boolean
  /** saved as it is, so it can be opened for practice */
  canOpen: boolean
  saving: boolean
  canUndo: boolean
  canRedo: boolean
  listening: boolean
  /** the title menu is offered (not while a new piece is being set up) */
  menu: boolean
}>()
const emit = defineEmits<{
  back: []
  undo: []
  redo: []
  cancel: []
  save: []
  open: []
  listen: []
  details: []
  importAgain: []
  export: []
  playIn: []
}>()
/** percent */
const zoom = defineModel<number>('zoom', { required: true })
const percent = (z: number) => `${z}%`
const ITEM =
  'flex cursor-pointer flex-col rounded-control px-2.5 py-2 outline-none data-highlighted:bg-accent-soft'
const MORE_ITEM =
  'flex h-9 cursor-pointer items-center gap-2.5 rounded-control px-2.5 text-control font-medium text-ink outline-none data-disabled:cursor-default data-disabled:opacity-40 data-highlighted:bg-accent-soft pointer-coarse:h-11'

const shellWidth = useShellWidth()
const layout = computed(() =>
  shellWidth.value < RAIL_WIDTH
    ? 'phone'
    : shellWidth.value < SIDEBAR_WIDTH
      ? 'tablet'
      : 'desktop',
)
/** controls at 44px: phone, tablet, and the desktop bar on touch */
const coarse = matchMedia('(pointer: coarse)').matches
const size = computed(() =>
  coarse || layout.value !== 'desktop' ? 'touch' : 'md',
)
</script>

<template>
  <header
    :class="[
      'flex items-center border-hair bg-card',
      layout === 'phone'
        ? 'h-14 gap-0.5 border-b ps-1 pe-2.5'
        : 'rounded-card border shadow-raised',
      layout === 'tablet' && 'h-[60px] gap-1.5 px-2',
      layout === 'desktop' && 'h-[58px] gap-2 px-2.5',
    ]"
  >
    <button
      v-if="layout === 'desktop'"
      type="button"
      aria-label="Back to Library"
      class="flex h-10 shrink-0 items-center gap-1.5 rounded-control border border-hair bg-card px-3 text-control font-semibold text-ink pointer-fine:hover:border-hair-strong pointer-fine:hover:bg-card-hover pointer-coarse:h-11"
      @click="emit('back')"
    >
      <Icon name="chevron-left" :size="18" />
      <span aria-hidden="true">Library</span>
    </button>
    <Button
      v-else-if="layout === 'phone'"
      kind="icon-plain"
      size="touch"
      icon="x"
      label="Cancel"
      @press="emit('cancel')"
    />
    <div :class="['min-w-0 flex-1', layout === 'desktop' && 'ms-1', layout === 'tablet' && 'ms-2']">
      <DropdownMenuRoot v-if="menu" :modal="false">
        <h1 class="flex min-w-0">
          <DropdownMenuTrigger
            class="group relative -mx-1.5 flex max-w-full items-center gap-1 rounded-control px-1.5 text-left outline-none pointer-coarse:after:absolute pointer-coarse:after:inset-x-0 pointer-coarse:after:-inset-y-3 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-accent pointer-fine:hover:bg-accent-soft data-[state=open]:bg-accent-soft"
            data-testid="title-menu"
          >
            <span class="truncate text-title font-bold text-ink">{{
              title
            }}</span>
            <Icon
              name="chevron-down"
              :size="16"
              class="shrink-0 text-ink-2 opacity-0 transition-opacity duration-150 group-focus-visible:opacity-100 group-data-[state=open]:opacity-100 pointer-fine:group-hover:opacity-100 pointer-coarse:opacity-100"
            />
          </DropdownMenuTrigger>
        </h1>
        <DropdownMenuPortal>
          <DropdownMenuContent
            align="start"
            :side-offset="layout === 'phone' ? 16 : 26"
            class="z-50 flex w-[280px] flex-col rounded-card border border-hair bg-card p-1.5 shadow-raised data-[state=open]:animate-pop-in"
          >
            <DropdownMenuItem :class="ITEM" @select="emit('details')">
              <span class="text-control font-medium text-ink">Details…</span>
            </DropdownMenuItem>
            <DropdownMenuItem :class="ITEM" @select="emit('importAgain')">
              <span class="text-control font-medium text-ink">Import again…</span>
            </DropdownMenuItem>
            <DropdownMenuSeparator class="my-1 h-px bg-hair" />
            <DropdownMenuItem :class="ITEM" @select="emit('export')">
              <span
                class="flex items-center gap-2 text-control font-medium text-ink"
              >
                <Icon name="download" :size="16" class="text-ink-2" />
                Export…
              </span>
              <span class="ps-6 text-meta text-ink-2"
                >The score as last saved</span
              >
            </DropdownMenuItem>
          </DropdownMenuContent>
        </DropdownMenuPortal>
      </DropdownMenuRoot>
      <h1 v-else class="truncate text-title font-bold text-ink">{{ title }}</h1>
      <p
        :class="[
          'truncate',
          saveFailed
            ? 'text-meta font-semibold text-warn'
            : layout === 'phone'
              ? 'text-label text-ink-2'
              : 'text-meta text-ink-2',
        ]"
        role="status"
        data-testid="save-line"
      >
        {{ saveLine }}
      </p>
    </div>
    <Button
      kind="icon-plain"
      :size="size"
      icon="undo-2"
      label="Undo"
      :disabled="!canUndo"
      title="Undo · Ctrl Z"
      @press="emit('undo')"
    />

    <!-- phone: Redo, Listen and Zoom in the ⋯ menu -->
    <DropdownMenuRoot v-if="layout === 'phone'" :modal="false">
      <DropdownMenuTrigger
        aria-label="More"
        class="grid size-11 shrink-0 place-items-center rounded-control text-ink outline-none focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-accent data-[state=open]:bg-accent-soft data-[state=open]:text-accent"
      >
        <Icon name="ellipsis" :size="20" />
      </DropdownMenuTrigger>
      <DropdownMenuPortal>
        <DropdownMenuContent
          align="end"
          :side-offset="8"
          :align-offset="-69"
          class="z-50 flex w-[260px] flex-col rounded-card border border-hair bg-card p-1.5 shadow-raised data-[state=open]:animate-pop-in"
        >
          <DropdownMenuItem
            :class="MORE_ITEM"
            :disabled="!canRedo"
            @select="emit('redo')"
          >
            <Icon name="redo-2" :size="16" class="text-ink-2" />
            Redo
          </DropdownMenuItem>
          <DropdownMenuSeparator class="my-1 h-px bg-hair" />
          <DropdownMenuItem
            :class="MORE_ITEM"
            data-testid="listen"
            @select="emit('listen')"
          >
            <Icon
              :name="listening ? 'pause' : 'play'"
              :size="14"
              fill="currentColor"
              class="text-ink-2"
            />
            {{ listening ? 'Stop' : 'Listen' }}
          </DropdownMenuItem>
          <DropdownMenuItem
            :class="MORE_ITEM"
            data-testid="play-it-in"
            @select="emit('playIn')"
          >
            <RecordMark :size="16" />
            Play it in
          </DropdownMenuItem>
          <DropdownMenuItem v-if="menu" :class="MORE_ITEM" @select="emit('importAgain')">
            <Icon name="rotate-cw" :size="16" class="text-ink-2" />
            Import again…
          </DropdownMenuItem>
          <div class="flex items-center gap-2.5 px-2.5 py-2">
            <span class="flex-1 text-control font-medium text-ink">Zoom</span>
            <Stepper
              v-model="zoom"
              :min="50"
              :max="200"
              :step="10"
              :format="percent"
              aria-label="Zoom"
            />
          </div>
        </DropdownMenuContent>
      </DropdownMenuPortal>
    </DropdownMenuRoot>

    <template v-else>
      <Button
        kind="icon-plain"
        :size="size"
        icon="redo-2"
        label="Redo"
        :disabled="!canRedo"
        title="Redo · Ctrl Shift Z"
        @press="emit('redo')"
      />
      <span class="mx-0.5 h-6 w-px shrink-0 bg-hair" aria-hidden="true" />
      <button
        type="button"
        :aria-pressed="listening"
        :aria-label="layout === 'tablet' ? 'Listen' : undefined"
        :title="listening ? 'Stop · Space' : 'Listen from the caret · Space'"
        :class="[
          'flex shrink-0 items-center justify-center gap-2 rounded-control text-control font-semibold transition-colors duration-150',
          layout === 'tablet' ? 'size-11' : 'h-10 px-2.5 pointer-coarse:h-11',
          listening
            ? 'bg-accent-soft text-accent'
            : 'text-ink pointer-fine:hover:bg-accent-soft',
        ]"
        data-testid="listen"
        @click="emit('listen')"
      >
        <Icon
          :name="listening ? 'pause' : 'play'"
          :size="12"
          fill="currentColor"
        />
        <template v-if="layout === 'desktop'">
          Listen
          <kbd
            class="inline-flex h-5 items-center rounded-xs border border-hair-strong bg-thumb px-[5px] font-sans text-tab font-semibold text-ink-2 pointer-coarse:hidden"
            >Space</kbd
          >
        </template>
      </button>
      <slot name="play-it-in" :compact="layout === 'tablet'" />
      <span class="mx-0.5 h-6 w-px shrink-0 bg-hair" aria-hidden="true" />
      <Stepper
        v-model="zoom"
        :min="50"
        :max="200"
        :step="10"
        :format="percent"
        aria-label="Zoom"
        :class="layout === 'tablet' && 'h-11!'"
      />
      <Button
        kind="ghost"
        :size="size"
        label="Cancel"
        class="ms-1"
        @press="emit('cancel')"
      />
    </template>
    <span
      :title="canOpen ? 'Practise this score' : canSave ? 'Save · Ctrl S' : 'No changes to save'"
      :class="['flex', layout === 'phone' && 'ms-1']"
    >
      <Button
        v-if="canOpen"
        label="Open"
        :size="layout === 'phone' ? 'sm' : size"
        data-testid="open"
        @press="emit('open')"
      />
      <Button
        v-else
        label="Save"
        :size="layout === 'phone' ? 'sm' : size"
        :disabled="!canSave"
        :loading="saving"
        data-testid="save"
        @press="emit('save')"
      />
    </span>
  </header>
</template>
