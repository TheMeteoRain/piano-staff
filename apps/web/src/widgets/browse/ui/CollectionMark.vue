<script setup lang="ts">
// The collection mark beside a piece's title in a list (FEATURES.md ›
// Organising the Library › Collections › Collection indicator, A): a
// bookmark outline and how many collections hold the piece, both ink-2.
// It has no tooltip, as a piece can be in many; screen readers get their
// names ("In 2 collections: A and B").
import { computed } from 'vue'
import { collectionMark } from '@piano-staff/core'
import { Icon } from '@/shared/ui/icon'

const props = defineProps<{ names: string[]; size: number }>()
const mark = computed(() => collectionMark(props.names))
</script>

<template>
  <span
    data-testid="collection-mark"
    class="flex shrink-0 items-center gap-1 pt-0.5 text-meta font-semibold text-ink-2"
  >
    <Icon name="bookmark" :size="size" />
    <span aria-hidden="true">{{ names.length }}</span>
    <span class="sr-only">, {{ mark.label }}</span>
  </span>
</template>
