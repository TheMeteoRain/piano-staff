<script setup lang="ts">
// A drill staff engraved by Verovio from an MEI snippet (core's
// drill-staff.ts), in the notation colours of the surface it sits on. Notes
// are coloured by the state their snippet gives them (current, right, wrong,
// next, later); slot notes are hidden. The default slot gets where each note sits, as
// fractions of the staff's width and height, for marks drawn over it. The
// previous engraving stays until the next one is ready, so the staff never
// blinks between questions.
import { computed, ref, watch } from 'vue'
import { notePositions } from '@piano-staff/engine'
import { useAdapters } from '@/shared/adapters'
import { engraved } from '../model/snippets'

const props = defineProps<{
  mei: string
  /** fill the width (game staves), or sit in the box at the thumbnails'
   * scale (cropped to the staves and kept for the visit) */
  fit?: 'width' | 'box'
}>()
const emit = defineEmits<{ engraved: [svg: string] }>()
const { notation } = useAdapters()
const svg = ref('')
const positions = computed(() => notePositions(svg.value))

// a game staff fills the width of the nearest size container, unless that
// would make it taller than the container (the grand staff on a wide screen)
const size = computed(() => {
  const m = svg.value.match(/viewBox="0 0 ([\d.]+) ([\d.]+)"/)
  if (props.fit === 'box' || !m) return undefined
  return { width: `min(100cqw, calc(100cqh * ${Number(m[1]) / Number(m[2])}))` }
})

watch(
  () => props.mei,
  async (mei) => {
    try {
      const next = await engraved(notation, mei, props.fit === 'box')
      if (mei !== props.mei) return
      svg.value = next
      emit('engraved', next)
    } catch (error) {
      console.warn('Could not engrave the drill staff', error)
    }
  },
  { immediate: true },
)
</script>

<template>
  <div class="relative" :style="size">
    <slot name="under" :positions="positions" />
    <!-- eslint-disable-next-line vue/no-v-html -- SVG engraved by Verovio from the app's own MEI -->
    <div
      :class="['drill-staff relative', fit === 'box' && 'drill-staff-box']"
      v-html="svg"
    />
    <slot :positions="positions" />
  </div>
</template>

<style scoped>
.drill-staff > :deep(svg) {
  display: block;
  width: 100%;
  height: auto;
  color: var(--note);
  fill: currentColor;
}
/* the engraving's inner svg says color="black"; the surface's note colour
   wins */
.drill-staff :deep(svg svg) {
  color: var(--note);
}
.drill-staff-box {
  display: flex;
  align-items: center;
  height: 100%;
}
.drill-staff :deep(.staff > path) {
  /* over Verovio's own id-scoped rule that strokes in the note colour */
  stroke: var(--staff) !important;
}
.drill-staff :deep(.note.slot) {
  visibility: hidden;
}
.drill-staff :deep(.note.right),
.drill-staff :deep(.note.landmark) {
  color: var(--accent);
}
.drill-staff :deep(.note.wrong) {
  color: var(--warn);
}
.drill-staff :deep(.note.next) {
  opacity: 0.32;
}
.drill-staff :deep(.note.later) {
  opacity: 0.14;
}
</style>
