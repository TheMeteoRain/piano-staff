<script setup lang="ts">
// The page title of the Library and of Shared, each the way to the other.
import { RouterLink } from 'vue-router'

defineProps<{ place: 'library' | 'shared' }>()
const PLACES = [
  { place: 'library', to: '/', name: 'Library' },
  { place: 'shared', to: '/shared', name: 'Shared' },
] as const
</script>

<template>
  <nav aria-label="Library or Shared" class="flex gap-3.5 text-[clamp(20px,6.4vw,26px)] leading-[38px] font-bold tracking-[-0.025em] @rail/shell:gap-[18px] @rail/shell:text-display">
    <component
      :is="p.place === place ? 'h1' : RouterLink"
      v-for="p in PLACES"
      :key="p.place"
      :to="p.place === place ? undefined : p.to"
      :class="
        p.place === place
          ? 'text-ink'
          : 'rounded-xs text-ink-2 transition-colors duration-150 pointer-fine:hover:text-ink'
      "
      >{{ p.name }}</component
    >
  </nav>
</template>
