<script setup lang="ts">
// A choice's insides in a menu row: its icon, the label, and at the end a
// check (on) or a dash (mixed). In a checklist (`boxes`) an 18px checkbox
// leads instead: on with a check, mixed with a dash.
import { Icon } from '@/shared/ui/icon'
import type { Choice } from './types'

defineProps<{ item: Choice; boxes?: boolean }>()
</script>

<template>
  <span
    v-if="boxes && item.checked !== undefined"
    aria-hidden="true"
    :class="[
      'grid size-[18px] shrink-0 place-items-center rounded-xs',
      item.checked
        ? 'bg-accent text-on-accent'
        : 'border-[1.5px] border-hair-strong bg-card',
    ]"
  >
    <Icon
      v-if="item.checked"
      :name="item.checked === 'mixed' ? 'minus' : 'check'"
      :size="14"
    />
  </span>
  <Icon
    v-else-if="item.icon"
    :name="item.icon"
    :size="16"
    class="shrink-0 text-ink-2 group-data-highlighted:text-accent"
  />
  <span class="min-w-0 flex-1 truncate">{{ item.label }}</span>
  <Icon
    v-if="!boxes && item.checked"
    :name="item.checked === 'mixed' ? 'minus' : 'check'"
    :size="16"
    class="shrink-0 text-accent"
  />
</template>
