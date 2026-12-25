<script setup lang="ts">
// Under a drill's answers on the phone: the MIDI keyboard connected now.
import { Icon } from '../icon'

defineProps<{ name: string }>()
</script>

<template>
  <StackLayout
    orientation="horizontal"
    class="keyboard-pill"
    accessible="true"
    :accessibilityLabel="`${name} connected`"
  >
    <Label :text="name" class="keyboard-pill-name" />
    <Label text="connected" class="keyboard-pill-text" />
    <Icon name="piano" :size="14" class="keyboard-pill-glyph" />
  </StackLayout>
</template>

<style>
.keyboard-pill {
  height: 28;
  padding: 0 10;
  border-radius: 8;
  border-width: 1;
  border-color: var(--hair);
  background-color: var(--card);
  horizontal-align: center;
}
.keyboard-pill-name,
.keyboard-pill-text,
.keyboard-pill-glyph {
  vertical-align: center;
}
.keyboard-pill-name {
  font-family: Figtree-SemiBold;
  font-size: 13;
  color: var(--ink);
}
.keyboard-pill-text {
  margin: 0 6;
  font-size: 13;
  color: var(--ink-2);
}
.keyboard-pill-glyph {
  color: var(--accent);
}
</style>
