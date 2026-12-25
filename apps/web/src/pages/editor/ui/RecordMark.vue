<script setup lang="ts">
// Play it in's mark: a ring round a dot, in the accent (Penpot `icon /
// rec`).
defineProps<{ size?: number }>()
</script>

<template>
  <svg
    :width="size ?? 18"
    :height="size ?? 18"
    viewBox="0 0 18 18"
    aria-hidden="true"
    class="shrink-0 text-accent"
  >
    <circle cx="9" cy="9" r="6" fill="none" stroke="currentColor" stroke-width="1.5" />
    <circle cx="9" cy="9" r="3.5" fill="currentColor" />
  </svg>
</template>
