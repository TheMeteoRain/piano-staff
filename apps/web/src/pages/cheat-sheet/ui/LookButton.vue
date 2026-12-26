<script setup lang="ts">
// The button of one setting of how the sheet looks, like the browse filters':
// its name and what is chosen, in the accent when that isn't the usual choice.
import { Icon } from '@/shared/ui/icon'

defineProps<{ label: string; value: string; changed: boolean }>()
</script>

<template>
  <button
    type="button"
    :aria-label="`${label}: ${value}`"
    :class="[
      'inline-flex h-9 shrink-0 items-center gap-1.5 rounded-control border px-3 text-control font-semibold whitespace-nowrap transition-colors duration-150 disabled:opacity-40 pointer-coarse:h-11',
      changed
        ? 'border-transparent bg-accent-soft-solid text-accent'
        : 'border-hair bg-card text-ink enabled:pointer-fine:hover:border-hair-strong enabled:pointer-fine:hover:bg-card-hover',
    ]"
  >
    {{ label }} · {{ value }}
    <Icon name="chevron-down" :size="15" />
  </button>
</template>
