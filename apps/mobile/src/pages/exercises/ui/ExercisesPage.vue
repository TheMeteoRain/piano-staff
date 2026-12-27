<script setup lang="ts">
// The Exercises hub on the phone, as on the web phone: a section for each
// subject with a card for each drill or sheet, two to a row. The weakest
// last result, once there is one, is suggested next. A card offers its modes
// (TopicSheet), or starts its only one; a sheet's card opens it. Results
// load again whenever the page shows, so a finished round appears on return.
import { computed, ref, watch } from 'nativescript-vue'
import type { View } from '@nativescript/core'
import {
  DECK_TOPICS,
  lastResult,
  modesInOrder,
  playedThisWeek,
  weakestDrill,
  type DeckItem,
  type DrillResult,
} from '@piano-staff/core'
import { openTopic } from '@/entities/drill'
import { ProfileButton } from '@/widgets/app-nav'
import { useAdapters } from '@/shared/adapters'
import { activeTab, fullScreen, openPage } from '@/shared/lib/navigation'
import { ScreenTitle } from '@/shared/ui/screen-title'
import ExerciseCard from './ExerciseCard.vue'
import TopicSheet from './TopicSheet.vue'

const { drillResults } = useAdapters()
const results = ref<DrillResult[]>()
async function shown() {
  fullScreen.value = false
  results.value = await drillResults.list()
}
// a restore or a sync may have brought results since the tab was made
watch(activeTab, (tab) => tab === 'exercises' && void shown())

const played = computed(() => playedThisWeek(results.value ?? []))
const summary = computed(
  () =>
    `Short drills for reading music, keys and scales${played.value ? ` · ${played.value} played this week` : ''}`,
)
const suggested = computed(() => weakestDrill(results.value ?? [])?.drill)
const result = (item: DeckItem) =>
  item.drill && lastResult(results.value ?? [], item.drill.id)

// a card's picture: half the page less its margins, the gap and the padding
const page = ref(0)
function onLayout(e: { object: View }) {
  const w = e.object.getActualSize().width
  if (w && w !== page.value) page.value = w
}
const picture = computed(() => Math.floor((page.value - 32 - 12) / 2 - 18))

// the card whose modes the sheet offers
const chosen = ref<DeckItem>()
const sheetOpen = ref(false)
function open(item: DeckItem) {
  if (!item.drill)
    return openPage('cheat-sheet', 'exercises', { props: { sheet: item.id } })
  const modes = modesInOrder(item.drill.id)
  if (modes.length === 1) return openTopic(item.drill.id, modes[0]!)
  chosen.value = item
  sheetOpen.value = true
}
// a row under the last cards leaves room for their shadow, which Android cuts
// off at the grid's edge
const rows = (items: DeckItem[]) =>
  [...Array(Math.ceil(items.length / 2)).fill('auto'), '24'].join(', ')
</script>

<template>
  <Page actionBarHidden="true" @navigatedTo="shown">
    <GridLayout @layoutChanged="onLayout">
      <ScrollView v-if="results && page">
        <StackLayout class="exercises">
          <GridLayout columns="*, auto" class="exercises-title">
            <ScreenTitle text="Exercises" verticalAlignment="center" />
            <ProfileButton col="1" />
          </GridLayout>
          <Label :text="summary" textWrap="true" class="exercises-summary" />
          <StackLayout
            v-for="section in DECK_TOPICS"
            :key="section.name"
          >
            <Label
              :text="section.name"
              class="section exercises-name"
              accessibilityRole="header"
            />
            <Label :text="section.line" textWrap="true" class="exercises-line" />
            <GridLayout columns="*, *" :rows="rows(section.items)">
              <ExerciseCard
                v-for="(item, i) in section.items"
                :key="item.id"
                :row="Math.floor(i / 2)"
                :col="i % 2"
                :class="i % 2 ? 'exercises-right' : 'exercises-left'"
                :item="item"
                :width="picture"
                :result="result(item)"
                :suggested="suggested === item.id"
                @open="open(item)"
              />
            </GridLayout>
          </StackLayout>
        </StackLayout>
      </ScrollView>
      <TopicSheet
        v-if="chosen?.drill"
        v-model:open="sheetOpen"
        :drill="chosen.drill"
        :name="chosen.name"
        :line="chosen.line"
        :result="result(chosen)"
      />
    </GridLayout>
  </Page>
</template>

<style>
/* margins on the parts, not padding here: Android cuts shadows and the
   scrolling page off at a padding */
.exercises {
  padding-top: 16;
}
.exercises-title {
  margin: 0 16;
}
.exercises-summary {
  margin: 8 16 24 16;
  font-size: 14;
  color: var(--ink-2);
}
.section.exercises-name {
  margin: 0 16;
}
.exercises-line {
  margin: 0 16;
  font-size: 13;
  color: var(--ink-2);
}
.exercises-left {
  margin: 12 6 0 16;
}
.exercises-right {
  margin: 12 16 0 6;
}
</style>
