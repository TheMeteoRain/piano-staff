<script setup lang="ts">
// The game timer (DESIGN.md, Game timer): a 32pt countdown ring whose indigo
// arc drains as time runs out, with the seconds left in the centre. Once the
// question is answered it freezes with a hair-strong arc and ink-2 number.
import { Arc } from '../arc'

defineProps<{ secondsLeft: number; total: number; frozen?: boolean }>()
</script>

<template>
  <Arc
    :size="32"
    :stroke="3"
    :value="total > 0 ? secondsLeft / total : 0"
    :class="['timer', { 'timer-frozen': frozen }]"
    accessible="true"
    accessibilityRole="progressBar"
    :accessibilityLabel="`${secondsLeft} seconds left`"
  >
    <Label :text="String(secondsLeft)" class="timer-text" />
  </Arc>
</template>

<style>
.timer-text {
  horizontal-align: center;
  vertical-align: center;
  font-family: Figtree-SemiBold;
  font-size: 12;
  color: var(--ink);
}
.timer-frozen .arc-fill {
  border-color: var(--hair-strong);
}
.timer-frozen .timer-text {
  color: var(--ink-2);
}
</style>
