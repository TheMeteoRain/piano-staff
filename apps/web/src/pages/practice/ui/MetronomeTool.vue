<script setup lang="ts">
// The metronome tool: off, or how often it clicks, with the clicks a minute
// at the practice tempo (the clicks always keep to the music).
import { computed } from 'vue'
import type {
  MarkedBeat,
  Metronome,
  Practice,
  PracticeState,
} from '@piano-staff/core'
import { Button } from '@/shared/ui/button'
import { SegmentedControl } from '@/shared/ui/segmented'
import { CLICKS } from './clicks'

const props = defineProps<{
  session: Practice
  state: PracticeState
  marked?: MarkedBeat
  sheet?: boolean
}>()
const emit = defineEmits<{ done: [] }>()

const clicks = computed({
  get: () => props.state.metronome,
  set: (value: string) => props.session.setMetronome(value as Metronome),
})
const caption = computed(() => {
  const { metronome, tempo } = props.state
  if (metronome === 'off') return 'Pick how often it clicks'
  if (metronome === 'measure') return 'Clicks on the first beat of each measure'
  if (!props.marked) return 'Clicks in time with the music'
  // a beat is a quarter note, whatever the score counts its tempo in
  const beats = props.marked.bpm * props.marked.quarters * tempo
  const rate = { two: 0.5, beat: 1, half: 2 }[metronome]
  return `${Math.round(beats * rate)} clicks a minute`
})
</script>

<template>
  <div class="flex flex-col">
    <p
      :class="
        sheet ? 'text-[20px] leading-tight font-bold' : 'text-control font-bold'
      "
    >
      Metronome
    </p>
    <SegmentedControl
      v-model="clicks"
      :items="CLICKS"
      aria-label="Metronome clicks"
      fill
      class="mt-3"
    />
    <p
      :class="['mt-2 text-ink-2', sheet ? 'text-body' : 'text-meta']"
      data-testid="metronome-caption"
    >
      {{ caption }}
    </p>
    <Button
      v-if="sheet"
      kind="ghost"
      size="touch"
      label="Done"
      class="mt-4 self-end"
      @press="emit('done')"
    />
  </div>
</template>
