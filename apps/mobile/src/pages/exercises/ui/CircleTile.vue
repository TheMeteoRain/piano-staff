<script setup lang="ts">
// The circle of fifths sheet's tile: its 12 majors as dots on a ring, C at
// the top in accent. The ring fills the tile's height.
import { computed, ref } from 'nativescript-vue'
import type { EventData, View } from '@nativescript/core'

const box = ref({ width: 0, height: 0 })
function onLayout(e: EventData) {
  const { width, height } = (e.object as View).getActualSize()
  if (width !== box.value.width || height !== box.value.height)
    box.value = { width, height }
}
// the web tile's 72-unit box: a ring of radius 28, dots of 3 (C 4)
const dots = computed(() => {
  const unit = Math.min(box.value.width, box.value.height) / 72
  return Array.from({ length: 12 }, (_, i) => {
    const a = (i * 30 - 90) * (Math.PI / 180)
    const r = (i === 0 ? 4 : 3) * unit
    return {
      size: r * 2,
      left: box.value.width / 2 + 28 * unit * Math.cos(a) - r,
      top: box.value.height / 2 + 28 * unit * Math.sin(a) - r,
    }
  })
})
</script>

<template>
  <AbsoluteLayout @layoutChanged="onLayout">
    <StackLayout
      v-for="(d, i) in dots"
      :key="i"
      :left="d.left"
      :top="d.top"
      :width="d.size"
      :height="d.size"
      :borderRadius="d.size / 2"
      :class="i === 0 ? 'circle-dot-c' : 'circle-dot'"
    />
  </AbsoluteLayout>
</template>

<style>
.circle-dot {
  background-color: var(--page-ink);
}
.circle-dot-c {
  background-color: var(--accent);
}
</style>
