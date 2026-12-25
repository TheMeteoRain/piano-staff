<script setup lang="ts">
// The paper frame for a notation thumbnail: paper fill, hairline, 8px corners,
// the notation in the default slot. Notation cropped to its staves
// (engine's staffWindow) draws at one scale, a 6px staff space (a large
// frame may set --staff-space), smaller only when the frame is too short
// for its staves. With `bars` it carries the needs-work tag
// in the bottom-right corner. Add the `paper` class for White Paper in dark
// mode (DESIGN.md, The White Paper Rule).
import { NeedsWorkTag } from '@/shared/ui/needs-work-tag'

defineProps<{
  bars?: string
  /** 0–1, only for marks that come from MIDI playing data */
  accuracy?: number
}>()
</script>

<template>
  <div
    class="staff-thumbnail relative overflow-hidden rounded-control border border-hair bg-thumb"
  >
    <slot />
    <NeedsWorkTag
      v-if="bars"
      :bars="bars"
      :accuracy="accuracy"
      class="absolute right-1.5 bottom-1.5"
    />
  </div>
</template>

<style scoped>
.staff-thumbnail :deep(svg[style*='--spaces']) {
  display: block;
  flex-shrink: 0;
  width: auto;
  max-width: none;
  height: min(calc(var(--spaces) * var(--staff-space, 6px)), 100%);
}
/* what the stylesheet in Verovio's SVGs says of a staff */
.staff-thumbnail :deep(:is(ellipse, path, polygon, polyline, rect)) {
  stroke: currentColor;
}
.staff-thumbnail :deep(:is(g.ending, g.fing, g.reh, g.tempo)) {
  font-weight: bold;
}
.staff-thumbnail :deep(:is(g.dir, g.dynam, g.mNum)) {
  font-style: italic;
}
.staff-thumbnail :deep(g.label) {
  font-weight: normal;
}
</style>
