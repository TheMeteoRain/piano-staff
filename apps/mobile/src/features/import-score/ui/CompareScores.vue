<script setup lang="ts">
// A score imported again, beside the one it would replace (DESIGN.md, Import
// again), in the import's sheet: what can be told about both, then Replace. A
// worse one is refused: the score in the library stays, and the new one can be
// added beside it.
import { computed } from 'nativescript-vue'
import {
  comparisonLine,
  comparisonRows,
  type ScoreComparison,
} from '@piano-staff/core/score-edit'
import { Button } from '@/shared/ui/button'

const props = defineProps<{
  title: string
  comparison: ScoreComparison
  /** the score is being saved */
  saving?: boolean
  /** it couldn't be saved */
  failed?: boolean
}>()
const emit = defineEmits<{
  replace: []
  separate: []
  /** the new one is let go */
  keep: []
}>()
const line = computed(() => comparisonLine(props.comparison))
const rows = computed(() => comparisonRows(props.comparison))
</script>

<template>
  <StackLayout>
    <Label
      :text="comparison.worse ? `${title} was not replaced` : `Replace ${title}?`"
      textWrap="true"
      class="sheet-title"
    />
    <Label :text="line" textWrap="true" class="compare-line" />
    <Label
      v-if="!comparison.worse && comparison.edits"
      text="You have edited this score, and your edits are lost if you replace it."
      textWrap="true"
      class="compare-edits"
    />
    <GridLayout columns="*, auto, 96" class="compare-head">
      <Label col="1" text="In your Library" class="compare-column" />
      <Label col="2" text="New" class="compare-column" />
    </GridLayout>
    <GridLayout
      v-for="row in rows"
      :key="row.label"
      columns="*, auto, 96"
      class="compare-row"
      accessible="true"
      :accessibilityLabel="`${row.label}: ${row.now} in your Library, ${row.next} new`"
    >
      <Label col="0" :text="row.label" class="compare-label" />
      <Label col="1" :text="row.now" class="compare-value" />
      <Label
        col="2"
        :text="row.next"
        :class="[
          'compare-value',
          row.better === true && 'compare-better',
          row.better === false && 'compare-worse',
        ]"
      />
    </GridLayout>
    <Label
      v-if="failed"
      text="It couldn’t be saved. Your score is as it was."
      textWrap="true"
      class="compare-failed"
    />
    <template v-if="comparison.worse">
      <Button label="Done" class="compare-first" @press="emit('keep')" />
      <Button
        kind="ghost"
        label="Add as a separate score"
        class="compare-second"
        @press="emit('separate')"
      />
    </template>
    <template v-else>
      <Button
        label="Replace"
        :loading="saving"
        class="compare-first"
        @press="emit('replace')"
      />
      <Button
        kind="ghost"
        label="Keep the old one"
        class="compare-second"
        @press="emit('keep')"
      />
    </template>
  </StackLayout>
</template>

<style>
.compare-line {
  font-size: 15;
  color: var(--ink-2);
}
.compare-edits {
  margin-top: 8;
  font-family: Figtree-SemiBold;
  font-size: 15;
  color: var(--ink);
}
.compare-head {
  margin-top: 16;
  padding-bottom: 6;
}
.compare-column {
  text-align: right;
  font-family: Figtree-SemiBold;
  font-size: 13;
  color: var(--ink-2);
}
.compare-row {
  padding: 10 0;
  border-top-width: 1;
  border-color: var(--hair);
}
.compare-label {
  font-size: 15;
  color: var(--ink-2);
}
.compare-value {
  text-align: right;
  font-size: 15;
  color: var(--ink);
}
.compare-better {
  font-family: Figtree-Bold;
  color: var(--ok);
}
.compare-worse {
  font-family: Figtree-Bold;
  color: var(--warn);
}
.compare-failed {
  margin-top: 12;
  font-family: Figtree-SemiBold;
  font-size: 15;
  color: var(--warn);
}
.compare-first {
  margin-top: 20;
}
.compare-second {
  margin-top: 10;
}
</style>
