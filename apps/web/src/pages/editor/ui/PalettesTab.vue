<script setup lang="ts">
// The Palettes tab (DESIGN.md, Score editor › Palettes): a search field,
// then the sections, each opening and closing, with 52×44 tiles on `thumb`
// five to a row (52×48, six to a row, on phone). A click adds the tile's symbol to the selection or the
// caret; a drag drops it onto a note. A search shows every section with a
// match, open.
import { computed, ref } from 'vue'
import {
  SECTIONS,
  findSymbols,
  inSection,
  type ScoreSymbol,
  type Section,
} from '@piano-staff/core/score-edit'
import { Icon } from '@/shared/ui/icon'
import { SYMBOL_DRAG } from '../model/symbol-drop'
import SymbolSample from './SymbolSample.vue'

defineProps<{ phone?: boolean }>()
const emit = defineEmits<{ add: [symbol: ScoreSymbol] }>()

const query = ref('')
const opened = ref(new Set<Section>(['Dynamics', 'Articulations']))
const sections = computed(() => {
  const q = query.value.trim()
  const matching = q
    ? new Set(findSymbols(q, Infinity).map((f) => f.symbol.id))
    : undefined
  return SECTIONS.flatMap((section) => {
    const symbols = inSection(section).filter((s) => !matching || matching.has(s.id))
    return symbols.length
      ? [{ section, symbols, open: !!matching || opened.value.has(section) }]
      : []
  })
})
function toggle(section: Section) {
  const next = new Set(opened.value)
  if (!next.delete(section)) next.add(section)
  opened.value = next
}
function drag(e: DragEvent, symbol: ScoreSymbol) {
  e.dataTransfer?.setData(SYMBOL_DRAG, symbol.id)
  if (e.dataTransfer) e.dataTransfer.effectAllowed = 'copy'
}
</script>

<template>
  <div class="flex min-h-0 flex-1 flex-col" data-testid="palettes">
    <div
      class="mt-2 flex h-9 shrink-0 items-center gap-2 rounded-control border border-hair-strong bg-card px-2.5 text-ink-2 has-focus-visible:outline-2 has-focus-visible:outline-offset-2 has-focus-visible:outline-accent"
    >
      <Icon name="search" :size="16" class="shrink-0" />
      <input
        v-model="query"
        type="search"
        placeholder="Search palettes"
        aria-label="Search palettes"
        class="h-full min-w-0 flex-1 bg-transparent text-control font-medium text-ink outline-none placeholder:font-normal placeholder:text-ink-2 [&::-webkit-search-cancel-button]:hidden"
      />
    </div>
    <div class="-mx-2 mt-0.5 min-h-0 flex-1 overflow-y-auto px-2 pb-1">
      <section v-for="s in sections" :key="s.section" :aria-label="s.section">
        <button
          type="button"
          :aria-expanded="s.open"
          class="flex h-[34px] w-full items-center gap-1.5 rounded-sm px-1 text-start text-control font-semibold text-ink pointer-fine:hover:bg-card-hover"
          @click="toggle(s.section)"
        >
          <Icon
            :name="s.open ? 'chevron-down' : 'chevron-right'"
            :size="14"
            class="shrink-0 text-ink-2"
          />
          {{ s.section }}
        </button>
        <div
          v-if="s.open"
          :class="[
            'mt-0.5 mb-1 grid gap-1.5',
            phone ? 'grid-cols-[repeat(6,52px)]' : 'grid-cols-[repeat(5,52px)]',
          ]"
        >
          <button
            v-for="symbol in s.symbols"
            :key="symbol.id"
            type="button"
            draggable="true"
            :aria-label="symbol.name"
            :title="`${symbol.name} · ${symbol.kind}`"
            :class="phone ? 'h-12' : 'h-11'"
            class="grid w-[52px] place-items-center overflow-hidden rounded-sm border border-hair bg-thumb text-ink transition-colors duration-150 pointer-fine:hover:border-hair-strong pointer-fine:hover:bg-card-hover"
            :data-testid="`tile-${symbol.id}`"
            @click="emit('add', symbol)"
            @dragstart="drag($event, symbol)"
          >
            <SymbolSample :sample="symbol.sample" :width="42" :height="32" />
          </button>
        </div>
      </section>
      <p v-if="!sections.length" class="px-1 py-3 text-meta text-ink-2">
        No symbols match “{{ query.trim() }}”.
      </p>
    </div>
  </div>
</template>
