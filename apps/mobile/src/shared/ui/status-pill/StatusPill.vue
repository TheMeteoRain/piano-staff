<script setup lang="ts">
// A status pill (DESIGN.md, Screen-state patterns): a mode that stays on,
// such as looping or offline. A small card pill with an icon; `accent` gives
// it indigo text (looping).
import { Icon, type IconName } from '../icon'

defineProps<{ label: string; icon?: IconName; accent?: boolean }>()
</script>

<template>
  <StackLayout
    orientation="horizontal"
    :class="['status-pill', { 'status-pill-accent': accent }]"
    accessible="true"
    :accessibilityLabel="label"
  >
    <Icon v-if="icon" :name="icon" :size="14" class="status-pill-glyph" />
    <Label :text="label" class="status-pill-label" />
  </StackLayout>
</template>

<style>
.status-pill {
  height: 32;
  padding: 0 12;
  border-radius: 16;
  border-width: 1;
  border-color: var(--hair);
  background-color: var(--card);
  box-shadow: var(--elevation-rest);
  horizontal-align: left;
}
.status-pill-glyph,
.status-pill-label {
  vertical-align: center;
  color: var(--ink-2);
}
.status-pill-glyph {
  margin-right: 6;
}
.status-pill-label {
  font-family: Figtree-SemiBold;
  font-size: 13;
  color: var(--ink);
}
.status-pill-accent .status-pill-glyph,
.status-pill-accent .status-pill-label {
  color: var(--accent);
}
</style>
