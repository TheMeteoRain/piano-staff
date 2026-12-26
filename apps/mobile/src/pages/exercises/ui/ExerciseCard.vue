<script setup lang="ts">
// An exercise's card, two to a row: its notation on paper (a sheet's circle
// or lit keys), the name with the last score (ember under 80%), and when
// that was, or what it covers before the first round. The suggested one sits
// on the accent wash and says so. The card is one button.
import { computed } from 'nativescript-vue'
import {
  percent,
  playedLabel,
  type DeckItem,
  type DrillResult,
} from '@piano-staff/core'
import { DrillThumbnail } from '@/entities/drill'
import { usePressed } from '@/shared/lib/pressed'
import { PianoKeyboard } from '@/shared/ui/piano-keyboard'
import CircleTile from './CircleTile.vue'

const props = defineProps<{
  item: DeckItem
  /** the picture's width */
  width: number
  result?: DrillResult
  suggested?: boolean
}>()
const emit = defineEmits<{ open: [] }>()
const { pressed, onTouch } = usePressed()

const lit = Object.fromEntries(
  (props.item.sheet?.tileKeys ?? []).map((k) => [k, 'lit-right' as const]),
)
const line = computed(() =>
  props.suggested
    ? 'Suggested next'
    : props.result
      ? playedLabel(props.result.finishedAt)
      : props.item.line,
)
const spoken = computed(() =>
  [props.item.name, props.result && `${percent(props.result)}%`, line.value]
    .filter(Boolean)
    .join(', '),
)
</script>

<template>
  <StackLayout
    :class="['exercise', { 'exercise-on': suggested || pressed }]"
    accessible="true"
    accessibilityRole="button"
    :accessibilityLabel="spoken"
    @touch="onTouch"
    @tap="emit('open')"
  >
    <DrillThumbnail
      v-if="item.drill"
      :drill="item.drill.id"
      :width="width"
      :height="74"
      class="exercise-staff"
    />
    <GridLayout v-else height="74">
      <PianoKeyboard
        v-if="item.sheet?.tileKeys"
        from="C4"
        to="B4"
        readonly
        :labels="false"
        :keys="lit"
        class="exercise-keys"
      />
      <CircleTile v-else class="exercise-circle" />
    </GridLayout>
    <GridLayout columns="*, auto" class="exercise-head">
      <Label col="0" :text="item.name" textWrap="true" class="exercise-name" />
      <Label
        v-if="result"
        col="1"
        :text="`${percent(result)}%`"
        :class="['exercise-score', { 'exercise-weak': percent(result) < 80 }]"
      />
    </GridLayout>
    <Label
      :text="line"
      textWrap="true"
      :class="['exercise-line', { 'exercise-next': suggested }]"
    />
  </StackLayout>
</template>

<style>
.exercise {
  padding: 8;
  border-radius: var(--rounded-card);
  border-width: 1;
  border-color: var(--hair);
  background-color: var(--card);
  box-shadow: var(--elevation-rest);
}
.exercise-on {
  background-color: var(--accent-soft-solid);
}
.exercise-staff {
  border-width: 0;
}
.exercise-keys {
  height: 58;
  vertical-align: center;
}
.exercise-circle {
  margin: 4 0;
}
.exercise-head {
  margin-top: 6;
}
.exercise-name {
  font-family: Figtree-SemiBold;
  font-size: 16;
  color: var(--ink);
}
.exercise-score {
  margin-left: 8;
  font-family: Figtree-Bold;
  font-size: 14;
  color: var(--ink);
}
.exercise-weak {
  color: var(--warn);
}
.exercise-line {
  margin-top: 2;
  font-size: 13;
  color: var(--ink-2);
}
.exercise-next {
  font-family: Figtree-SemiBold;
  color: var(--accent);
}
</style>
