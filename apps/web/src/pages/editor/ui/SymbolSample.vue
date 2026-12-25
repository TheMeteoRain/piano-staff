<script setup lang="ts">
// A symbol's sample, as its palette tile and Find row draw it (DESIGN.md,
// Score editor › Palettes): a Bravura glyph fitted into the box, a line,
// words, a key signature on a small staff, a time signature's figures, or
// a layout mark.
import { computed, onMounted, ref, useTemplateRef, watch } from 'vue'
import type { Sample } from '@piano-staff/core/score-edit'
import { GLYPHS } from './glyphs'
import MarkGlyph from './MarkGlyph.vue'

const props = withDefaults(
  defineProps<{
    sample: Sample
    /** the box the sample fits in, px */
    width?: number
    height?: number
  }>(),
  { width: 40, height: 32 },
)

// px per 1000 font units (four staff spaces): glyphs keep one scale, so a
// p and an ff stand at the same size, unless the box is too small
const SCALE = 30

const glyph = useTemplateRef('glyph')
const box = ref({ x: 0, y: 0, width: 0, height: 0 })
function fit() {
  const b = glyph.value?.getBBox()
  if (b) box.value = { x: b.x, y: b.y, width: b.width, height: b.height }
}
onMounted(fit)
watch(() => props.sample, () => requestAnimationFrame(fit))
const scale = computed(() => {
  const { width, height } = box.value
  if (!width || !height) return SCALE
  return Math.min(SCALE, (props.width * 1000) / width, (props.height * 1000) / height)
})
const px = (units: number) => (units * scale.value) / 1000

// --- a key signature on a five-line staff: the accidentals where the
// treble clef has them, in staff steps above the bottom line
const SHARPS = [8, 5, 9, 6, 3, 7, 4]
const FLATS = [4, 7, 3, 6, 2, 5, 1]
const key = computed(() => {
  const s = props.sample
  if (!('key' in s)) return undefined
  const n = Math.abs(s.key)
  const steps = (s.key > 0 ? SHARPS : FLATS).slice(0, n)
  return {
    glyph: GLYPHS[s.key > 0 ? 'accidentalSharp' : 'accidentalFlat']!,
    steps,
    // staff spaces: room for the accidentals, or a short empty staff
    width: Math.max(3, n * 1.05 + 1),
  }
})
const time = computed(() => {
  const s = props.sample
  return 'time' in s ? s.time.split('/') : undefined
})
const timeWidth = computed(() => Math.max(...(time.value ?? ['']).map((n) => n.length)) * 470)
const digits = (n: string) => [...n].map((d) => GLYPHS[`timeSig${d}`]!)
</script>

<template>
  <MarkGlyph v-if="'line' in sample" :mark="sample.line" :scale="sample.line === 'slur' ? 34 : 30" />
  <span
    v-else-if="'text' in sample"
    :class="[
      'leading-none whitespace-nowrap text-ink',
      height < 30 ? 'text-[11px]' : 'text-[13px]',
      sample.bold ? 'font-bold' : 'font-semibold',
    ]"
    >{{ sample.text }}</span
  >
  <svg
    v-else-if="'layout' in sample"
    viewBox="0 0 24 24"
    width="22"
    height="22"
    aria-hidden="true"
    class="shrink-0 fill-none stroke-current text-ink"
    stroke-width="1.75"
    stroke-linecap="round"
    stroke-linejoin="round"
  >
    <!-- a line break: the music turning onto the next line; a page break:
         a page with its corner turned -->
    <path v-if="sample.layout === 'line'" d="M3 6h14a4 4 0 0 1 0 8H9m3-3-3 3 3 3M3 19h4" />
    <path v-else d="M6 3h8l5 5v13H6zM14 3v5h5M9.5 14h6M12.5 11v6" />
  </svg>
  <svg
    v-else-if="key"
    :viewBox="`-0.5 -3 ${key.width + 1} 10`"
    aria-hidden="true"
    class="shrink-0 fill-current text-ink"
    :style="{ height: `${height}px`, width: `${((key.width + 1) * height) / 10}px` }"
  >
    <line
      v-for="l in 5"
      :key="l"
      x1="-0.5"
      :x2="key.width + 0.5"
      :y1="l - 1"
      :y2="l - 1"
      class="stroke-current"
      stroke-width="0.09"
      opacity="0.55"
    />
    <path
      v-for="(step, i) in key.steps"
      :key="i"
      :d="key.glyph"
      :transform="`translate(${0.4 + i * 1.05}, ${4 - step / 2}) scale(0.004, -0.004)`"
    />
  </svg>
  <svg
    v-else-if="time"
    :viewBox="`0 -520 ${timeWidth} 1040`"
    aria-hidden="true"
    class="shrink-0 fill-current text-ink"
    :style="{ height: `${height}px`, width: `${(timeWidth * height) / 1040}px` }"
  >
    <g
      v-for="(n, row) in time"
      :key="row"
      :transform="`translate(${(timeWidth - n.length * 470) / 2}, ${row ? 250 : -250})`"
    >
      <path
        v-for="(d, i) in digits(n)"
        :key="i"
        :d="d"
        :transform="`translate(${i * 470}, 0) scale(1,-1)`"
      />
    </g>
  </svg>
  <svg
    v-else-if="'glyph' in sample"
    :viewBox="`${box.x} ${box.y} ${box.width || 1} ${box.height || 1}`"
    :width="px(box.width)"
    :height="px(box.height)"
    aria-hidden="true"
    class="shrink-0 fill-current text-ink"
  >
    <g ref="glyph"><path :d="GLYPHS[sample.glyph]" transform="scale(1,-1)" /></g>
  </svg>
</template>
