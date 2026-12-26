<script setup lang="ts">
// Noteheads that hold their letter, drawn over a Notes on the staff engraving
// in place of its own heads: each fits between two lines.
import type { NoteLook } from '@piano-staff/core'

export interface LetteredNote {
  note: string
  /** the head's middle, in px */
  x: number
  y: number
  landmark: boolean
  /** the stem goes up */
  up: boolean
  /** shows its letter */
  named: boolean
}
defineProps<{
  notes: LetteredNote[]
  look: NoteLook
  /** px to a staff space */
  space: number
}>()
</script>

<template>
  <svg
    aria-hidden="true"
    class="pointer-events-none absolute inset-0 size-full"
  >
    <g
      v-for="n in notes"
      :key="n.note"
      :transform="`translate(${n.x} ${n.y}) scale(${space / 14.5})`"
      :class="n.landmark ? 'text-accent' : 'text-note'"
    >
      <path
        v-if="look === 'quarter'"
        :d="n.up ? 'M9 -2V-44' : 'M-9 2V44'"
        stroke="currentColor"
        stroke-width="1.4"
      />
      <ellipse
        rx="9.2"
        ry="6.2"
        transform="rotate(-16)"
        stroke="currentColor"
        stroke-width="1.6"
        :class="look === 'quarter' || n.landmark ? 'fill-current' : 'fill-thumb'"
      />
      <text
        v-if="n.named"
        text-anchor="middle"
        dominant-baseline="central"
        :class="[
          'text-[10.5px] font-bold',
          n.landmark
            ? 'fill-on-accent'
            : look === 'quarter'
              ? 'fill-thumb'
              : 'fill-current',
        ]"
        v-text="n.note[0]"
      />
    </g>
  </svg>
</template>
