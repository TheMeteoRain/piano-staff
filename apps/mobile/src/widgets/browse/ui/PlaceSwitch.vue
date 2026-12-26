<script setup lang="ts">
// The page title of the Library and of Shared, each the way to the other.
import { Screen } from '@nativescript/core'

defineProps<{ place: 'library' | 'shared' }>()
const emit = defineEmits<{ go: [] }>()
const PLACES = [
  { place: 'library', name: 'Library' },
  { place: 'shared', name: 'Shared' },
] as const
// both fit beside the header's buttons on a narrow phone
const SIZE = Screen.mainScreen.widthDIPs < 400 ? 23 : 26
</script>

<template>
  <StackLayout orientation="horizontal">
    <Label
      v-for="p in PLACES"
      :key="p.place"
      :text="p.name"
      :class="['place', { on: p.place === place }]"
      :fontSize="SIZE"
      :accessibilityRole="p.place === place ? 'header' : 'button'"
      @tap="p.place !== place && emit('go')"
    />
  </StackLayout>
</template>

<style>
.place {
  height: 44;
  margin-right: 14;
  vertical-align: center;
  font-family: Figtree-Bold;
  letter-spacing: -0.025;
  color: var(--ink-2);
}
.place.on {
  color: var(--ink);
}
</style>
