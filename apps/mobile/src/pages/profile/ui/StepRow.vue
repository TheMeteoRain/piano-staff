<script setup lang="ts">
// One step of First steps: its mark, what to do and how far it is, or what
// has to be done first (`said`: not already by the step above it).
import type { FirstStep } from '@piano-staff/core'
import { Icon } from '@/shared/ui/icon'

const props = defineProps<{ step: FirstStep; said: boolean }>()
const emit = defineEmits<{ go: [] }>()
const count = () => {
  const { now, of, unit } = props.step.count!
  return `${now} of ${of}${unit ? ` ${unit}` : ''}`
}
</script>

<template>
  <GridLayout
    columns="auto, *, auto, auto"
    class="step"
    accessible="true"
    :accessibilityRole="step.done || step.first ? 'none' : 'button'"
    :accessibilityLabel="
      [step.label, step.done ? 'done' : (step.first ?? (step.count && count()))]
        .filter(Boolean)
        .join(', ')
    "
    @tap="!step.done && !step.first && emit('go')"
  >
    <GridLayout
      col="0"
      :class="['step-mark', { done: step.done, later: step.first }]"
    >
      <Icon v-if="step.done" name="check" :size="13" class="step-check" />
    </GridLayout>
    <Label
      col="1"
      :text="step.label"
      textWrap="true"
      :class="['step-label', { quiet: step.done, later: step.first }]"
    />
    <Label
      v-if="!step.done && (step.first ? said : step.count)"
      col="2"
      :text="step.first ?? count()"
      class="steps-meta"
    />
    <Icon
      v-if="!step.done && !step.first"
      col="3"
      name="chevron-right"
      :size="16"
      class="steps-chevron"
    />
  </GridLayout>
</template>

<style>
.step {
  min-height: 44;
  padding: 0 18;
}
.step-mark {
  width: 22;
  height: 22;
  border-radius: 11;
  border-width: 1.5;
  border-color: var(--hair-strong);
  vertical-align: center;
}
.step-mark.done {
  border-width: 0;
  background-color: var(--accent);
}
.step-check {
  color: var(--on-accent);
  horizontal-align: center;
  vertical-align: center;
}
.step-label {
  margin: 6 0 6 12;
  font-family: Figtree-Medium;
  font-size: 15;
  color: var(--ink);
  vertical-align: center;
}
.step-label.quiet {
  color: var(--ink-2);
}
.step-mark.later,
.step-label.later {
  opacity: 0.4;
}
</style>
