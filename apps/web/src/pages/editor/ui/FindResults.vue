<script setup lang="ts">
// Find a symbol's results (DESIGN.md, Score editor › Find a symbol): a line
// saying where the symbol goes, then rows with the sample on a 36px tile,
// the name with the typed letters in 700, its kind and its key (48px rows;
// 52px on phone); the last line says where the chosen one lives in
// Palettes, or, with nothing found, what to try.
import type { FoundSymbol, ScoreSymbol } from '@piano-staff/core/score-edit'
import SymbolSample from './SymbolSample.vue'

defineProps<{
  where: string
  query: string
  results: FoundSymbol[]
  listId: string
  /** "Also in Palettes › Dynamics" */
  lives?: string
  /** phone: 52px rows */
  tall?: boolean
}>()
const chosen = defineModel<number>('chosen', { required: true })
const emit = defineEmits<{ add: [symbol: ScoreSymbol] }>()

// the name cut into runs, the typed letters marked
function runs(name: string, marks: [number, number][]) {
  const out: { text: string; typed: boolean }[] = []
  let at = 0
  for (const [from, to] of marks) {
    if (from < at) continue
    if (from > at) out.push({ text: name.slice(at, from), typed: false })
    out.push({ text: name.slice(from, to), typed: true })
    at = to
  }
  if (at < name.length) out.push({ text: name.slice(at), typed: false })
  return out
}
</script>

<template>
  <p class="flex h-7 items-center px-2.5 text-label font-semibold text-ink-2">
    {{ where }}
  </p>
  <ul :id="listId" role="listbox" aria-label="Symbols" class="flex flex-col gap-0.5">
    <li
      v-for="(found, i) in results"
      :id="`${listId}-${i}`"
      :key="found.symbol.id"
      role="option"
      :aria-selected="i === chosen"
      :class="[
        'flex cursor-default items-center gap-2.5 rounded-control px-2',
        tall ? 'h-[52px]' : 'h-12',
        i === chosen && 'bg-accent-soft',
      ]"
      data-testid="find-result"
      @pointermove="chosen = i"
      @click="emit('add', found.symbol)"
    >
      <span
        class="grid size-9 shrink-0 place-items-center overflow-hidden rounded-sm border border-hair bg-thumb"
      >
        <SymbolSample :sample="found.symbol.sample" :width="28" :height="26" />
      </span>
      <span class="flex min-w-0 flex-1 flex-col">
        <span :class="['truncate text-control', i === chosen ? 'text-accent' : 'text-ink']"
          ><span
            v-for="(run, k) in runs(found.symbol.name, found.marks)"
            :key="k"
            :class="run.typed ? 'font-bold' : 'font-normal'"
            >{{ run.text }}</span
          ></span
        >
        <span class="truncate text-label text-ink-2">{{ found.symbol.kind }}</span>
      </span>
      <kbd
        v-if="found.symbol.key"
        class="inline-flex h-5 shrink-0 items-center rounded-xs border border-hair-strong bg-thumb px-[5px] font-sans text-tab font-semibold text-ink-2 pointer-coarse:hidden"
        >{{ found.symbol.key }}</kbd
      >
    </li>
  </ul>
  <p v-if="!results.length" class="px-2.5 py-3 text-meta text-ink-2">
    Nothing called “{{ query.trim() }}”. Try a mark, a key (“D major”), a time
    (“6/8”) or a tempo (“♩ = 90”).
  </p>
  <p v-else-if="lives" class="flex h-[30px] items-center px-2.5 text-label text-ink-2">
    {{ lives }}
  </p>
</template>
