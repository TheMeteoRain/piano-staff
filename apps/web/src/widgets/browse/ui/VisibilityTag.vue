<script setup lang="ts">
// Who can see a piece in the Library, as a small solid tag: Public (taken from
// Shared) on the accent, Private (the learner's own) on mint.
import type { Visibility } from '@piano-staff/core'

defineProps<{ tag: Visibility }>()
</script>

<template>
  <span
    aria-hidden="true"
    :class="[
      'shrink-0 rounded-xs px-1.5 py-0.5 text-tab leading-none font-semibold whitespace-nowrap',
      tag === 'Public' ? 'bg-accent text-on-accent' : 'bg-tag-private text-on-tag-private',
    ]"
    >{{ tag }}</span
  >
</template>
