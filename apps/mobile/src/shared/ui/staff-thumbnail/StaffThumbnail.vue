<script setup lang="ts">
// The paper frame of a staff thumbnail (DESIGN.md, Staff Thumbnail): thumb
// fill, 8pt corners (in dark the paper edge is its shadow, not a border).
// Add the `paper` class for White Paper. The notation goes in the slot;
// with `bars` the needs-work tag sits in the bottom-right corner.
import { NeedsWorkTag } from '../needs-work-tag'

defineProps<{ bars?: string; accuracy?: number }>()
</script>

<template>
  <GridLayout class="staff-thumb">
    <slot />
    <NeedsWorkTag
      v-if="bars"
      :bars="bars"
      :accuracy="accuracy"
      class="staff-thumb-tag"
    />
  </GridLayout>
</template>

<style>
.staff-thumb {
  border-radius: 8;
  border-width: 1;
  border-color: var(--hair);
  background-color: var(--thumb);
}
.ns-dark .staff-thumb {
  border-color: transparent;
  box-shadow: var(--elevation-rest);
}
.staff-thumb-tag {
  margin: 6;
  horizontal-align: right;
  vertical-align: bottom;
}
</style>
