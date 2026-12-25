<script setup lang="ts">
// The game timer, the only timer pattern in drills: a 32px countdown ring whose
// indigo arc drains clockwise from 12 o'clock, the seconds left in the centre.
// Once answered it freezes: hair-strong arc, secondary-ink number.
import { computed } from 'vue'

const props = defineProps<{
  secondsLeft: number
  total: number
  frozen?: boolean
}>()

const left = computed(() =>
  Math.max(0, Math.min(props.total, props.secondsLeft)),
)
const remaining = computed(() =>
  props.total > 0 ? (left.value / props.total) * 100 : 0,
)
</script>

<template>
  <span
    role="timer"
    :aria-label="`${Math.ceil(left)} seconds left`"
    class="relative inline-grid size-8 shrink-0 place-items-center"
  >
    <svg
      width="32"
      height="32"
      class="absolute inset-0 -rotate-90"
      aria-hidden="true"
    >
      <circle
        cx="16"
        cy="16"
        r="14.5"
        fill="none"
        stroke-width="3"
        class="stroke-track"
      />
      <circle
        v-if="remaining > 0"
        cx="16"
        cy="16"
        r="14.5"
        fill="none"
        stroke-width="3"
        pathLength="100"
        :stroke-dasharray="`${remaining} 100`"
        :stroke-dashoffset="remaining - 100"
        :class="frozen ? 'stroke-hair-strong' : 'stroke-accent'"
      />
    </svg>
    <span
      aria-hidden="true"
      :class="[
        'text-label leading-none font-semibold tabular-nums',
        frozen ? 'text-ink-2' : 'text-ink',
      ]"
      >{{ Math.ceil(left) }}</span
    >
  </span>
</template>
