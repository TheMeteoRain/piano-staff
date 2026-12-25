<script setup lang="ts">
// A tempo's beat unit (♩, ♩., ♪, ♪., half, dotted half) drawn with the
// Bravura music font's SMuFL metronome glyphs (metNoteQuarterUp,
// metNote8thUp, metNoteHalfUp, metAugmentationDot; SIL OFL) as paths, at
// the size of the text around it: the stem reaches a little above the
// capitals and the notehead sits on the text's baseline. Screen readers
// hear its name ("dotted quarter") instead.
import { computed } from 'vue'
import { beatUnitName } from '@piano-staff/core'

const props = defineProps<{ quarters: number }>()

const NOTES = {
  quarter: {
    width: 332,
    d: 'M302 -115C283 -132 255 -141 222 -141C99 -141 0 -50 0 47C0 106 48 141 109 141C209 141 332 48 332 -47V-688H302Z',
  },
  eighth: {
    width: 534,
    d: 'M311 -696C306 -696 302 -696 302 -689V-115C283 -132 255 -141 222 -141C99 -141 0 -50 0 47C0 106 48 141 109 141C209 141 332 48 332 -47V-464C445 -441 495 -309 495 -204C495 -170 489 -133 475 -98C473 -93 472 -89 472 -86C472 -74 480 -66 486 -64C488 -63 490 -62 492 -62C499 -62 505 -66 511 -78C514 -87 533 -156 533 -206V-213C529 -310 488 -402 432 -480C388 -541 352 -606 337 -679C333 -694 325 -696 317 -696Z',
  },
  half: {
    width: 341,
    d: 'M341 -688H311V-122C291 -139 262 -149 227 -149C54 -149 0 -15 0 45C0 106 49 141 112 141C302 141 341 -13 341 -52ZM256 -101C281 -101 305 -81 305 -55C305 -32 281 -4 200 49C148 84 112 96 87 96C60 96 34 75 34 47C34 -10 201 -101 256 -101Z',
  },
}
// metAugmentationDot, a 100-unit dot centred on the notehead's line
const DOT =
  'M100 0C100 -28 78 -50 50 -50C22 -50 0 -28 0 0C0 28 22 50 50 50C78 50 100 28 100 0Z'
const DOT_GAP = 60
// every glyph fits from 700 font units above its notehead's centre to 150
// below; the notehead reaches 141 below its centre
const TOP = 700
const HEIGHT = 850
const HEAD = 141
// ems per 1000 font units, so the note stands about as tall as an ascender
const SCALE = 1.1
const em = (units: number) => `${(units * SCALE) / 1000}em`

const glyph = computed(() => {
  const dotted = [0.75, 1.5, 3].includes(props.quarters)
  const base = dotted ? props.quarters / 1.5 : props.quarters
  const note =
    base === 0.5 ? NOTES.eighth : base === 2 ? NOTES.half : NOTES.quarter
  return {
    note,
    dotX: dotted ? note.width + DOT_GAP : undefined,
    width: note.width + (dotted ? DOT_GAP + 100 : 0),
  }
})
</script>

<template>
  <span class="inline-block"
    ><svg
      aria-hidden="true"
      :viewBox="`0 ${-TOP} ${glyph.width} ${HEIGHT}`"
      :style="{
        width: em(glyph.width),
        height: em(HEIGHT),
        verticalAlign: em(TOP + HEAD - HEIGHT),
      }"
      class="inline-block overflow-visible"
      fill="currentColor"
      data-testid="beat-unit"
      :data-quarters="quarters"
    >
      <path :d="glyph.note.d" />
      <path
        v-if="glyph.dotX !== undefined"
        :d="DOT"
        :transform="`translate(${glyph.dotX} 0)`"
      /></svg
    ><span class="sr-only">{{ beatUnitName(quarters) }}</span></span
  >
</template>
