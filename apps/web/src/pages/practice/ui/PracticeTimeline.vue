<script setup lang="ts">
// The player bar's timeline: the piece's bars from first to last, the loop's
// range and the playhead. Desktop and tablet draw a 6px track with a tick
// every few bars and a playhead with a dot; the phone draws a dotted line
// with a round knob and the loop's bars under it. Pressing or dragging on it
// moves the playhead to that bar, between `grab` and `release` (playback is
// silent while it moves), with a "Measure n" pill above the playhead while held;
// arrow keys step a bar. Under the track, the first and last bars' numbers
// and the current bar's under the playhead, which ticks to a new bar while
// the music is paused (stepping, seeking).
import { computed, ref } from 'vue'
import {
  barAt,
  barSpan,
  loopLabel,
  type PlaybackScore,
  type PracticeState,
} from '@piano-staff/core'
import { vTick } from './tick'

const props = defineProps<{
  score: PlaybackScore
  state: PracticeState
  dotted?: boolean
}>()
const emit = defineEmits<{
  seekBar: [index: number]
  grab: []
  release: []
}>()

const count = computed(() => props.score.measures.length)
const bar = computed(() => barAt(props.score.measures, props.state.positionMs))
// share of the timeline before a time: bars are evenly spaced
const at = (timeMs: number) => {
  const b = barAt(props.score.measures, timeMs)
  const span = barSpan(props.score, b.index)
  const t = Math.min(
    1,
    Math.max(0, (timeMs - span.startMs) / (span.endMs - span.startMs || 1)),
  )
  return ((b.index - 1 + t) / count.value) * 100
}
const playhead = computed(() =>
  props.state.ended ? 100 : at(props.state.positionMs),
)
const loop = computed(() => {
  const l = props.state.loop
  return l
    ? {
        left: ((l.from - 1) / count.value) * 100,
        width: ((l.to - l.from + 1) / count.value) * 100,
        label: loopLabel(props.score, l),
      }
    : undefined
})
// about a dozen ticks, on round bar numbers
const ticks = computed(() => {
  const every = Math.max(1, Math.round(count.value / 12))
  return Array.from(
    { length: Math.floor((count.value - 1) / every) },
    (_, i) => (((i + 1) * every) / count.value) * 100,
  )
})

const held = ref(false)
// the current bar's number keeps inside the timeline at either end
const edge = computed(() =>
  playhead.value < 6 ? 'start' : playhead.value > 94 ? 'end' : null,
)
// the first or last bar's number gives way when the current one would
// cover it
const near = (share: number) => Math.abs(playhead.value - share) < 14

function seekAt(e: PointerEvent) {
  const r = (e.currentTarget as HTMLElement).getBoundingClientRect()
  const share = Math.min(0.999, Math.max(0, (e.clientX - r.left) / r.width))
  emit('seekBar', Math.floor(share * count.value) + 1)
}
function onDown(e: PointerEvent) {
  ;(e.currentTarget as HTMLElement).setPointerCapture(e.pointerId)
  held.value = true
  emit('grab')
  seekAt(e)
}
function onMove(e: PointerEvent) {
  if ((e.currentTarget as HTMLElement).hasPointerCapture(e.pointerId)) seekAt(e)
}
function onKey(e: KeyboardEvent) {
  const step = { ArrowRight: 1, ArrowUp: 1, ArrowLeft: -1, ArrowDown: -1 }[
    e.key
  ]
  if (e.key === 'Home') emit('seekBar', 1)
  else if (e.key === 'End') emit('seekBar', count.value)
  else if (step) emit('seekBar', bar.value.index + step)
  else return
  e.preventDefault()
  e.stopPropagation()
}

// the loop's label under the dotted timeline takes the place of the first
// or last bar's number when it would cover it, and gives way to the
// current bar's
const loopMiddle = computed(() =>
  loop.value ? loop.value.left + loop.value.width / 2 : null,
)
const showLoopLabel = computed(
  () => props.dotted && loopMiddle.value !== null && !near(loopMiddle.value),
)
function labelNear(end: 'start' | 'end') {
  const share = end === 'start' ? 0 : 100
  if (near(share)) return true
  if (!showLoopLabel.value) return false
  return end === 'start' ? loopMiddle.value! < 14 : loopMiddle.value! > 86
}
</script>

<template>
  <div class="flex min-w-0 flex-col">
    <div
      role="slider"
      tabindex="0"
      aria-label="Position"
      :aria-valuemin="1"
      :aria-valuemax="count"
      :aria-valuenow="bar.index"
      :aria-valuetext="`Measure ${bar.label} of ${score.measures.at(-1)!.label}`"
      :class="[
        'relative cursor-pointer touch-none rounded-xs',
        dotted ? 'h-6' : 'h-7',
      ]"
      data-testid="timeline"
      data-control="position"
      @pointerdown="onDown"
      @pointermove="onMove"
      @lostpointercapture="((held = false), emit('release'))"
      @keydown="onKey"
    >
      <span
        v-if="held"
        aria-hidden="true"
        data-testid="timeline-bar"
        :class="[
          'pointer-events-none absolute bottom-full mb-1.5 rounded-control border border-hair bg-card px-2 py-0.5 text-meta font-bold whitespace-nowrap text-ink shadow-raised',
          edge === 'start'
            ? '-translate-x-1.5'
            : edge === 'end'
              ? '-translate-x-[calc(100%-6px)]'
              : '-translate-x-1/2',
        ]"
        :style="{ left: `${playhead}%` }"
        >Measure {{ bar.label }}</span
      >
      <template v-if="dotted">
        <!-- a dot per bar position, indigo up to the playhead -->
        <div
          class="absolute inset-x-0 top-1/2 h-1.5 -translate-y-1/2 bg-[radial-gradient(circle,var(--track)_1.5px,transparent_2px)] bg-size-[6px_6px] bg-repeat-x"
        />
        <div
          class="absolute top-1/2 left-0 h-1.5 -translate-y-1/2 bg-[radial-gradient(circle,var(--accent)_1.5px,transparent_2px)] bg-size-[6px_6px] bg-repeat-x"
          :style="{ width: `${playhead}%` }"
        />
        <span
          class="absolute top-1/2 size-[18px] -translate-1/2 rounded-full border-[2.5px] border-accent bg-card shadow-knob"
          :style="{ left: `${playhead}%` }"
        >
          <span class="absolute inset-[3px] rounded-full bg-accent" />
        </span>
      </template>
      <template v-else>
        <div
          class="absolute inset-x-0 top-[11px] h-1.5 rounded-[3px] bg-track"
        />
        <span
          v-for="(x, i) in ticks"
          :key="i"
          class="absolute top-[22px] h-1 w-px bg-hair-strong"
          :style="{ left: `${x}%` }"
        />
        <span
          v-if="loop"
          class="absolute top-[9px] h-2.5 rounded-[3px] border border-accent bg-accent-soft"
          :style="{ left: `${loop.left}%`, width: `${loop.width}%` }"
        />
        <span
          class="absolute top-[3px] h-[22px] w-0.5 -translate-x-1/2 bg-accent"
          :style="{ left: `${playhead}%` }"
        >
          <span
            class="absolute -top-1 -left-[3px] size-2 rounded-full bg-accent"
          />
        </span>
      </template>
    </div>
    <div class="relative flex h-4 justify-between text-tab text-ink-2">
      <span :class="{ invisible: labelNear('start') }">{{
        score.measures[0]!.label
      }}</span>
      <span
        v-if="showLoopLabel"
        class="absolute -translate-x-1/2 font-medium text-accent"
        :style="{ left: `${loopMiddle}%` }"
        >{{ loop!.label }}</span
      >
      <span
        v-tick="state.playing ? undefined : bar.label"
        data-testid="timeline-current"
        :class="[
          'absolute font-bold text-accent',
          edge === 'start'
            ? ''
            : edge === 'end'
              ? '-translate-x-full'
              : '-translate-x-1/2',
        ]"
        :style="{ left: `${playhead}%` }"
        >{{ bar.label }}</span
      >
      <span :class="{ invisible: labelNear('end') }">{{
        score.measures.at(-1)!.label
      }}</span>
    </div>
  </div>
</template>
