<script setup lang="ts">
// The circle of fifths: majors on the outer ring, their relative minors
// inside, clockwise from C at the top, each major's accidentals outside the
// ring and the second names of B, F♯ and D♭ beside their labels. The
// selected slice is accent. A press picks a slice by polar hit-testing: the
// angle picks the key over its full 30°, the distance picks the ring, so
// the inner ring is as easy to hit. The circle is one focus stop, a
// listbox: ←/→ move around the ring, ↑/↓ switch rings, Enter or Space plays.
import { computed, ref } from 'vue'
import {
  CIRCLE,
  circleAccidentals,
  circleSecondName,
  type Quality,
} from '@piano-staff/core'

const props = defineProps<{ index: number; quality: Quality }>()
const emit = defineEmits<{
  /** a press on a slice: select it and play it */
  pick: [index: number, quality: Quality]
  /** an arrow key: select silently */
  move: [index: number, quality: Quality]
  /** Enter or Space: play the selection */
  play: []
}>()

const VIEW = 400
const C = VIEW / 2
const OUTER = 180
const SPLIT = 120
const HOLE = 52

function pt(r: number, i: number, off = 0) {
  const rad = ((i * 30 + off - 90) * Math.PI) / 180
  return { x: C + r * Math.cos(rad), y: C + r * Math.sin(rad) }
}
function sector(ri: number, ro: number, i: number) {
  const a = pt(ri, i, -15)
  const b = pt(ro, i, -15)
  const c = pt(ro, i, 15)
  const d = pt(ri, i, 15)
  return `M ${a.x} ${a.y} L ${b.x} ${b.y} A ${ro} ${ro} 0 0 1 ${c.x} ${c.y} L ${d.x} ${d.y} A ${ri} ${ri} 0 0 0 ${a.x} ${a.y} Z`
}

const slices = CIRCLE.major.map((major, i) => {
  const second = circleSecondName(major.key)
  return {
    i,
    major,
    minor: CIRCLE.minor[i]!,
    majorPath: sector(SPLIT, OUTER, i),
    minorPath: sector(HOLE, SPLIT, i),
    // a second name sits inside the label, along the same radius
    majorAt: pt(second ? 156 : 150, i),
    second: second && { text: second, at: pt(136, i) },
    minorAt: pt((HOLE + SPLIT) / 2, i),
    accidentals: { text: circleAccidentals(major.key), at: pt(193, i) },
  }
})

const isOn = (i: number, q: Quality) => props.index === i && props.quality === q
const activeId = computed(() => `fifths-${props.quality}-${props.index}`)

const svg = ref<SVGSVGElement>()
function onPointer(e: PointerEvent) {
  const rect = svg.value!.getBoundingClientRect()
  const x = ((e.clientX - rect.left) / rect.width) * VIEW - C
  const y = ((e.clientY - rect.top) / rect.height) * VIEW - C
  const r = Math.hypot(x, y)
  if (r < HOLE || r > OUTER) return // the hole or outside the rings
  const deg = ((Math.atan2(y, x) * 180) / Math.PI + 90 + 360) % 360
  emit('pick', Math.round(deg / 30) % 12, r < SPLIT ? 'minor' : 'major')
}

function onKey(e: KeyboardEvent) {
  const other: Quality = props.quality === 'major' ? 'minor' : 'major'
  const step = { ArrowRight: 1, ArrowLeft: 11 }[e.key]
  if (step) emit('move', (props.index + step) % 12, props.quality)
  else if (e.key === 'ArrowUp' || e.key === 'ArrowDown')
    emit('move', props.index, other)
  else if (e.key === 'Enter' || e.key === ' ') emit('play')
  else return
  e.preventDefault()
}
</script>

<template>
  <div
    role="listbox"
    tabindex="0"
    aria-label="Circle of fifths"
    aria-orientation="horizontal"
    :aria-activedescendant="activeId"
    class="aspect-square rounded-full"
    @keydown="onKey"
  >
    <svg
      ref="svg"
      :viewBox="`0 0 ${VIEW} ${VIEW}`"
      class="block size-full touch-manipulation overflow-visible select-none"
      @pointerdown.prevent="onPointer"
    >
      <g class="cursor-pointer stroke-card" stroke-width="2.5">
        <template v-for="s in slices" :key="s.i">
          <path
            :id="`fifths-major-${s.i}`"
            role="option"
            :aria-label="s.major.spoken"
            :aria-selected="isOn(s.i, 'major')"
            :d="s.majorPath"
            :class="isOn(s.i, 'major') ? 'fill-accent' : 'fill-accent-soft'"
          />
          <path
            :id="`fifths-minor-${s.i}`"
            role="option"
            :aria-label="s.minor.spoken"
            :aria-selected="isOn(s.i, 'minor')"
            :d="s.minorPath"
            :class="isOn(s.i, 'minor') ? 'fill-accent' : 'fill-accent/16'"
          />
        </template>
      </g>
      <g
        aria-hidden="true"
        class="pointer-events-none"
        text-anchor="middle"
        dominant-baseline="central"
      >
        <template v-for="s in slices" :key="s.i">
          <text
            :x="s.majorAt.x"
            :y="s.majorAt.y"
            :class="[
              'text-[16px] font-bold',
              isOn(s.i, 'major') ? 'fill-on-accent' : 'fill-ink',
            ]"
          >
            {{ s.major.label }}
          </text>
          <text
            v-if="s.second"
            :x="s.second.at.x"
            :y="s.second.at.y"
            :class="[
              'text-[11px] font-medium',
              isOn(s.i, 'major') ? 'fill-on-accent' : 'fill-ink-2',
            ]"
          >
            {{ s.second.text }}
          </text>
          <text
            :x="s.minorAt.x"
            :y="s.minorAt.y"
            :class="[
              'text-[13px] font-semibold',
              isOn(s.i, 'minor') ? 'fill-on-accent' : 'fill-ink-2',
            ]"
          >
            {{ s.minor.label }}
          </text>
          <text
            :x="s.accidentals.at.x"
            :y="s.accidentals.at.y"
            class="fill-ink-2 text-[11px] font-semibold"
          >
            {{ s.accidentals.text }}
          </text>
        </template>
      </g>
    </svg>
  </div>
</template>
