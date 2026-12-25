<script setup lang="ts">
// Mistake pips in the game bar: one per allowed mistake, ember filled once used.
defineProps<{ used: number; total: number }>()
</script>

<template>
  <span
    role="img"
    :aria-label="`${used} of ${total} mistakes used`"
    class="inline-flex shrink-0 items-center gap-1"
  >
    <span
      v-for="i in total"
      :key="i"
      :class="[
        'size-2 rounded-full',
        i <= used ? 'bg-warn' : 'border-[1.5px] border-hair-strong',
      ]"
    />
  </span>
</template>
