<script setup lang="ts">
// The Exercises hub on the phone, as on the web phone: the title and the
// hint line over the deck (ExerciseDeck), which opens on the suggested
// drill (the weakest last result, once there is one) and sits centred
// between the header and the tab bar, in thumb reach. The cards take the
// height left over (up to 520pt), measured when the page lays out, never
// on a swipe; a short screen drops the hint line first. Results load again
// whenever the page shows, so a finished round appears on return.
import { computed, ref } from 'nativescript-vue'
import type { View } from '@nativescript/core'
import { weakestDrill, type DrillId, type DrillResult } from '@piano-staff/core'
import { useAdapters } from '@/shared/adapters'
import { fullScreen } from '@/shared/lib/navigation'
import { ScreenTitle } from '@/shared/ui/screen-title'
import ExerciseDeck from './ExerciseDeck.vue'

const { drillResults } = useAdapters()
const results = ref<DrillResult[]>([])

async function shown() {
  fullScreen.value = false
  results.value = await drillResults.list()
  // the deck opens once, on the drill suggested when it first showed
  start.value ??= weakestDrill(results.value)?.drill ?? ''
}
const start = ref<DrillId | ''>()

// measured on the whole page, so dropping the hint never loops: the title
// (61), the hint (28), the topic button (44 + 12), the row (16 + 44) and
// 16 above and below
const TITLE = 61
const HINT = 28
const AROUND = 148
const MOST = 520
const LEAST = 340
const page = ref(0)
function onLayout(e: { object: View }) {
  const h = e.object.getActualSize().height
  if (h && h !== page.value) page.value = h
}
const compact = computed(() => page.value - TITLE - HINT - AROUND < 420)
const cardHeight = computed(() =>
  Math.max(
    LEAST,
    Math.min(MOST, page.value - TITLE - (compact.value ? 0 : HINT) - AROUND),
  ),
)
</script>

<template>
  <Page actionBarHidden="true" @navigatedTo="shown">
    <GridLayout rows="auto, *" @layoutChanged="onLayout">
      <StackLayout row="0" class="exercises-header">
        <ScreenTitle text="Exercises" />
        <Label
          v-if="!compact"
          text="Swipe sideways for drills, up or down for topics"
          textWrap="true"
          class="exercises-hint"
        />
      </StackLayout>
      <GridLayout row="1">
        <ExerciseDeck
          v-if="start !== undefined && page"
          :results="results"
          :start="start || undefined"
          :cardHeight="cardHeight"
          verticalAlignment="center"
        />
      </GridLayout>
    </GridLayout>
  </Page>
</template>

<style>
.exercises-header {
  padding: 16 16 0 16;
}
.exercises-hint {
  margin-top: 8;
  font-size: 14;
  color: var(--ink-2);
}
</style>
