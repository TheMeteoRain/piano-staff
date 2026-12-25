<script setup lang="ts">
// The stage switch, the Library's first control (FEATURES.md › Organising
// the Library › Stages), as on the web phone: a full-width 40pt track
// holding Learning · Backlog · Done · All with their counts; the chosen
// item is a card with the Rest shadow and an accent count.
import { STAGES, type LibraryStage } from '@piano-staff/core'

defineProps<{ counts: Record<LibraryStage, number> }>()
const stage = defineModel<LibraryStage>({ required: true })

const ITEMS: { value: LibraryStage; label: string }[] = [
  ...STAGES,
  { value: 'all', label: 'All' },
]
const columns = ITEMS.map(() => '*').join(', ')
</script>

<template>
  <GridLayout :columns="columns" class="stages" accessibilityLabel="Stage">
    <GridLayout
      v-for="(item, i) in ITEMS"
      :key="item.value"
      :col="i"
      :class="['stage', { chosen: stage === item.value }]"
      accessible="true"
      accessibilityRole="button"
      :accessibilityLabel="`${item.label} ${counts[item.value]}`"
      :accessibilityState="stage === item.value ? 'selected' : 'unselected'"
      @tap="stage = item.value"
    >
      <StackLayout orientation="horizontal" class="stage-content">
        <Label :text="item.label" class="stage-label" />
        <Label :text="String(counts[item.value])" class="stage-count" />
      </StackLayout>
    </GridLayout>
  </GridLayout>
</template>

<style>
.stages {
  height: 40;
  padding: 3;
  border-radius: 8;
  background-color: var(--track);
}
.stage {
  border-radius: 6;
}
.stage.chosen {
  background-color: var(--card);
  box-shadow: var(--elevation-rest);
}
.stage-content {
  horizontal-align: center;
  vertical-align: center;
}
.stage-label {
  font-family: Figtree-SemiBold;
  font-size: 14;
  color: var(--ink-2);
  vertical-align: center;
}
.stage.chosen .stage-label {
  color: var(--ink);
}
.stage-count {
  margin-left: 6;
  font-family: Figtree-SemiBold;
  font-size: 13;
  color: var(--ink-2);
  vertical-align: center;
}
.stage.chosen .stage-count {
  color: var(--accent);
}
</style>
