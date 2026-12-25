<script setup lang="ts">
// A filter chip. 32px tall with a pointer; on touch input it is 36px and,
// unselected, gets a hairline and a half-transparent card fill so it reads
// over the light field. An optional icon leads the label; the count turns
// indigo when selected.
import { Icon, type IconName } from '@/shared/ui/icon'

defineProps<{
  label: string
  count?: number
  selected?: boolean
  icon?: IconName
}>()
</script>

<template>
  <button
    type="button"
    :aria-pressed="selected"
    class="group inline-flex h-8 shrink-0 items-center gap-1.5 rounded-control border border-transparent px-3 text-control font-medium whitespace-nowrap text-ink-2 transition-[color,background-color,border-color] duration-150 disabled:opacity-40 pointer-coarse:h-9 pointer-coarse:border-hair pointer-coarse:bg-card-50 pointer-coarse:text-body enabled:pointer-fine:hover:bg-accent-soft enabled:pointer-fine:hover:text-ink enabled:active:bg-accent-soft enabled:active:text-ink aria-pressed:border-hair aria-pressed:bg-card aria-pressed:text-ink enabled:aria-pressed:pointer-fine:hover:bg-card"
  >
    <Icon v-if="icon" :name="icon" :size="14" />{{ label }}
    <span
      v-if="count !== undefined"
      class="text-label font-medium group-aria-pressed:font-semibold group-aria-pressed:text-accent pointer-coarse:text-meta"
      >{{ count }}</span
    >
  </button>
</template>
