<script setup lang="ts">
// The mark bar (DESIGN.md, Score editor › Marks; Penpot `Desktop / Editor ·
// select mode · mark selected`): a 44px card floating 74px above the staff
// of the selected mark, as the selection bar does. It names the mark
// ("Crescendo", "mf · dynamic"), then its family's tile menu showing the
// current symbol (dynamics, hairpins, articulations: mf → f is one pick),
// Flip (X) and Delete (Del).
//
// It is the content of the PopoverRoot the page puts round the music, so it
// floats over the mark's anchor and follows it as the music scrolls. It
// never takes the keyboard's focus on its own.
import { computed, ref } from 'vue'
import { PopoverContent, PopoverPortal } from 'reka-ui'
import {
  ARTICULATIONS,
  DYNAMICS,
  HAIRPINS,
  type MarkFamily,
} from '@piano-staff/core/score-edit'
import TileMenu from './TileMenu.vue'

const props = defineProps<{
  /** "Crescendo", "mf · dynamic" */
  name: string
  family: MarkFamily
  symbol: string
}>()
const emit = defineEmits<{ swap: [symbol: string]; flip: []; delete: [] }>()

const menu = ref(false)
const FAMILIES: Partial<Record<MarkFamily, { label: string; tiles: { mark: string; label: string }[] }>> = {
  dynamic: { label: 'Dynamics', tiles: DYNAMICS.map((mark) => ({ mark, label: mark })) },
  hairpin: {
    label: 'Hairpins',
    tiles: HAIRPINS.map((mark) => ({
      mark,
      label: mark === 'crescendo' ? 'Crescendo' : 'Diminuendo',
    })),
  },
  articulation: {
    label: 'Articulations',
    tiles: ARTICULATIONS.map((mark) => ({
      mark,
      label: { staccato: 'Staccato', tenuto: 'Tenuto', accent: 'Accent', 'strong-accent': 'Marcato', staccatissimo: 'Staccatissimo' }[mark],
    })),
  },
}
const family = computed(() => FAMILIES[props.family])
// a symbol the tiles don't draw (sfz, a trill) shows the family's first
const sample = computed(() =>
  family.value?.tiles.some((t) => t.mark === props.symbol)
    ? props.symbol
    : family.value?.tiles[0]?.mark,
)

// the top and input bars, and the input panel, which the bar never covers
const COLLISION = { top: 140, bottom: 168, left: 16, right: 16 }
const KBD =
  'inline-flex h-5 items-center rounded-xs border border-hair-strong bg-thumb px-[5px] font-sans text-tab font-semibold whitespace-nowrap text-ink-2'
const ACTION =
  'flex h-[34px] items-center gap-1.5 rounded-sm px-2.5 text-meta font-semibold whitespace-nowrap text-ink transition-colors duration-150 pointer-coarse:h-11 pointer-fine:hover:bg-accent-soft'
</script>

<template>
  <PopoverPortal>
    <PopoverContent
      side="top"
      align="start"
      :side-offset="30"
      :align-offset="-2"
      :collision-padding="COLLISION"
      :trap-focus="false"
      role="toolbar"
      aria-label="Mark"
      data-selection-bar
      data-stays
      class="z-40 flex h-11 max-w-[calc(100vw-32px)] items-center gap-0.5 overflow-x-auto rounded-control border border-hair bg-card px-1.5 text-ink shadow-raised outline-none [scrollbar-width:none] *:shrink-0 pointer-coarse:h-[54px]"
      data-testid="mark-bar"
      @open-auto-focus.prevent
      @close-auto-focus.prevent
      @interact-outside.prevent
      @escape-key-down.prevent
      @focus-outside.prevent
    >
      <span
        class="px-2 text-meta font-bold whitespace-nowrap text-ink"
        data-testid="mark-name"
        >{{ name }}</span
      >
      <span class="mx-1 h-[22px] w-px bg-hair" />
      <TileMenu
        v-if="family && sample"
        v-model:open="menu"
        :label="family.label"
        :sample="sample"
        :tiles="family.tiles"
        :current="[symbol]"
        @choose="emit('swap', $event)"
      />
      <button type="button" :class="ACTION" @click="emit('flip')">
        Flip
        <kbd :class="KBD">X</kbd>
      </button>
      <span class="mx-1 h-[22px] w-px bg-hair" />
      <button type="button" :class="ACTION" @click="emit('delete')">
        Delete
        <kbd :class="KBD">Del</kbd>
      </button>
    </PopoverContent>
  </PopoverPortal>
</template>
