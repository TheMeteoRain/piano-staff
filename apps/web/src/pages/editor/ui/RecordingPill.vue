<script setup lang="ts">
// The pill above the input panel while Play it in counts in and records
// (DESIGN.md, Score editor › Play it in; Penpot `Desktop / Editor · play it
// in · recording`): a 48px card, "Recording" in the accent with the measure
// the line is in, the record mark, "Metronome on", and Stop (Space; Esc
// cancels, from the page's keys).
import { Button } from '@/shared/ui/button'
import RecordMark from './RecordMark.vue'

defineProps<{
  /** counting in: nothing is recorded yet */
  counting: boolean
  /** the measure the line is in, as written */
  measure: string
}>()
const emit = defineEmits<{ stop: [] }>()
</script>

<template>
  <div
    role="status"
    class="flex h-12 items-center gap-2.5 rounded-card border border-hair bg-card ps-3.5 pe-1.5 shadow-raised"
    data-testid="recording-pill"
  >
    <p class="text-control whitespace-nowrap text-ink-2">
      <strong class="font-bold text-accent">{{ counting ? 'Count-in' : 'Recording' }}</strong>
      · measure {{ measure }}
    </p>
    <RecordMark :class="!counting && 'animate-pulse'" />
    <span class="text-meta whitespace-nowrap text-ink-2">Metronome on</span>
    <Button kind="ghost" size="sm" label="Stop" data-testid="recording-stop" @press="emit('stop')">
      <kbd
        class="inline-flex h-5 items-center rounded-xs border border-hair-strong bg-thumb px-[5px] font-sans text-tab font-semibold text-ink-2 pointer-coarse:hidden"
        >Space</kbd
      >
    </Button>
  </div>
</template>
