<script setup lang="ts">
// The wait mode pill, as on web: an indigo dot, "Wait mode" and the keys
// playback waits for ("Play D♭5 and F5 together to go on").
import { waitLabel, type WaitStop } from '@piano-staff/core'

defineProps<{ stop: WaitStop }>()
</script>

<template>
  <StackLayout
    orientation="horizontal"
    class="wait-pill"
    accessible="true"
    accessibilityLiveRegion="1"
    :accessibilityLabel="`Wait mode. ${waitLabel(stop.names)}`"
    testID="wait-pill"
  >
    <StackLayout class="wait-pill-dot" />
    <Label text="Wait mode" class="wait-pill-name" />
    <Label :text="waitLabel(stop.names)" class="wait-pill-keys" />
  </StackLayout>
</template>

<style>
.wait-pill {
  height: 32;
  padding: 0 12;
  border-radius: 8;
  border-width: 1;
  border-color: var(--hair);
  background-color: var(--card);
  box-shadow: var(--elevation-raised);
  horizontal-align: center;
}
.wait-pill-dot {
  width: 8;
  height: 8;
  border-radius: 4;
  background-color: var(--accent);
  vertical-align: center;
}
.wait-pill-name {
  margin-left: 8;
  font-family: Figtree-Bold;
  font-size: 14;
  color: var(--ink);
  vertical-align: center;
}
.wait-pill-keys {
  margin-left: 8;
  font-size: 14;
  color: var(--ink-2);
  vertical-align: center;
}
</style>
