<script setup lang="ts">
// A mark the selection bar adds, drawn as the engraving draws it: a dynamic
// or an articulation from Bravura (marks.ts), a slur as an arc, a hairpin as
// its two lines. Glyphs keep one scale, so pp and f stand at the same size
// they print at; the box fits each glyph.
import { computed, onMounted, ref, useTemplateRef, watch } from 'vue'
import { MARK_PATHS } from './marks'

const props = withDefaults(
  defineProps<{
    mark: string
    /** px per 1000 font units (four staff spaces) */
    scale?: number
  }>(),
  { scale: 28 },
)

// the lines and the arc, in font units (y down)
const LINES: Record<string, { w: number; h: number; d: string }> = {
  slur: { w: 640, h: 200, d: 'M20 180C160 -20 480 -20 620 180C480 30 160 30 20 180Z' },
  crescendo: { w: 760, h: 300, d: 'M740 20L20 150L740 280' },
  diminuendo: { w: 760, h: 300, d: 'M20 20L740 150L20 280' },
}
const line = computed(() => LINES[props.mark])

const glyph = useTemplateRef('glyph')
const box = ref({ x: 0, y: 0, width: 0, height: 0 })
function fit() {
  const b = glyph.value?.getBBox()
  if (b) box.value = { x: b.x, y: b.y, width: b.width, height: b.height }
}
onMounted(fit)
watch(() => props.mark, () => requestAnimationFrame(fit))
const px = (units: number) => (units * props.scale) / 1000
</script>

<template>
  <svg
    v-if="line"
    :viewBox="`0 0 ${line.w} ${line.h}`"
    :width="px(line.w)"
    :height="px(line.h)"
    aria-hidden="true"
    class="shrink-0"
  >
    <path
      :d="line.d"
      :class="mark === 'slur' ? 'fill-current' : 'fill-none stroke-current'"
      stroke-width="34"
      stroke-linecap="round"
      stroke-linejoin="round"
    />
  </svg>
  <svg
    v-else
    :viewBox="`${box.x} ${box.y} ${box.width || 1} ${box.height || 1}`"
    :width="px(box.width)"
    :height="px(box.height)"
    aria-hidden="true"
    class="shrink-0 fill-current"
  >
    <g ref="glyph"><path :d="MARK_PATHS[mark]" transform="scale(1,-1)" /></g>
  </svg>
</template>
