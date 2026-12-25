<script setup lang="ts">
// The wait mode pill (Overlay pill): an indigo dot, "Wait mode" and the
// keys playback waits for ("Play D♭5 and F5 together to go on").
import { waitLabel, type WaitStop } from '@piano-staff/core'

defineProps<{ stop: WaitStop }>()
</script>

<template>
  <p
    class="flex h-8 max-w-full items-center gap-2 rounded-control border border-hair bg-card px-3 text-control whitespace-nowrap shadow-raised"
    role="status"
    data-testid="wait-pill"
    :data-at="stop.timeMs"
  >
    <span class="size-2 shrink-0 rounded-full bg-accent" />
    <span class="font-bold text-ink">Wait mode</span>
    <span class="truncate text-ink-2">{{ waitLabel(stop.names) }}</span>
  </p>
</template>
