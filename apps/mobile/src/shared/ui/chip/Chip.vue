<script setup lang="ts">
// A filter chip (DESIGN.md, Chips), phone treatment: 36pt, a hairline and a
// half-transparent card fill so it reads over the light field; selected takes
// the card fill, ink text and its count in the accent.
import { usePressed } from '../../lib/pressed'

defineProps<{ label: string; count?: number; selected?: boolean }>()
const emit = defineEmits<{ press: [] }>()
const { pressed, onTouch } = usePressed()
</script>

<template>
  <StackLayout
    orientation="horizontal"
    :class="['chip', { 'chip-selected': selected, 'chip-pressed': pressed }]"
    accessible="true"
    accessibilityRole="button"
    :accessibilityLabel="count === undefined ? label : `${label}, ${count}`"
    :accessibilityState="selected ? 'selected' : 'unselected'"
    @tap="emit('press')"
    @touch="onTouch"
  >
    <Label :text="label" class="chip-label" />
    <Label
      v-if="count !== undefined"
      :text="String(count)"
      class="chip-count"
    />
  </StackLayout>
</template>

<style>
.chip {
  height: 36;
  padding: 0 12;
  border-radius: 8;
  border-width: 1;
  border-color: var(--hair);
  background-color: var(--card-50);
}
.chip-label,
.chip-count {
  vertical-align: center;
  font-family: Figtree-Medium;
  font-size: 14;
  color: var(--ink-2);
}
.chip-count {
  margin-left: 6;
  font-size: 13;
}
.chip-selected {
  background-color: var(--card);
}
.chip-selected .chip-label {
  color: var(--ink);
}
.chip-selected .chip-count {
  font-family: Figtree-SemiBold;
  color: var(--accent);
}
.chip-pressed {
  background-color: var(--thumb);
  border-color: var(--hair-strong);
}
</style>
