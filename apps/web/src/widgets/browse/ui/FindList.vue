<script setup lang="ts">
// A menu's list with a search at its top: typing narrows it, Enter takes the
// first match, the arrows move through it. Choices marked `deep` show only
// while searching. On a touch screen the keyboard waits for a tap.
import { computed, nextTick, onMounted, ref, useTemplateRef } from 'vue'
import { fold, searchWords } from '@piano-staff/core'
import { Icon } from '@/shared/ui/icon'
import { SearchField } from '@/shared/ui/search-field'

export interface FindChoice {
  value: string
  label: string
  /** at the end of the row */
  detail?: string
  /** a second line */
  line?: string
  chosen?: boolean
  /** one of several that can be on: a tick shows it */
  ticks?: boolean
  /** leads to a list of its own */
  leads?: boolean
  deep?: boolean
}
const props = defineProps<{ placeholder: string; label: string; choices: FindChoice[] }>()
const emit = defineEmits<{ pick: [value: string] }>()

const search = ref('')
const shown = computed(() => {
  const words = searchWords(search.value)
  if (!words.length) return props.choices.filter((c) => !c.deep)
  return props.choices.filter((c) => {
    const text = ` ${fold(`${c.label} ${c.line ?? ''}`).replace(/[^a-z0-9]+/g, ' ')}`
    return words.every((w) => text.includes(` ${w}`))
  })
})
const root = useTemplateRef('root')
const field = useTemplateRef('field')
/** a sheet gives focus to its first field, which would bring the keyboard up */
const touch = !matchMedia('(pointer: fine)').matches
const settled = ref(!touch)
onMounted(async () => {
  setTimeout(() => (settled.value = true), 400)
  await nextTick()
  root.value?.querySelector('[aria-selected=true]')?.scrollIntoView({ block: 'nearest' })
  if (!touch) field.value?.focus()
})
function move(e: KeyboardEvent, by: number) {
  const rows = [...root.value!.querySelectorAll<HTMLElement>('[role=option]')]
  const to = rows.indexOf(e.target as HTMLElement) + by
  if (to < 0) field.value?.focus()
  else rows[to]?.focus()
}
function first() {
  if (search.value.trim() && shown.value[0]) emit('pick', shown.value[0].value)
}
</script>

<template>
  <div
    ref="root"
    class="-m-0.5 p-0.5 [--find-row:37px] pointer-coarse:[--find-row:44px]"
    @keydown.down.prevent="move($event, 1)"
    @keydown.up.prevent="move($event, -1)"
  >
    <SearchField ref="field" v-model="search" :placeholder="placeholder" :waits="!settled" @keydown.enter="first" />
    <div
      role="listbox"
      :aria-multiselectable="choices.some((c) => c.ticks) || undefined"
      :aria-label="label"
      class="mt-2 h-[min(calc(var(--find-rows)*var(--find-row)),330px,50dvh)] overflow-y-auto [scrollbar-width:thin]"
    >
      <button
        v-for="c in shown"
        :key="c.value"
        type="button"
        role="option"
        :aria-selected="!!c.chosen"
        :class="[
          'flex w-full items-center justify-between gap-4 rounded-control px-2.5 py-2 text-left text-control font-medium text-ink pointer-coarse:min-h-11 focus-visible:-outline-offset-2',
          c.chosen ? 'bg-accent-soft' : 'pointer-fine:hover:bg-card-hover',
        ]"
        @click="emit('pick', c.value)"
      >
        <span class="min-w-0">
          <span class="block truncate" :class="c.line && 'font-semibold'">{{ c.label }}</span>
          <span v-if="c.line" class="block truncate text-meta text-ink-2">{{ c.line }}</span>
        </span>
        <span
          class="flex shrink-0 items-center gap-1 text-meta"
          :class="c.leads && c.chosen ? 'font-semibold text-accent' : 'text-ink-2'"
          >{{ c.detail }}<Icon
            v-if="c.ticks"
            name="check"
            :size="15"
            :class="c.chosen ? 'text-accent' : 'invisible'"
          /><Icon v-if="c.leads" name="chevron-right" :size="15"
        /></span>
      </button>
      <p v-if="shown.length === 0" role="status" class="px-2.5 py-3 text-meta text-ink-2">
        No matches
      </p>
    </div>
  </div>
</template>
