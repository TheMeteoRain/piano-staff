<script setup lang="ts">
// The lead-in measure's countdown (DESIGN.md, Lead-in measure): "Get ready"
// and the beats left of it.
import { computed } from 'vue'
import { leadIn, type PlaybackScore, type PracticeState } from '@piano-staff/core'
import { vTick } from './tick'

const props = defineProps<{ score: PlaybackScore; state: PracticeState }>()
// it starts a moment before its first beat is heard
const beatsLeft = computed(() => {
  const { beats, beatMs } = leadIn(props.score, props.state.positionMs)
  return Math.min(beats, Math.ceil(props.state.leadInMs / beatMs))
})
</script>

<template>
  <p
    class="flex h-11 items-center gap-1.5 rounded-control border border-hair bg-card px-4 text-control font-semibold whitespace-nowrap text-ink shadow-raised"
    role="status"
    data-testid="lead-in"
  >
    Get ready ·
    <span
      v-tick="beatsLeft"
      class="inline-block text-accent tabular-nums"
      data-testid="lead-in-beats"
      >{{ beatsLeft }}</span
    >
  </p>
</template>
