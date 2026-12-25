<script setup lang="ts">
// The Waiting track (DESIGN.md, Screen-state patterns › Waiting). With a
// `value` (the job's real share, 0–1) it fills to it, easing over 300ms and
// never moving back, with a sheen sweeping the fill until it is full (then
// it stands still, one colour); without one, nothing
// is measured and a 30% segment slides across and back. A
// polite live region says the share at every 25%. 6px, or 4px when `thin`.
import { computed, ref, watch } from 'vue'

const props = defineProps<{ value?: number; label: string; thin?: boolean }>()

const shown = ref(0)
watch(
  () => props.value,
  (v) => {
    // 0 or no share starts again: a new job, not a step back
    shown.value = v ? Math.max(shown.value, Math.min(1, v)) : 0
  },
  { immediate: true },
)
const quarter = computed(() => Math.floor(shown.value * 4) * 25)
</script>

<template>
  <div>
    <div
      role="progressbar"
      :aria-label="label"
      aria-valuemin="0"
      aria-valuemax="100"
      :aria-valuenow="value === undefined ? undefined : Math.round(shown * 100)"
      :class="[
        'relative overflow-hidden rounded-full bg-track',
        thin ? 'h-1' : 'h-1.5',
      ]"
    >
      <div
        v-if="value !== undefined"
        class="relative h-full overflow-hidden rounded-full bg-accent transition-[width] duration-300 ease-[cubic-bezier(.2,.8,.2,1)]"
        :style="{ width: `${shown * 100}%` }"
      >
        <span
          v-if="shown < 1"
          class="absolute inset-y-0 w-10 bg-card/35 animate-wait-sheen"
        />
      </div>
      <div
        v-else
        class="absolute inset-y-0 left-0 w-[30%] rounded-full bg-accent animate-wait-slide"
      />
    </div>
    <p v-if="value !== undefined" class="sr-only" aria-live="polite">
      {{ quarter ? `${label} ${quarter}%` : '' }}
    </p>
  </div>
</template>
