<script setup lang="ts">
// Find a symbol (DESIGN.md, Score editor › Find a symbol): the input bar's
// find box (Ctrl K). Typing takes it the accent border and opens a 396px
// list under it, ending under the bar's trailing buttons: a line saying
// where the symbol goes, then 48px rows with the sample on a 36px tile, the
// name with the typed letters in 700, its kind and its key; the last line
// says where the chosen one lives in Palettes. The first result is chosen
// and previewed on the score; ↑ ↓ choose, Enter adds, Esc closes. A symbol
// that needs words (a lyric, a chord name) starts the query for them
// instead of adding. On portrait tablet the box fills its row (`fill`). On
// phone (`top`) it is a 44px search icon that opens find from the top, over
// the top bar: the field with Cancel, then the results as 52px rows.
import { computed, nextTick, ref, useId, useTemplateRef, watch } from 'vue'
import { PopoverAnchor, PopoverContent, PopoverPortal, PopoverRoot } from 'reka-ui'
import { findSymbols, type ScoreSymbol } from '@piano-staff/core/score-edit'
import { Icon } from '@/shared/ui/icon'
import FindResults from './FindResults.vue'

const props = defineProps<{
  /** where a symbol goes: "Adds to measures 5–6", "Adds at the caret" */
  where: string
  /** narrower, beside the To check button: 196px, "Add a symbol…" */
  narrow?: boolean
  /** filling the row: portrait tablet */
  fill?: boolean
  /** a search icon opening find from the top: phone */
  top?: boolean
}>()
const emit = defineEmits<{
  /** the chosen symbol, to preview; undefined when none */
  preview: [symbol: ScoreSymbol | undefined]
  add: [symbol: ScoreSymbol]
  /** the list opened or closed */
  open: [open: boolean]
}>()

const query = ref('')
const focused = ref(false)
const chosen = ref(0)
const input = useTemplateRef('input')
const listId = useId()

const results = computed(() => findSymbols(query.value))
/** phone: find is open at the top */
const searching = ref(false)
const open = computed(
  () => (focused.value || searching.value) && query.value.trim() !== '',
)
const current = computed(() => (open.value ? results.value[chosen.value] : undefined))
watch(results, () => (chosen.value = 0))
watch(
  () => open.value || searching.value,
  (o) => emit('open', o),
)
watch(
  () => current.value?.symbol,
  (s) => emit('preview', s?.apply ? s : undefined),
)

/** Where the chosen symbol lives in Palettes: "Also in Palettes ›
 * Dynamics and Lines". */
const lives = computed(() => {
  const sections = current.value?.symbol.sections ?? []
  if (!sections.length) return undefined
  const list =
    sections.length === 1
      ? sections[0]
      : `${sections.slice(0, -1).join(', ')} and ${sections.at(-1)}`
  return `Also in Palettes › ${list}`
})

function close() {
  query.value = ''
  searching.value = false
  input.value?.blur()
}
async function focus() {
  if (props.top) searching.value = true
  await nextTick()
  input.value?.focus()
}
function add(symbol: ScoreSymbol) {
  if (symbol.typed) {
    query.value = symbol.typed
    void focus()
    return
  }
  emit('add', symbol)
  close()
}
function onKey(e: KeyboardEvent) {
  const count = results.value.length
  if (e.key === 'Escape') {
    e.preventDefault()
    e.stopPropagation()
    return close()
  }
  if (!count) return
  if (e.key === 'ArrowDown' || e.key === 'ArrowUp') {
    e.preventDefault()
    chosen.value = (chosen.value + (e.key === 'ArrowDown' ? 1 : count - 1)) % count
  } else if (e.key === 'Enter' && current.value) {
    e.preventDefault()
    add(current.value.symbol)
  }
}

defineExpose({
  focus,
  /** starts the query with words to finish ("Lyric ") */
  start(text: string) {
    query.value = text
    void focus()
  },
})
</script>

<template>
  <!-- phone: the search icon, and find from the top while it is open -->
  <div v-if="top" class="flex shrink-0 items-center">
    <button
      type="button"
      aria-label="Add a symbol, key, time…"
      :aria-expanded="searching"
      class="grid size-11 place-items-center rounded-control text-ink outline-none focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-accent"
      data-testid="find-button"
      @click="focus"
    >
      <Icon name="search" :size="20" />
    </button>
    <slot />
    <Teleport to="body">
      <div v-if="searching" class="fixed inset-0 z-50" data-testid="find-top">
        <div class="absolute inset-0 bg-scrim" aria-hidden="true" @click="close" />
        <div
          class="absolute inset-x-0 top-0 flex max-h-full flex-col rounded-b-card border-b border-hair bg-card px-3 pt-3 pb-2 text-ink shadow-raised animate-pop-in"
        >
          <div
            class="flex h-11 shrink-0 items-center gap-2 rounded-control border border-accent bg-card ps-3 pe-1 outline-[0.5px] outline-accent"
          >
            <Icon name="search" :size="18" class="shrink-0 text-ink-2" />
            <input
              ref="input"
              v-model="query"
              type="text"
              role="combobox"
              aria-label="Add a symbol, key, time…"
              aria-autocomplete="list"
              :aria-expanded="open"
              :aria-controls="listId"
              :aria-activedescendant="current ? `${listId}-${chosen}` : undefined"
              placeholder="Add a symbol, key, time…"
              enterkeyhint="done"
              class="h-full min-w-0 flex-1 bg-transparent text-[16px] font-medium text-ink outline-none placeholder:font-normal placeholder:text-ink-2"
              data-testid="find-symbol"
              @focus="focused = true"
              @blur="focused = false"
              @keydown="onKey"
            />
            <button
              type="button"
              class="h-11 shrink-0 rounded-control px-2.5 text-control font-semibold text-accent"
              @click="close"
            >
              Cancel
            </button>
          </div>
          <div v-if="open" class="-mx-1 mt-2 min-h-0 overflow-y-auto" @pointerdown.prevent>
            <FindResults
              v-model:chosen="chosen"
              :where="where"
              :query="query"
              :results="results"
              :list-id="listId"
              :lives="lives"
              tall
              @add="add"
            />
          </div>
        </div>
      </div>
    </Teleport>
  </div>

  <PopoverRoot v-else :open="open">
    <PopoverAnchor as-child>
      <div :class="['flex items-center gap-1.5', fill ? 'min-w-0 flex-1' : 'shrink-0']">
        <div
          :class="[
            'flex h-9 items-center gap-2 rounded-control border bg-card px-2.5 transition-[border-color] duration-150 pointer-coarse:h-11',
            fill ? 'min-w-0 flex-1' : narrow ? 'w-[196px]' : 'w-[252px]',
            focused
              ? 'border-accent outline-[0.5px] outline-accent'
              : 'border-hair-strong',
          ]"
        >
          <Icon name="search" :size="16" class="shrink-0 text-ink-2" />
          <input
            ref="input"
            v-model="query"
            type="text"
            role="combobox"
            aria-label="Add a symbol, key, time…"
            aria-autocomplete="list"
            :aria-expanded="open"
            :aria-controls="listId"
            :aria-activedescendant="current ? `${listId}-${chosen}` : undefined"
            :placeholder="narrow && !fill ? 'Add a symbol…' : 'Add a symbol, key, time…'"
            class="h-full min-w-0 flex-1 bg-transparent text-control font-medium text-ink outline-none placeholder:font-normal placeholder:text-ink-2"
            data-testid="find-symbol"
            @focus="focused = true"
            @blur="focused = false"
            @keydown="onKey"
          />
          <kbd
            class="inline-flex h-5 shrink-0 items-center rounded-xs border border-hair-strong bg-thumb px-[5px] font-sans text-tab font-semibold text-ink-2 pointer-coarse:hidden"
            >Ctrl K</kbd
          >
        </div>
        <slot />
      </div>
    </PopoverAnchor>
    <PopoverPortal>
      <PopoverContent
        side="bottom"
        align="end"
        :side-offset="12"
        :collision-padding="16"
        class="z-50 w-[min(396px,calc(100vw-16px))] rounded-card border border-hair bg-card p-1.5 text-ink shadow-raised outline-none data-[state=open]:animate-pop-in"
        @open-auto-focus.prevent
        @close-auto-focus.prevent
        @pointerdown.prevent
      >
        <FindResults
          v-model:chosen="chosen"
          :where="where"
          :query="query"
          :results="results"
          :list-id="listId"
          :lives="lives"
          @add="add"
        />
      </PopoverContent>
    </PopoverPortal>
  </PopoverRoot>
</template>
