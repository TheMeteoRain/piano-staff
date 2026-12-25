<script setup lang="ts">
// The circle of fifths sheet's tile: its 12 majors as dots on a ring, C at
// the top in accent. It fills the tile's height.
const DOTS = Array.from({ length: 12 }, (_, i) => {
  const a = (i * 30 - 90) * (Math.PI / 180)
  return { x: 28 * Math.cos(a), y: 28 * Math.sin(a) }
})
</script>

<template>
  <svg viewBox="-36 -36 72 72" class="mx-auto block h-full" aria-hidden="true">
    <circle
      v-for="(d, i) in DOTS"
      :key="i"
      :cx="d.x"
      :cy="d.y"
      :r="i === 0 ? 4 : 3"
      :class="i === 0 ? 'fill-accent' : 'fill-page-ink'"
    />
  </svg>
</template>
