<script setup lang="ts">
// The open tool's panel, the same in the popover and the phone's sheet.
import type {
  LoopBars,
  MarkedBeat,
  Practice,
  PracticeState,
} from '@piano-staff/core'
import HandsTool from './HandsTool.vue'
import LoopTool from './LoopTool.vue'
import MetronomeTool from './MetronomeTool.vue'
import TempoTool from './TempoTool.vue'
import type { Tool } from './PlayerBar.vue'

defineProps<{
  tool: Tool
  session: Practice
  state: PracticeState
  draft: LoopBars
  marked?: MarkedBeat
  waitOffered?: boolean
  /** the browser refused MIDI access */
  midiRefused?: boolean
  hasHands: boolean
  staves: number
  sheet?: boolean
}>()
const emit = defineEmits<{ draft: [bars: LoopBars]; done: [] }>()
</script>

<template>
  <LoopTool
    v-if="tool === 'loop'"
    :sheet="sheet"
    :session="session"
    :state="state"
    :draft="draft"
    :bpm="sheet && marked ? Math.round(marked.bpm * state.tempo) : undefined"
    @draft="emit('draft', $event)"
    @done="emit('done')"
  />
  <TempoTool
    v-else-if="tool === 'tempo'"
    :session="session"
    :state="state"
    :marked="marked"
    :class="sheet && 'pb-2'"
  />
  <MetronomeTool
    v-else-if="tool === 'metronome'"
    :sheet="sheet"
    :session="session"
    :state="state"
    :marked="marked"
    @done="emit('done')"
  />
  <HandsTool
    v-else-if="tool === 'hands'"
    :sheet="sheet"
    :session="session"
    :state="state"
    :wait-offered="waitOffered"
    :midi-refused="midiRefused"
    :has-hands="hasHands"
    :staves="staves"
    @done="emit('done')"
  />
</template>
