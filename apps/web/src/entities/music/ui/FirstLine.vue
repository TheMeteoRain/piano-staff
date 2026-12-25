<script setup lang="ts">
// A score's first line of music, fading out at the right edge, on white
// paper in dark mode (--tile-paper); blank until it is engraved. The space of a staff is
// --staff-space, less when the frame is too short for the staves.
import { onBeforeUnmount, ref, watch } from 'vue'
import { useAdapters } from '@/shared/adapters'
import type { Music } from '../model/music'
import { lines } from '../model/pictures'

const props = defineProps<{ music: Music }>()
const { notation } = useAdapters()
const svg = ref('')
let here = true
watch(
  () => props.music.key,
  async (key) => {
    svg.value = lines.has(props.music) ?? ''
    if (svg.value) return
    const wanted = () => here && props.music.key === key
    const drawn = await lines.get(props.music, notation, wanted)
    if (wanted()) svg.value = drawn
  },
  { immediate: true },
)
onBeforeUnmount(() => (here = false))
</script>

<template>
  <div
    aria-hidden="true"
    class="paper overflow-hidden rounded-control bg-(--tile-paper) px-(--tile-paper-inset)"
  >
    <!-- eslint-disable vue/no-v-html -- SVG engraved by Verovio -->
    <div
      class="first-line flex h-full items-center overflow-hidden text-note mask-r-from-[calc(100%-2rem)] [&_.staff>path]:stroke-staff! [&_svg]:fill-current [&_svg]:text-note"
      v-html="svg"
    />
    <!-- eslint-enable vue/no-v-html -->
  </div>
</template>

<style scoped>
.first-line :deep(svg[style*='--spaces']) {
  display: block;
  flex-shrink: 0;
  width: auto;
  max-width: none;
  height: min(calc(var(--spaces) * var(--staff-space, 4px)), 100%);
}
/* what the stylesheet in Verovio's SVGs says of a staff */
.first-line :deep(:is(ellipse, path, polygon, polyline, rect)) {
  stroke: currentColor;
}
.first-line :deep(:is(g.dynam, g.mNum)) {
  font-style: italic;
}
</style>
