<script setup lang="ts">
// How far the sheet goes from middle C, in notes: a button with the range,
// which opens a slider with the first and last note over its ends. On the grand staff middle C is in the
// middle and moving either end moves the other as far. The treble and the
// bass staff begin at middle C, so only their far end moves.
import { computed, ref } from 'vue'
import { SliderRange, SliderRoot, SliderThumb, SliderTrack } from 'reka-ui'
import { PREFERENCE_RANGES } from '@piano-staff/core'
import { PopoverSheet } from '@/shared/ui/bottom-sheet'
import LookButton from './LookButton.vue'

const props = defineProps<{
  /** the sheet's first and last note */
  first: string
  last: string
  /** both ends move */
  both: boolean
}>()
const reach = defineModel<number>({ required: true })

const open = ref(false)
const { min, max } = PREFERENCE_RANGES.notesSheetReach
const ends = computed(() =>
  props.both ? [max - reach.value, max + reach.value] : [reach.value],
)
// the end that moves, kept through a drag: past the middle the slider would
// go on with the other end
let moving: 'first' | 'last' | undefined
function move(values: number[] = []) {
  const at = values.find((v) => !ends.value.includes(v))
  if (at === undefined) return
  moving ??= props.both && at === values[0] ? 'first' : 'last'
  const next = moving === 'first' ? max - at : props.both ? at - max : at
  reach.value = Math.min(max, Math.max(min, next))
}
</script>

<template>
  <PopoverSheet v-model:open="open" title="Range">
    <template #trigger>
      <LookButton
        label="Range"
        :value="`${first} to ${last}`"
        :changed="reach !== max"
      />
    </template>
    <div class="relative px-1.5 pb-1">
    <SliderRoot
      :model-value="ends"
      :min="0"
      :max="both ? 2 * max : max"
      class="relative flex h-10 touch-none items-end select-none pointer-coarse:h-11"
      @pointerdown.capture="moving = undefined"
      @keydown.capture="moving = undefined"
      @update:model-value="move"
    >
      <SliderTrack class="relative mb-[7px] h-1 flex-1 rounded-full bg-track">
        <SliderRange class="absolute h-full rounded-full bg-accent" />
      </SliderTrack>
      <SliderThumb
        v-for="(end, i) in ends"
        :key="i"
        :aria-label="both && !i ? 'First note' : 'Last note'"
        :aria-valuetext="both && !i ? first : last"
        class="relative block size-[18px] rounded-full border border-hair-strong bg-card shadow-rest after:absolute after:-inset-x-2 after:-top-5 after:-bottom-2"
      >
        <span
          aria-hidden="true"
          class="absolute bottom-full left-1/2 mb-1 -translate-x-1/2 text-tab font-semibold text-ink"
          >{{ both && !i ? first : last }}</span
        >
      </SliderThumb>
    </SliderRoot>
    <span
      v-if="!both"
      aria-hidden="true"
      class="absolute bottom-[26px] left-1.5 text-tab font-semibold text-ink"
      >{{ first }}</span
    >
    </div>
  </PopoverSheet>
</template>
