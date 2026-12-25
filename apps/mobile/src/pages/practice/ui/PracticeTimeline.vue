<script setup lang="ts">
// The phone timeline (DESIGN.md, Player Bar and Tools): a dotted line of the
// piece's bars, indigo up to the playhead, with a round knob. The line sits
// 9pt (half the knob) in from the timeline's sides, so the knob stays whole
// at either end (Android clips what reaches past a view). Under it the first and last
// bars' numbers, the current bar's in indigo under the knob (kept inside the
// line at either end) and the loop's bars; a number gives way when another
// would cover it. Tapping or dragging on it moves the playhead to that bar.
import { computed, ref } from 'nativescript-vue'
import {
  Utils,
  type PanGestureEventData,
  type TapGestureEventData,
  type View,
} from '@nativescript/core'
import {
  barAt,
  barSpan,
  loopLabel,
  type PlaybackScore,
  type PracticeState,
} from '@piano-staff/core'

const props = defineProps<{ score: PlaybackScore; state: PracticeState }>()
const emit = defineEmits<{ seekBar: [index: number] }>()

const width = ref(0)
// a dot every 6pt across the timeline
const dots = computed(() => Math.max(0, Math.floor(width.value / 6)))
const count = computed(() => props.score.measures.length)
const bar = computed(() => barAt(props.score.measures, props.state.positionMs))
const share = computed(() => {
  if (props.state.ended) return 1
  const b = bar.value
  const span = barSpan(props.score, b.index)
  const t = Math.min(
    1,
    Math.max(
      0,
      (props.state.positionMs - span.startMs) /
        (span.endMs - span.startMs || 1),
    ),
  )
  return (b.index - 1 + t) / count.value
})
const loop = computed(() =>
  props.state.loop
    ? {
        label: loopLabel(props.score, props.state.loop),
        middle:
          (props.state.loop.from - 1 + props.state.loop.to) / 2 / count.value,
      }
    : undefined,
)

// a label's box, its text set to the left, middle or right of it
const BOX = 48
const near = (at: number) => Math.abs(share.value - at) < 0.14
const current = computed(() => {
  const x = width.value * share.value
  return share.value < 0.06
    ? { x, align: 'left' }
    : share.value > 0.94
      ? { x: x - BOX, align: 'right' }
      : { x: x - BOX / 2, align: 'center' }
})
const showLoop = computed(() => !!loop.value && !near(loop.value.middle))
function hidden(end: 0 | 1) {
  if (near(end)) return true
  if (!showLoop.value) return false
  return end === 0 ? loop.value!.middle < 0.14 : loop.value!.middle > 0.86
}

function seekAt(x: number) {
  if (width.value <= 0) return
  const at = Math.min(0.999, Math.max(0, (x - INSET) / width.value))
  emit('seekBar', Math.floor(at * count.value) + 1)
}
// a drag starts where the finger went down (the last tap's place)
let downAt = 0
function onTap(e: TapGestureEventData) {
  downAt = e.getX()
  seekAt(downAt)
}
const onPan = (e: PanGestureEventData) => seekAt(downAt + e.deltaX)
const onTouch = (e: { action: string; getX(): number }) => {
  if (e.action === 'down') downAt = e.getX()
}
// the line's width, inside the timeline's insets
const INSET = 9
const onLayout = (e: { object: View }) =>
  (width.value =
    Utils.layout.toDeviceIndependentPixels(e.object.getMeasuredWidth()) -
    2 * INSET)
</script>

<template>
  <StackLayout>
    <GridLayout
      class="tl"
      accessible="true"
      accessibilityRole="adjustable"
      accessibilityLabel="Position"
      :accessibilityValue="`Measure ${bar.label} of ${score.measures.at(-1)!.label}`"
      @tap="onTap"
      @pan="onPan"
      @touch="onTouch"
      @layoutChanged="onLayout"
    >
      <StackLayout orientation="horizontal" class="tl-dots">
        <StackLayout v-for="i in dots" :key="i" class="tl-dot" />
      </StackLayout>
      <GridLayout
        :width="width * share"
        horizontalAlignment="left"
        class="tl-done"
      >
        <StackLayout orientation="horizontal" class="tl-dots">
          <StackLayout v-for="i in dots" :key="i" class="tl-dot tl-dot-on" />
        </StackLayout>
      </GridLayout>
      <GridLayout
        class="tl-knob"
        horizontalAlignment="left"
        :translateX="width * share"
      >
        <StackLayout class="tl-knob-core" />
      </GridLayout>
    </GridLayout>
    <GridLayout columns="auto, *, auto" class="tl-labels">
      <Label
        col="0"
        :text="score.measures[0]!.label"
        :opacity="hidden(0) ? 0 : 1"
        class="tl-label"
      />
      <Label
        v-if="showLoop"
        col="0"
        colSpan="3"
        :text="loop!.label"
        :width="BOX"
        textAlignment="center"
        horizontalAlignment="left"
        :translateX="width * loop!.middle - BOX / 2"
        class="tl-label tl-loop"
      />
      <Label
        col="0"
        colSpan="3"
        :text="bar.label"
        :width="BOX"
        :textAlignment="current.align"
        horizontalAlignment="left"
        :translateX="current.x"
        class="tl-label tl-current"
      />
      <Label
        col="2"
        :text="score.measures.at(-1)!.label"
        :opacity="hidden(1) ? 0 : 1"
        class="tl-label"
      />
    </GridLayout>
  </StackLayout>
</template>

<style>
.tl {
  height: 24;
}
.tl-dots {
  margin: 0 9;
  vertical-align: center;
  height: 6;
}
.tl-dot {
  width: 3;
  height: 3;
  margin-right: 3;
  border-radius: 1.5;
  background-color: var(--track);
  vertical-align: center;
}
.tl-dot-on {
  background-color: var(--accent);
}
.tl-done .tl-dots {
  margin: 0;
}
.tl-done {
  margin-left: 9;
  clip-to-bounds: true;
}
.tl-knob {
  width: 18;
  height: 18;
  border-radius: 9;
  border-width: 2.5;
  border-color: var(--accent);
  background-color: var(--card);
  vertical-align: center;
}
.tl-knob-core {
  width: 8;
  height: 8;
  border-radius: 4;
  background-color: var(--accent);
  horizontal-align: center;
  vertical-align: center;
}
.tl-labels {
  height: 16;
  margin: 0 9;
}
.tl-label {
  font-size: 11;
  color: var(--ink-2);
}
.tl-loop {
  font-family: Figtree-Medium;
  color: var(--accent);
}
.tl-current {
  font-family: Figtree-Bold;
  color: var(--accent);
}
</style>
