<script setup lang="ts">
// The progress ring (DESIGN.md, Progress Ring): track ring filled clockwise
// in the accent around a card centre. Card 34pt, row 20pt, result 76pt with
// the percentage inside. A learned piece shows a full ring with a check.
import { computed } from 'nativescript-vue'
import { Arc } from '../arc'
import { Icon } from '../icon'

const props = defineProps<{
  value: number
  size: 'card' | 'row' | 'result'
  learned?: boolean
}>()
const SIZES = {
  card: [34, 3, 16],
  row: [20, 2.5, 10],
  result: [76, 6, 30],
} as const
const dims = computed(() => SIZES[props.size])
const percent = computed(() => `${Math.round(props.value * 100)}%`)
</script>

<template>
  <Arc
    :size="dims[0]"
    :stroke="dims[1]"
    :value="learned ? 1 : value"
    :class="['ring', `ring-${size}`]"
    accessible="true"
    accessibilityRole="progressBar"
    :accessibilityLabel="learned ? 'Learned' : percent"
  >
    <Icon v-if="learned" name="check" :size="dims[2]" class="ring-check" />
    <Label v-else-if="size === 'result'" :text="percent" class="ring-percent" />
  </Arc>
</template>

<style>
.ring .arc-track {
  background-color: var(--card);
}
.ring-check {
  horizontal-align: center;
  vertical-align: center;
  color: var(--accent);
}
.ring-percent {
  horizontal-align: center;
  vertical-align: center;
  font-family: Figtree-Bold;
  font-size: 18;
  color: var(--ink);
}
</style>
