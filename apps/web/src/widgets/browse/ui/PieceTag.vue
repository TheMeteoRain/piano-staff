<script setup lang="ts">
// A small solid tag on a piece: how hard it is on lilac, or who can see it,
// Public (taken from Shared) on the accent and Private (the learner's own) on
// mint.
defineProps<{ tag: string }>()

const GROUND: Record<string, string> = {
  Public: 'bg-accent text-on-accent',
  Private: 'bg-tag-private text-on-tag-private',
}
</script>

<template>
  <span
    aria-hidden="true"
    :class="[
      'shrink-0 rounded-xs px-1.5 py-0.5 text-tab leading-none font-semibold whitespace-nowrap',
      GROUND[tag] ?? 'bg-tag-level text-on-tag-level',
    ]"
    >{{ tag }}</span
  >
</template>
