<script setup lang="ts">
// A status pill for a mode that stays on (looping, offline): a small card
// with an icon; `accent` turns it indigo (looping). The slot adds a quiet
// hint after the label ("L stops the loop").
import { Icon, type IconName } from '@/shared/ui/icon'

defineProps<{ label: string; icon?: IconName; accent?: boolean }>()
</script>

<template>
  <span
    role="status"
    :class="[
      'inline-flex h-[30px] shrink-0 items-center gap-1.5 rounded-control border border-hair bg-card px-2.5 text-meta font-semibold whitespace-nowrap shadow-rest',
      accent ? 'text-accent' : 'text-ink-2',
    ]"
  >
    <Icon v-if="icon" :name="icon" :size="14" />
    {{ label }}
    <slot />
  </span>
</template>
