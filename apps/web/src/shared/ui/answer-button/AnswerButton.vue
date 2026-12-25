<script setup lang="ts">
// A drill answer: 56px tall by default (screens size it up to 76px), card
// with hairline and Rest shadow. Correct is indigo with a check, wrong the
// ember wash with a cross, revealed (the right answer after a miss) the wash
// with an indigo border and check; dim is the others after answering.
import { computed } from 'vue'
import { Icon } from '@/shared/ui/icon'

const props = defineProps<{
  label: string
  state: 'default' | 'correct' | 'wrong' | 'revealed' | 'dim' | 'disabled'
}>()

const STATE = {
  default:
    'border-hair bg-card text-ink shadow-rest pointer-fine:hover:border-hair-strong pointer-fine:hover:shadow-raised active:border-hair-strong active:bg-thumb active:shadow-none pointer-fine:active:border-hair-strong pointer-fine:active:shadow-none',
  correct: 'border-accent bg-accent text-on-accent',
  wrong: 'border-warn-outline bg-warn-soft text-warn',
  revealed: 'border-[1.5px] border-accent bg-accent-soft text-accent',
  dim: 'border-hair bg-card-60 text-ink-2',
  disabled: 'border-hair bg-card text-ink shadow-rest opacity-40',
}
const mark = computed(() =>
  props.state === 'correct' || props.state === 'revealed'
    ? 'check'
    : props.state === 'wrong'
      ? 'x'
      : undefined,
)
</script>

<template>
  <button
    type="button"
    :disabled="state === 'disabled'"
    :class="[
      'inline-flex h-14 min-w-14 items-center justify-center gap-1.5 rounded-control border px-3 text-[21px] leading-none font-semibold transition-[background-color,border-color,box-shadow,color] duration-150',
      STATE[state],
    ]"
  >
    <Icon v-if="mark" :name="mark" :size="16" :stroke-width="3" />
    {{ label }}
    <span v-if="state === 'correct' || state === 'revealed'" class="sr-only"
      >, correct</span
    >
    <span v-else-if="state === 'wrong'" class="sr-only">, wrong</span>
  </button>
</template>
