<script setup lang="ts">
// The search field: 40px (44px on touch input), leading search icon, and a
// round clear button once there is text (its touch target 44px), and "No matches" before it when
// nothing matches. The focus ring goes round the field. Disabled, it is
// the default look at 40%.
import { useTemplateRef } from 'vue'
import { Icon } from '@/shared/ui/icon'

defineProps<{
  placeholder: string
  noMatches?: boolean
  disabled?: boolean
  /** the page's main search: 48px tall, showing the key that focuses it */
  large?: boolean
  /** passed over when focus is given out; a press still focuses it */
  waits?: boolean
}>()
const model = defineModel<string>({ required: true })
const input = useTemplateRef('input')

defineExpose({ focus: () => (input.value?.focus(), input.value?.select()) })

function clear() {
  model.value = ''
  input.value?.focus()
}
</script>

<template>
  <div
    :class="large ? 'h-12' : 'h-10 pointer-coarse:h-11'"
    class="flex min-w-0 items-center gap-2.5 rounded-control border border-hair bg-card px-3 text-ink-2 transition-[border-color] duration-150 has-focus-visible:outline-2 has-focus-visible:outline-offset-2 has-focus-visible:outline-accent pointer-fine:hover:border-hair-strong has-disabled:pointer-events-none has-disabled:opacity-40"
  >
    <Icon name="search" :size="16" />
    <input
      ref="input"
      v-model="model"
      type="search"
      :disabled="disabled"
      :tabindex="waits ? -1 : undefined"
      :placeholder="placeholder"
      :aria-label="placeholder"
      class="h-full min-w-0 flex-1 bg-transparent text-control font-medium text-ink outline-none placeholder:font-normal placeholder:text-ink-2 [&::-webkit-search-cancel-button]:hidden"
    />
    <span
      v-if="model && noMatches"
      class="shrink-0 text-meta text-ink-2"
      >No matches</span
    >
    <button
      v-if="model"
      type="button"
      aria-label="Clear search"
      class="relative -mr-1 grid size-6 shrink-0 place-items-center rounded-full bg-track text-ink-2 pointer-fine:hover:text-ink pointer-coarse:after:absolute pointer-coarse:after:-inset-2.5"
      @click="clear"
    >
      <Icon name="x" :size="14" />
    </button>
    <kbd
      v-else-if="large"
      aria-hidden="true"
      class="inline-flex h-5 shrink-0 items-center rounded-xs border border-hair-strong bg-thumb px-[7px] font-sans text-label font-semibold text-ink-2 pointer-coarse:hidden"
      >/</kbd
    >
  </div>
</template>
