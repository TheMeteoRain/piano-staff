<script setup lang="ts">
// A 20pt checkbox drawn for a row that is itself the control (a piece while
// choosing): accent with a check when on, a card with a strong hairline
// when off. It takes no taps and is hidden from screen readers.
import { Icon } from '../icon'

defineProps<{ checked: boolean }>()
</script>

<template>
  <GridLayout
    :class="['checkbox', { on: checked }]"
    isUserInteractionEnabled="false"
    accessibilityHidden="true"
  >
    <Icon v-if="checked" name="check" :size="14" class="checkbox-glyph" />
  </GridLayout>
</template>

<style>
.checkbox {
  width: 20;
  height: 20;
  border-radius: 5;
  border-width: 1.5;
  border-color: var(--hair-strong);
  background-color: var(--card);
}
.checkbox.on {
  border-width: 0;
  background-color: var(--accent);
}
.checkbox-glyph {
  horizontal-align: center;
  vertical-align: center;
  color: var(--on-accent);
}
</style>
