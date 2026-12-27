<script setup lang="ts">
// Above a list of scores: the way to its filters and its order, and how it
// shows them.
import type { BrowseLook } from '@piano-staff/core'
import { Icon } from '@/shared/ui/icon'
import { SegmentedControl } from '@/shared/ui/segmented'
import { LOOKS } from '../model/looks'

defineProps<{
  /** how many filters are on */
  filters: number
  /** the order it is in: "Title" */
  sort: string
}>()
const emit = defineEmits<{ filters: []; sort: [] }>()
const look = defineModel<BrowseLook>({ required: true })
</script>

<template>
  <GridLayout columns="auto, *, auto">
    <GridLayout
      columns="auto, auto"
      :class="['tools-filters', { on: filters }]"
      accessible="true"
      accessibilityRole="button"
      :accessibilityLabel="filters ? `Filters, ${filters} on` : 'Filters'"
      @tap="emit('filters')"
    >
      <Icon name="sliders-horizontal" :size="16" class="tools-filters-text" />
      <Label
        col="1"
        :text="filters ? `Filters ${filters}` : 'Filters'"
        class="tools-filters-text tools-filters-label"
      />
    </GridLayout>
    <GridLayout
      col="1"
      columns="*, auto"
      class="tools-sort"
      accessible="true"
      accessibilityRole="button"
      :accessibilityLabel="`Sort by, ${sort}`"
      @tap="emit('sort')"
    >
      <Label :text="sort" class="tools-sort-label" />
      <Icon col="1" name="chevron-down" :size="14" class="tools-sort-glyph" />
    </GridLayout>
    <SegmentedControl
      v-model="look"
      col="2"
      :items="LOOKS"
      icons-only
      accessibilityLabel="Show as"
    />
  </GridLayout>
</template>

<style>
.tools-filters {
  height: 44;
  padding: 0 12;
  border-radius: 8;
  border-width: 1;
  border-color: var(--hair);
  background-color: var(--card);
}
.tools-filters.on {
  background-color: var(--accent-soft-solid);
}
.tools-filters-text {
  vertical-align: center;
  color: var(--ink);
}
.tools-filters.on .tools-filters-text {
  color: var(--accent);
}
.tools-filters-label {
  margin-left: 6;
  font-family: Figtree-SemiBold;
  font-size: 14;
}
.tools-sort {
  height: 44;
  margin: 0 8;
}
/* on a narrow phone it shortens, so the switch stays whole */
.tools-sort-label {
  text-align: right;
  white-space: nowrap;
  text-overflow: ellipsis;
  vertical-align: center;
  font-family: Figtree-SemiBold;
  font-size: 13;
  color: var(--ink);
}
.tools-sort-glyph {
  margin-left: 4;
  vertical-align: center;
  color: var(--ink-2);
}
</style>
