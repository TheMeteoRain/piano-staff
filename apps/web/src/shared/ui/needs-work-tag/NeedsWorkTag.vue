<script setup lang="ts">
// The needs-work tag: "Measures 15–18 · 71%" when the mark comes from MIDI misses,
// "Measures 15–18 · marked" when the learner marked the measures by hand.
defineProps<{
  bars: string
  /** 0–1, only for marks that come from MIDI playing data */
  accuracy?: number
}>()
</script>

<template>
  <span
    class="inline-flex items-center gap-1.5 rounded-sm border border-warn-soft bg-card px-2 py-[3px] text-label font-semibold whitespace-nowrap text-warn"
  >
    <span class="size-[5px] shrink-0 rounded-full bg-warn" aria-hidden="true" />
    Measures {{ bars }} ·
    {{ accuracy === undefined ? 'marked' : `${Math.round(accuracy * 100)}%` }}
  </span>
</template>
