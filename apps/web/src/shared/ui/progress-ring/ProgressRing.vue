<script setup lang="ts">
// A progress ring: a track circle filled clockwise in indigo from 12 o'clock.
// Sizes: card 34px, row 20px, result 76px (with the percentage inside).
// A piece in Done shows the full ring with a check. On the accent wash (a
// chosen piece) the track is hair-strong, as `track` would vanish into it.
import { computed } from 'vue'
import { Icon } from '@/shared/ui/icon'

const props = defineProps<{
  /** 0–1 */
  value: number
  size: 'card' | 'row' | 'result'
  done?: boolean
  onWash?: boolean
}>()

const SIZES = {
  card: { px: 34, stroke: 3, check: 18 },
  row: { px: 20, stroke: 2.5, check: 11 },
  result: { px: 76, stroke: 6, check: 36 },
}
const dims = computed(() => SIZES[props.size])
const radius = computed(() => (dims.value.px - dims.value.stroke) / 2)
const fraction = computed(() =>
  props.done ? 1 : Math.min(1, Math.max(0, props.value)),
)
const percent = computed(() => Math.round(fraction.value * 100))
</script>

<template>
  <span
    role="img"
    :aria-label="done ? 'Done' : `${percent}%`"
    class="relative inline-grid shrink-0 place-items-center"
    :style="{ width: `${dims.px}px`, height: `${dims.px}px` }"
  >
    <svg
      :width="dims.px"
      :height="dims.px"
      class="absolute inset-0 -rotate-90"
      aria-hidden="true"
    >
      <circle
        :cx="dims.px / 2"
        :cy="dims.px / 2"
        :r="radius"
        fill="none"
        :class="onWash ? 'stroke-hair-strong' : 'stroke-track'"
        :stroke-width="dims.stroke"
      />
      <circle
        v-if="fraction > 0"
        :cx="dims.px / 2"
        :cy="dims.px / 2"
        :r="radius"
        fill="none"
        class="stroke-accent"
        :stroke-width="dims.stroke"
        pathLength="100"
        :stroke-dasharray="`${percent} 100`"
      />
    </svg>
    <Icon
      v-if="done"
      name="check"
      :size="dims.check"
      :stroke-width="size === 'row' ? 3 : 2.5"
      class="text-accent"
    />
    <span
      v-else-if="size === 'result'"
      class="text-[18px] leading-none font-bold text-ink tabular-nums"
      aria-hidden="true"
      >{{ percent }}%</span
    >
  </span>
</template>
