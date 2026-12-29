<script setup lang="ts">
// The selection bar (DESIGN.md, Score editor › Selection, Touch; Penpot
// `Desktop / Editor · selection`): a 44px card floating 74px above the
// selected range (30px over its first staff's top line; below the range
// where the top bars would cover it), so it never covers the selection. It
// names the range, then Slur, the dynamics, articulation and hairpin menus,
// Up and Down (a step), Copy and More. One menu is open at a time; More is
// a 260px card menu with each action's keys, Delete in ember. On a touch
// screen its actions are 44px; where the bar doesn't fit, Up and Down move
// to the top of More.
//
// It is the content of the PopoverRoot the page puts round the music, so it
// floats over the range's anchor and follows it as the music scrolls. It
// never takes the keyboard's focus on its own, and the music's keys go on
// working while it shows.
//
// `docked` (a narrow screen): a card the page places 8px from the screen's edges over
// the input panel, with the range and a × (clear) on its first line and six
// 44px actions on the second (Slur, dynamics, articulation, hairpin, Copy,
// More, Up and Down at the top of More); its menus open above it, as bottom sheets on a phone.
import { computed, nextTick, ref, useTemplateRef, watch } from 'vue'
import {
  PopoverContent,
  PopoverPortal,
} from 'reka-ui'
import { ARTICULATIONS, DYNAMICS, HAIRPINS } from '@piano-staff/core/score-edit'
import { useOnPhone } from '@/shared/lib/on-phone'
import { useShellWidth } from '@/shared/lib/shell'
import { BottomSheet } from '@/shared/ui/bottom-sheet'
import { Icon } from '@/shared/ui/icon'
import MarkGlyph from './MarkGlyph.vue'
import SelectionMore, { type SelectionRow } from './SelectionMore.vue'
import TileMenu from './TileMenu.vue'

export type SelectionAction =
  | {
      kind:
        | 'slur'
        | 'copy'
        | 'paste'
        | 'voice2'
        | 'flip'
        | 'beam'
        | 'staff'
        | 'delete'
    }
  | { kind: 'dynamic' | 'articulation' | 'hairpin'; mark: string }
  | { kind: 'transpose'; dir: 1 | -1 }
export type SelectionMenu = 'dynamics' | 'articulations' | 'hairpins' | 'more'

const props = defineProps<{
  /** "Measures 5–6" */
  label: string
  /** the range's first measure, as written ("5") */
  first: string
  dynamic?: string
  articulations: string[]
  hairpin?: string
  /** where Move to the other staff goes; none on one staff */
  otherStaff?: 'lower' | 'upper'
  /** whether there is a copy to paste */
  canPaste: boolean
  /** the narrow screen's docked bar */
  docked?: boolean
}>()
const emit = defineEmits<{ act: [action: SelectionAction]; clear: [] }>()
const menu = defineModel<SelectionMenu | undefined>('menu', { required: true })

const DYNAMIC_TILES = DYNAMICS.map((mark) => ({ mark, label: mark }))
const ARTICULATION_NAMES: Record<string, string> = {
  staccato: 'Staccato',
  tenuto: 'Tenuto',
  accent: 'Accent',
  'strong-accent': 'Marcato',
  staccatissimo: 'Staccatissimo',
}
const ARTICULATION_TILES = ARTICULATIONS.map((mark) => ({
  mark,
  label: ARTICULATION_NAMES[mark]!,
}))
const HAIRPIN_TILES = HAIRPINS.map((mark) => ({
  mark,
  label: mark === 'crescendo' ? 'Crescendo' : 'Diminuendo',
}))

const opener = (which: SelectionMenu) => ({
  open: menu.value === which,
  'onUpdate:open': (on: boolean) => {
    if (on) menu.value = which
    else if (menu.value === which) menu.value = undefined
  },
})
const moreOpen = computed({
  get: () => menu.value === 'more',
  set: (on: boolean) => opener('more')['onUpdate:open'](on),
})

// --- the floating bar is compact (Up and Down in More) where it doesn't
// fit: measured with them in, again whenever the screen's width changes
const floatingLabel = useTemplateRef('floatingLabel')
const compact = ref(false)
const width = useShellWidth()
const onPhone = useOnPhone()
watch(
  [width, () => props.label, floatingLabel],
  async () => {
    compact.value = false
    await nextTick()
    const el = floatingLabel.value?.parentElement
    compact.value = !!el && el.scrollWidth > el.clientWidth + 1
  },
  { flush: 'post' },
)

// More's rows: Up and Down first where the bar has no room for them
const rows = computed<SelectionRow[]>(() => [
  ...(props.docked || compact.value
    ? ([
        {
          label: 'Up a step',
          keys: 'Alt ↑',
          action: { kind: 'transpose', dir: 1 },
        },
        {
          label: 'Down a step',
          keys: 'Alt ↓',
          action: { kind: 'transpose', dir: -1 },
        },
        'divider',
      ] as SelectionRow[])
    : []),
  {
    label: 'Paste',
    keys: 'Ctrl V',
    action: { kind: 'paste' },
    disabled: !props.canPaste,
  },
  'divider',
  { label: 'Move to voice 2', keys: 'Ctrl Alt 2', action: { kind: 'voice2' } },
  { label: 'Flip stems', keys: 'X', action: { kind: 'flip' } },
  { label: 'Beam together', keys: 'B', action: { kind: 'beam' } },
  ...(props.otherStaff
    ? ([
        {
          label: `Move to the ${props.otherStaff} staff`,
          keys: `Ctrl Shift ${props.otherStaff === 'lower' ? '↓' : '↑'}`,
          action: { kind: 'staff' },
        },
      ] as SelectionRow[])
    : []),
  'divider',
  {
    label: `Delete ${props.label.toLowerCase()}`,
    keys: 'Ctrl Del',
    action: { kind: 'delete' },
    warn: true,
  },
])
function run(action: SelectionAction) {
  menu.value = undefined
  emit('act', action)
}

// the top and input bars, and the input panel, which the bar never covers
const COLLISION = { top: 140, bottom: 168, left: 16, right: 16 }

const KBD =
  'inline-flex h-5 items-center rounded-xs border border-hair-strong bg-thumb px-[5px] font-sans text-tab font-semibold whitespace-nowrap text-ink-2'
const ACTION =
  'flex h-[34px] items-center gap-1.5 rounded-sm px-2.5 text-meta font-semibold whitespace-nowrap text-ink transition-colors duration-150 pointer-coarse:h-11 pointer-fine:hover:bg-accent-soft'
const CELL =
  'flex h-11 items-center justify-center rounded-sm text-meta font-semibold text-ink transition-colors duration-150 active:bg-accent-soft'
</script>

<template>
  <PopoverPortal v-if="!docked">
    <PopoverContent
      side="top"
      align="start"
      :side-offset="30"
      :align-offset="-2"
      :collision-padding="COLLISION"
      :trap-focus="false"
      role="toolbar"
      aria-label="Selection"
      data-selection-bar
      data-stays
      class="z-40 flex h-11 max-w-[calc(100vw-32px)] items-center gap-0.5 overflow-x-auto rounded-control border border-hair bg-card px-1.5 text-ink shadow-raised outline-none [scrollbar-width:none] *:shrink-0 pointer-coarse:h-[54px]"
      data-testid="selection-bar"
      @open-auto-focus.prevent
      @close-auto-focus.prevent
      @interact-outside.prevent
      @escape-key-down.prevent
      @focus-outside.prevent
    >
      <span
        ref="floatingLabel"
        class="px-2 text-meta font-bold whitespace-nowrap text-ink"
        data-testid="selection-label"
        >{{ label }}</span
      >
      <span class="mx-1 h-[22px] w-px bg-hair" />
      <button
        type="button"
        :class="ACTION"
        @click="emit('act', { kind: 'slur' })"
      >
        <MarkGlyph mark="slur" :scale="34" />
        Slur
        <kbd :class="KBD">S</kbd>
      </button>
      <TileMenu
        v-bind="opener('dynamics')"
        label="Dynamics"
        :sample="dynamic ?? 'mf'"
        :tiles="DYNAMIC_TILES"
        :current="dynamic ? [dynamic] : []"
        :line="`Adds at the start of measure ${first}, under the staff`"
        @choose="emit('act', { kind: 'dynamic', mark: $event })"
      />
      <TileMenu
        v-bind="opener('articulations')"
        label="Articulations"
        sample="accent"
        :tiles="ARTICULATION_TILES"
        :current="articulations"
        @choose="emit('act', { kind: 'articulation', mark: $event })"
      />
      <TileMenu
        v-bind="opener('hairpins')"
        label="Hairpins"
        sample="crescendo"
        :tiles="HAIRPIN_TILES"
        :current="hairpin ? [hairpin] : []"
        @choose="emit('act', { kind: 'hairpin', mark: $event })"
      />
      <template v-if="!compact">
        <span class="mx-1 h-[22px] w-px bg-hair" />
        <button
          type="button"
          :class="ACTION"
          aria-label="Up a step"
          @click="emit('act', { kind: 'transpose', dir: 1 })"
        >
          <Icon name="arrow-up" :size="16" />
          Up
        </button>
        <button
          type="button"
          :class="ACTION"
          aria-label="Down a step"
          @click="emit('act', { kind: 'transpose', dir: -1 })"
        >
          <Icon name="arrow-down" :size="16" />
          Down
        </button>
      </template>
      <span class="mx-1 h-[22px] w-px bg-hair" />
      <button
        type="button"
        :class="ACTION"
        @click="emit('act', { kind: 'copy' })"
      >
        Copy
        <kbd :class="KBD">Ctrl C</kbd>
      </button>
      <SelectionMore
        v-model:open="moreOpen"
        :rows="rows"
        :collision="COLLISION"
        @act="emit('act', $event)"
      >
        <button
          type="button"
          aria-label="More"
          class="grid size-[34px] place-items-center rounded-control text-ink transition-colors duration-150 data-[state=open]:bg-accent-soft pointer-coarse:size-11 pointer-fine:hover:bg-accent-soft"
          data-testid="selection-more"
        >
          <Icon name="ellipsis" :size="18" />
        </button>
      </SelectionMore>
    </PopoverContent>
  </PopoverPortal>

  <div
    v-else
    role="toolbar"
    aria-label="Selection"
    data-selection-bar
    class="z-40 rounded-card border border-hair bg-card px-2 pb-2 text-ink shadow-raised"
    data-testid="selection-bar"
  >
    <div class="flex h-11 items-center justify-between ps-2">
      <span class="text-control font-semibold" data-testid="selection-label">{{
        label
      }}</span>
      <button
        type="button"
        aria-label="Clear the selection"
        class="grid size-11 place-items-center rounded-control text-ink-2 active:bg-accent-soft"
        @click="emit('clear')"
      >
        <Icon name="x" :size="20" />
      </button>
    </div>
    <div class="grid grid-cols-6 gap-0.5">
      <button
        type="button"
        :class="CELL"
        aria-label="Slur"
        @click="emit('act', { kind: 'slur' })"
      >
        <MarkGlyph mark="slur" :scale="34" />
      </button>
      <TileMenu
        v-bind="opener('dynamics')"
        docked
        label="Dynamics"
        :sample="dynamic ?? 'mf'"
        :tiles="DYNAMIC_TILES"
        :current="dynamic ? [dynamic] : []"
        :line="`Adds at the start of measure ${first}, under the staff`"
        @choose="emit('act', { kind: 'dynamic', mark: $event })"
      />
      <TileMenu
        v-bind="opener('articulations')"
        docked
        label="Articulations"
        sample="accent"
        :tiles="ARTICULATION_TILES"
        :current="articulations"
        @choose="emit('act', { kind: 'articulation', mark: $event })"
      />
      <TileMenu
        v-bind="opener('hairpins')"
        docked
        label="Hairpins"
        sample="crescendo"
        :tiles="HAIRPIN_TILES"
        :current="hairpin ? [hairpin] : []"
        @choose="emit('act', { kind: 'hairpin', mark: $event })"
      />
      <button
        type="button"
        :class="CELL"
        @click="emit('act', { kind: 'copy' })"
      >
        Copy
      </button>
      <button
        v-if="onPhone"
        type="button"
        aria-label="More"
        :class="CELL"
        data-testid="selection-more"
        @click="moreOpen = true"
      >
        <Icon name="ellipsis" :size="20" />
      </button>
      <SelectionMore
        v-else
        v-model:open="moreOpen"
        :rows="rows"
        side="top"
        :collision="16"
        @act="emit('act', $event)"
      >
        <button
          type="button"
          aria-label="More"
          :class="[CELL, 'data-[state=open]:bg-accent-soft']"
          data-testid="selection-more"
        >
          <Icon name="ellipsis" :size="20" />
        </button>
      </SelectionMore>
    </div>
    <BottomSheet
      v-if="onPhone"
      v-model:open="moreOpen"
      :title="label"
      title-class="mb-1 text-title font-bold"
    >
      <ul aria-label="More for the selection">
        <template v-for="(row, i) in rows" :key="i">
          <li
            v-if="row === 'divider'"
            role="separator"
            class="my-1 h-px bg-hair"
          />
          <li v-else>
            <button
              type="button"
              :disabled="row.disabled"
              :class="[
                'flex h-11 w-full items-center rounded-control px-1 text-start text-body font-medium disabled:opacity-40',
                row.warn ? 'text-warn' : 'text-ink',
              ]"
              @click="run(row.action)"
            >
              {{ row.label }}
            </button>
          </li>
        </template>
      </ul>
    </BottomSheet>
  </div>
</template>
