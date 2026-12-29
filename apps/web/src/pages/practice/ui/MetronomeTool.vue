<script setup lang="ts">
// The metronome tool: off, or how often it clicks, with the clicks a minute
// at the practice tempo (the clicks always keep to the music).
import { computed } from 'vue'
import {
  metronomeChoices,
  metronomeLine,
  type MarkedBeat,
  type Metronome,
  type Practice,
  type PracticeState,
} from '@piano-staff/core'
import { Button } from '@/shared/ui/button'
import { SegmentedControl } from '@/shared/ui/segmented'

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
const caption = computed(() =>
  metronomeLine(props.state.metronome, props.state.tempo, props.marked),
)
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
      :items="metronomeChoices(marked)"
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
