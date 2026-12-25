<script setup lang="ts">
// One flash card on white paper (FEATURES.md › Flash cards). The front shows
// the notation alone; turned over (400ms on its vertical axis) the back
// keeps the notation, smaller, over the answer: a key's major, relative
// minor and accidentals, or a note's name, its place on the staff and a
// small keyboard with its key lit ("Your landmark" under the name when it
// is one of the learner's). The card is a button that turns it either way.
import { computed } from 'vue'
import {
  KEY_SIGNATURES,
  accidentalCount,
  clefOf,
  flashCardMei,
  majorKey,
  staffPlace,
  type DrillId,
} from '@piano-staff/core'
import { DrillStaff } from '@/entities/drill'
import { PianoKeyboard } from '@/shared/ui/piano-keyboard'

const props = defineProps<{
  drill: DrillId
  item: string
  flipped: boolean
  landmark?: boolean
}>()
defineEmits<{ turn: [] }>()

const keys = computed(() => props.drill.startsWith('keys'))
const mei = computed(() => flashCardMei(props.drill, props.item))
const key = computed(() =>
  keys.value ? KEY_SIGNATURES.find((k) => k.key.id === props.item) : undefined,
)
const clef = computed(() => clefOf(props.drill, props.item))
const place = computed(() => staffPlace(props.item, clef.value))
const octave = computed(() => props.item.slice(-1))

const front = computed(() =>
  keys.value
    ? `Key signature with ${accidentalCount(majorKey(props.item))}. Which key is this?`
    : `A note on the ${clef.value} staff. Which note is this?`,
)
const back = computed(() =>
  key.value
    ? `${key.value.major}, relative minor ${key.value.minor}`
    : `${props.item}, the ${place.value}`,
)
</script>

<template>
  <div class="perspective-[1400px]">
    <button
      type="button"
      :aria-label="flipped ? back : front"
      data-testid="flash-card"
      :data-flipped="flipped || undefined"
      :class="[
        'paper relative grid h-[300px] w-full transform-3d transition-transform duration-400 ease-[cubic-bezier(.2,.8,.2,1)] @rail/shell:h-[360px]',
        flipped && 'rotate-y-180',
      ]"
      @click="$emit('turn')"
    >
      <!-- front -->
      <span
        class="absolute inset-0 grid place-items-center rounded-card border border-hair bg-card shadow-raised backface-hidden"
        aria-hidden="true"
      >
        <DrillStaff
          :mei="mei"
          fit="box"
          :class="[
            'flash-staff h-[200px] overflow-hidden',
            keys
              ? 'max-w-[330px] [--staff-space:9px]'
              : 'max-w-[88%] [--staff-space:13px]',
          ]"
        />
      </span>

      <!-- back -->
      <span
        class="absolute inset-0 flex rotate-y-180 flex-col items-center justify-center rounded-card border border-hair bg-card px-6 shadow-raised backface-hidden"
        aria-hidden="true"
      >
        <DrillStaff
          :mei="mei"
          fit="box"
          :class="[
            'flash-staff max-w-[80%] overflow-hidden',
            keys
              ? 'h-[84px] [--staff-space:6px]'
              : 'h-[76px] [--staff-space:7px]',
          ]"
        />
        <template v-if="key">
          <span
            class="mt-5 text-[28px]/[34px] font-bold tracking-[-0.015em] text-ink"
            >{{ key.major }}</span
          >
          <span class="mt-1.5 text-[18px] font-medium text-ink-2">{{
            key.minor
          }}</span>
          <span class="mt-3 text-body text-ink-2">{{ key.accidentals }}</span>
        </template>
        <template v-else>
          <span
            class="mt-3 text-[40px]/[44px] font-bold tracking-[-0.025em] text-ink"
            >{{ item }}</span
          >
          <span class="mt-1.5 text-body text-ink-2 first-letter:uppercase">{{
            place
          }}</span>
          <span
            v-if="landmark"
            class="mt-0.5 text-meta font-semibold text-accent"
            >Your landmark</span
          >
          <PianoKeyboard
            :from="`C${octave}`"
            :to="`B${octave}`"
            readonly
            inert
            :labels="false"
            :keys="{ [item]: 'lit-right' }"
            class="mt-3 h-[52px]! w-[260px]! border-t border-piano-key-edge"
          />
        </template>
      </span>
    </button>
  </div>
</template>

<style scoped>
/* the engraving cropped to its staves, at the card's staff space */
.flash-staff :deep(svg[style*='--spaces']) {
  display: block;
  flex-shrink: 0;
  width: auto;
  max-width: none;
  height: min(calc(var(--spaces) * var(--staff-space)), 100%);
}
</style>
