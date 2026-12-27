<script setup lang="ts">
// The note a click would add (DESIGN.md, Score editor › Mouse): the accent at
// 45% where the pointer is on the staff, with its ledger lines and its stem
// and flag at the chosen length (stem down from the middle line up), and a
// small card naming it ("A5 · eighth"). Drawn over the music in its
// coordinates; the pointer never lands on it.
import { computed } from 'vue'
import type { NoteType } from '@piano-staff/core/score-edit'
import { FLAG, HEAD, STEM } from '@/shared/ui/music-glyph'

const props = defineProps<{
  /** the notehead's left edge */
  x: number
  /** the staff's top line and the distance between its lines */
  top: number
  space: number
  /** half staff spaces down from the top line */
  step: number
  type: NoteType
  dotted: boolean
  label: string
}>()

// font units per staff space (a notehead is 1000 high over four spaces)
const UNIT = 250
const k = computed(() => props.space / UNIT)
const y = computed(() => props.top + (props.step * props.space) / 2)
// the stem goes down from the middle line up, as the engraving draws it
const down = computed(() => props.step <= 4)
const head = computed(() =>
  props.type === 'whole' ? HEAD.whole : props.type === 'half' ? HEAD.half : HEAD.black,
)
const stem = computed(() => props.type !== 'whole')
const flag = computed(() => FLAG[props.type as keyof typeof FLAG])

/** ledger lines above or below the staff, as heights */
const ledgers = computed(() => {
  const out: number[] = []
  for (let s = -2; s >= props.step; s -= 2) out.push(s)
  for (let s = 10; s <= props.step; s += 2) out.push(s)
  return out.map((s) => props.top + (s * props.space) / 2)
})
// the glyphs are drawn in a frame of font units around the notehead
const FRAME = { left: -120, top: -1000, width: 760, height: 2000 }
</script>

<template>
  <div class="pointer-events-none absolute inset-0 text-accent/45" data-testid="ghost-note">
    <span
      v-for="(ly, i) in ledgers"
      :key="i"
      class="absolute h-px bg-current"
      :style="{
        left: `${x - 0.4 * space}px`,
        top: `${ly - 0.5}px`,
        width: `${2 * space}px`,
      }"
    />
    <svg
      class="absolute fill-current"
      :viewBox="`${FRAME.left} ${FRAME.top} ${FRAME.width} ${FRAME.height}`"
      :style="{
        left: `${x + FRAME.left * k}px`,
        top: `${y + FRAME.top * k}px`,
        width: `${FRAME.width * k}px`,
        height: `${FRAME.height * k}px`,
      }"
      aria-hidden="true"
    >
      <path :d="head" transform="scale(1,-1)" />
      <template v-if="stem">
        <rect
          v-if="down"
          :x="0"
          :y="0"
          :width="STEM.w"
          :height="STEM.h"
        />
        <rect v-else :x="STEM.x" :y="-STEM.h" :width="STEM.w" :height="STEM.h" />
        <template v-if="flag">
          <path v-if="down" :d="flag" :transform="`translate(0, ${STEM.h})`" />
          <path
            v-else
            :d="flag"
            :transform="`translate(${STEM.x}, ${-STEM.h}) scale(1,-1)`"
          />
        </template>
      </template>
      <circle v-if="dotted" :cx="type === 'whole' ? 520 : 440" :cy="step % 2 ? 0 : -125" r="50" />
    </svg>
    <span
      class="absolute flex h-7 -translate-y-full items-center rounded-control border border-hair bg-card px-2.5 text-label font-semibold whitespace-nowrap text-ink shadow-rest"
      :style="{
        left: `${x + 1.6 * space}px`,
        top: `${Math.min(y, top) - 1.6 * space}px`,
      }"
      data-testid="ghost-card"
      >{{ label }}</span
    >
  </div>
</template>
