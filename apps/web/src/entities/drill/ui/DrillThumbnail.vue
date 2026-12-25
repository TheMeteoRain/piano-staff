<script setup lang="ts">
// A drill's staff thumbnail on white paper: the staff its card shows on the
// Exercises screen (fewer notes when `compact`), or one item (a missed note,
// key or chord) on results.
import { computed } from 'vue'
import { drillCardMei, itemMei, type DrillId } from '@piano-staff/core'
import { StaffThumbnail } from '@/shared/ui/staff-thumbnail'
import DrillStaff from './DrillStaff.vue'

const props = defineProps<{
  drill: DrillId
  item?: string
  compact?: boolean
}>()
const mei = computed(() =>
  props.item
    ? itemMei(props.drill, props.item)
    : drillCardMei(props.drill, { notes: props.compact ? 4 : 7 }),
)
</script>

<template>
  <StaffThumbnail class="paper" aria-hidden="true">
    <DrillStaff
      :mei="mei"
      fit="box"
      class="h-full px-2.5 py-1 mask-r-from-[calc(100%-2rem)]"
    />
  </StaffThumbnail>
</template>
