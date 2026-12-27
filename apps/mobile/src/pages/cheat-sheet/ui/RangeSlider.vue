<script setup lang="ts">
// How far the sheet goes from middle C, in notes: a slider with the first and
// last note over its ends. On the grand staff middle C is in the middle and
// moving either end moves the other as far: two sliders that begin there, the
// first one mirrored. The treble and the bass staff begin at middle C, so
// only their far end moves.
import { ref } from 'nativescript-vue'
import type { EventData, Slider, View } from '@nativescript/core'
import { PREFERENCE_RANGES } from '@piano-staff/core'

const props = defineProps<{
  /** the sheet's first and last note */
  first: string
  last: string
  /** both ends move */
  both: boolean
}>()
const reach = defineModel<number>({ required: true })
const { min, max } = PREFERENCE_RANGES.notesSheetReach

function move(e: EventData) {
  const slider = e.object as Slider
  const next = Math.min(max, Math.max(min, Math.round(slider.value)))
  reach.value = next
  slider.value = next
}

/** Android's own space beside a slider's track (chart-slider-* below) */
const SIDE = 16
const NAME = 48
const width = ref(0)
const measure = (e: EventData) =>
  (width.value = (e.object as View).getActualSize().width)
/** Where a note's name starts, centred over its end. */
function left(end: 'first' | 'last') {
  const share = reach.value / max
  const half = width.value / 2
  const x = props.both
    ? half + (end === 'first' ? -share : share) * (half - SIDE)
    : SIDE + (end === 'first' ? 0 : share) * (width.value - 2 * SIDE)
  return x - NAME / 2
}
</script>

<template>
  <GridLayout rows="18, auto" columns="*, *" @layoutChanged="measure">
    <AbsoluteLayout
      v-if="width"
      row="0"
      colSpan="2"
      accessibilityHidden="true"
    >
      <Label
        :text="first"
        :left="left('first')"
        :width="NAME"
        class="chart-end"
      />
      <Label
        :text="last"
        :left="left('last')"
        :width="NAME"
        class="chart-end"
      />
    </AbsoluteLayout>
    <Slider
      v-if="both"
      row="1"
      col="0"
      scaleX="-1"
      :value="reach"
      minValue="0"
      :maxValue="max"
      accessibilityLabel="First note"
      :accessibilityValue="first"
      class="chart-slider chart-slider-first"
      @valueChange="move"
    />
    <Slider
      :key="String(both)"
      row="1"
      :col="both ? 1 : 0"
      :colSpan="both ? 1 : 2"
      :value="reach"
      minValue="0"
      :maxValue="max"
      accessibilityLabel="Last note"
      :accessibilityValue="last"
      :class="['chart-slider', { 'chart-slider-last': both }]"
      @valueChange="move"
    />
  </GridLayout>
</template>

<style>
.chart-end {
  font-family: Figtree-SemiBold;
  font-size: 12;
  color: var(--ink);
  text-align: center;
}
.chart-slider {
  margin: 4 0 12 0;
  color: var(--accent);
  background-color: var(--accent);
}
/* the two tracks meet at middle C */
.chart-slider-first {
  margin-right: -16;
}
.chart-slider-last {
  margin-left: -16;
}
</style>
