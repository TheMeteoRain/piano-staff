<script setup lang="ts">
// A stepper (DESIGN.md, Inputs): a hairline group with − and + and the value
// between hairlines; − at the minimum and + at the maximum are off (40%).
// Phone buttons are 44pt.
import { computed } from 'nativescript-vue'
import { Icon } from '../icon'

const props = defineProps<{
  modelValue: number
  min: number
  max: number
  step: number
  format?: (n: number) => string
}>()
const emit = defineEmits<{ 'update:modelValue': [value: number] }>()

const atMin = computed(() => props.modelValue <= props.min)
const atMax = computed(() => props.modelValue >= props.max)
const text = computed(() =>
  props.format ? props.format(props.modelValue) : String(props.modelValue),
)

function change(by: number) {
  const next = Math.min(props.max, Math.max(props.min, props.modelValue + by))
  if (next !== props.modelValue) emit('update:modelValue', next)
}
</script>

<template>
  <GridLayout
    columns="44, auto, 44"
    class="stepper"
    accessibilityRole="adjustable"
  >
    <GridLayout
      col="0"
      :class="['stepper-btn', { 'stepper-off': atMin }]"
      :isEnabled="!atMin"
      accessible="true"
      accessibilityRole="button"
      accessibilityLabel="Decrease"
      @tap="change(-step)"
    >
      <Icon name="minus" :size="18" class="stepper-glyph" />
    </GridLayout>
    <GridLayout col="1" class="stepper-value">
      <Label :text="text" class="stepper-text" />
    </GridLayout>
    <GridLayout
      col="2"
      :class="['stepper-btn', { 'stepper-off': atMax }]"
      :isEnabled="!atMax"
      accessible="true"
      accessibilityRole="button"
      accessibilityLabel="Increase"
      @tap="change(step)"
    >
      <Icon name="plus" :size="18" class="stepper-glyph" />
    </GridLayout>
  </GridLayout>
</template>

<style>
.stepper {
  height: 44;
  border-radius: 8;
  border-width: 1;
  border-color: var(--hair);
  background-color: var(--card);
  horizontal-align: left;
}
.stepper-glyph {
  horizontal-align: center;
  vertical-align: center;
  color: var(--ink);
}
.stepper-off {
  opacity: 0.4;
}
.stepper-value {
  min-width: 52;
  padding: 0 12;
  border-left-width: 1;
  border-right-width: 1;
  border-color: var(--hair);
}
.stepper-text {
  horizontal-align: center;
  vertical-align: center;
  font-family: Figtree-SemiBold;
  font-size: 14;
  color: var(--ink);
}
</style>
