<script setup lang="ts">
// The lead-in measure's countdown, as on web: "Get ready" and the beats left
// of it, each new count rising in over 180 ms.
import { computed } from 'nativescript-vue'
import { CoreTypes, type EventData, type View } from '@nativescript/core'
import {
  leadIn,
  type PlaybackScore,
  type PracticeState,
} from '@piano-staff/core'

const props = defineProps<{ score: PlaybackScore; state: PracticeState }>()
// it starts a moment before its first beat is heard
const beatsLeft = computed(() => {
  const { beats, beatMs } = leadIn(props.score, props.state.positionMs)
  return Math.min(beats, Math.ceil(props.state.leadInMs / beatMs))
})
function tickIn(e: EventData) {
  const view = e.object as View
  view.opacity = 0
  view.translateY = 6
  void view
    .animate({
      opacity: 1,
      translate: { x: 0, y: 0 },
      duration: 180,
      curve: CoreTypes.AnimationCurve.cubicBezier(0.2, 0.8, 0.2, 1),
    })
    .catch(() => {})
}
</script>

<template>
  <GridLayout
    columns="auto, auto"
    class="lead-in"
    accessible="true"
    accessibilityLiveRegion="1"
    :accessibilityLabel="`Get ready · ${beatsLeft}`"
    testID="lead-in"
  >
    <Label col="0" text="Get ready · " class="lead-in-text" />
    <Label
      :key="beatsLeft"
      col="1"
      :text="String(beatsLeft)"
      class="lead-in-text lead-in-beats"
      @loaded="tickIn"
    />
  </GridLayout>
</template>

<style>
.lead-in {
  height: 44;
  padding: 0 16;
  border-radius: 8;
  border-width: 1;
  border-color: var(--hair);
  background-color: var(--card);
  box-shadow: var(--elevation-raised);
  horizontal-align: center;
}
.lead-in-small {
  height: 32;
  padding: 0 12;
}
.lead-in-text {
  vertical-align: center;
  font-family: Figtree-SemiBold;
  font-size: 15;
  color: var(--ink);
}
.lead-in-beats {
  color: var(--accent);
}
</style>
