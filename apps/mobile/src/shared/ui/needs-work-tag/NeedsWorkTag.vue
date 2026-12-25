<script setup lang="ts">
// The needs-work tag (DESIGN.md, Staff Thumbnail): ember text with a dot on
// a card fill. With MIDI accuracy (0–1) it reads "Bars 15–18 · 71%"; bars the
// learner marked by hand read "Bars 15–18 · marked".
import { computed } from 'nativescript-vue'

const props = defineProps<{ bars: string; accuracy?: number }>()
const text = computed(
  () =>
    `Bars ${props.bars} · ${props.accuracy === undefined ? 'marked' : `${Math.round(props.accuracy * 100)}%`}`,
)
</script>

<template>
  <StackLayout
    orientation="horizontal"
    class="nw-tag"
    accessible="true"
    :accessibilityLabel="`Needs work: ${text}`"
  >
    <StackLayout class="nw-dot" />
    <Label :text="text" class="nw-text" />
  </StackLayout>
</template>

<style>
.nw-tag {
  padding: 3 8;
  border-radius: 6;
  border-width: 1;
  border-color: var(--warn-soft);
  background-color: var(--card);
  horizontal-align: left;
}
.nw-dot {
  width: 5;
  height: 5;
  margin-right: 6;
  border-radius: 2.5;
  background-color: var(--warn);
  vertical-align: center;
}
.nw-text {
  vertical-align: center;
  font-family: Figtree-SemiBold;
  font-size: 12;
  color: var(--warn);
}
</style>
