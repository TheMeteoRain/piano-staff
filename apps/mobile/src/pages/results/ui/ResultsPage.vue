<script setup lang="ts">
// A finished round on the phone, read back from the stored results: the
// score ring with right answers and time, the last result of the same drill
// for comparison, the missed items with their staves, every item asked (in
// a sheet), the "ask my misses more often" switch, and Play again or Back
// to exercises. Back goes to Exercises.
import { computed, ref } from 'nativescript-vue'
import {
  ITEM_ORDER,
  drill as findDrill,
  durationLabel,
  durationMs,
  everyItem,
  itemDetail,
  itemLabel,
  itemsToRevisit,
  missedItems,
  percent,
  previousResult,
  revisitLine,
  shortLabel,
  type DrillResult,
} from '@piano-staff/core'
import { DrillThumbnail } from '@/entities/drill'
import { useAdapters } from '@/shared/adapters'
import { fullScreen, goBack, openPage } from '@/shared/lib/navigation'
import { usePreference } from '@/shared/lib/preferences'
import { usePressed } from '@/shared/lib/pressed'
import { BottomSheet } from '@/shared/ui/bottom-sheet'
import { Button } from '@/shared/ui/button'
import { Icon } from '@/shared/ui/icon'
import { Panel } from '@/shared/ui/panel'
import { ProgressRing } from '@/shared/ui/progress-ring'
import { Switch } from '@/shared/ui/switch'
import { GameBar } from '@/widgets/game-bar'

const props = defineProps<{ id: string }>()
const { drillResults } = useAdapters()
const weightMisses = usePreference('weightMisses')
const all = ref<DrillResult[]>([])
const loaded = ref(false)
const everyOpen = ref(false)
const { pressed: everyPressed, onTouch: onEveryTouch } = usePressed()

async function shown() {
  fullScreen.value = true
  all.value = await drillResults.list()
  loaded.value = true
}

const result = computed(() => all.value.find((r) => r.id === props.id))
const drill = computed(() => result.value && findDrill(result.value.drill)!)
const before = computed(
  () => result.value && previousResult(all.value, result.value),
)
const missed = computed(() =>
  result.value ? missedItems(result.value.answers) : [],
)
const tallies = computed(() => (result.value ? everyItem(result.value) : []))
const revisitText = computed(() =>
  result.value
    ? revisitLine(
        result.value.drill,
        itemsToRevisit(all.value, result.value.drill),
        missed.value.map((t) => t.item),
      )
    : '',
)
const plural = (n: number, word: string) => `${n} ${word}${n === 1 ? '' : 's'}`
const change = computed(() =>
  result.value && before.value
    ? percent(result.value) - percent(before.value)
    : 0,
)

const playAgain = () =>
  openPage('game', 'exercises', {
    props: { drill: result.value!.drill },
    passing: true,
  })
const back = () => goBack('exercises')
</script>

<template>
  <Page actionBarHidden="true" @navigatedTo="shown">
    <GridLayout v-if="result && drill" rows="auto, *">
      <GameBar
        row="0"
        :title="drill.title"
        :subtitle="`Drill finished · ${plural(result.asked, 'question')}`"
        @close="back"
      />
      <ScrollView row="1">
        <StackLayout class="results">
          <Panel class="score">
            <GridLayout columns="76, *">
              <ProgressRing
                col="0"
                :value="result.correct / Math.max(1, result.asked)"
                size="result"
              />
              <StackLayout col="1" class="score-text">
                <Label
                  :text="`${result.correct} of ${result.asked} correct`"
                  class="score-title"
                />
                <Label
                  :text="`${durationLabel(durationMs(result))} · ${
                    missed.length === 0
                      ? `no ${drill.noun}s missed`
                      : `${plural(missed.length, drill.noun)} to revisit`
                  }`"
                  textWrap="true"
                  class="score-meta"
                />
              </StackLayout>
            </GridLayout>
            <template v-if="before">
              <GridLayout columns="*, auto" class="compare">
                <Label col="0" class="compare-text">
                  <FormattedString>
                    <Span text="Last time " />
                    <Span
                      :text="`${percent(before)}%`"
                      class="compare-strong"
                    />
                    <Span text=" → today " />
                    <Span
                      :text="`${percent(result)}%`"
                      class="compare-strong"
                    />
                  </FormattedString>
                </Label>
                <Label
                  col="1"
                  :text="`${change >= 0 ? '+' : '−'}${Math.abs(change)}`"
                  :class="change >= 0 ? 'compare-up' : 'compare-down'"
                />
              </GridLayout>
              <!-- today's fill, with a mark at last time's score -->
              <GridLayout class="compare-bar">
                <GridLayout
                  :columns="`${percent(result)}*, ${100 - percent(result)}*`"
                  class="compare-track"
                >
                  <StackLayout col="0" class="compare-fill" />
                </GridLayout>
                <GridLayout
                  :columns="`${percent(before)}*, 2, ${100 - percent(before)}*`"
                >
                  <StackLayout col="1" class="compare-mark" />
                </GridLayout>
              </GridLayout>
            </template>
          </Panel>

          <template v-if="missed.length">
            <Label class="results-section">
              <FormattedString>
                <Span text="Missed" />
                <Span
                  :text="`   ${plural(missed.length, drill.noun)}`"
                  class="results-aside"
                />
              </FormattedString>
            </Label>
            <Panel class="missed">
              <GridLayout
                v-for="(t, i) in missed"
                :key="t.item"
                columns="96, *, auto"
                :class="['missed-line', { 'missed-divider': i > 0 }]"
              >
                <DrillThumbnail
                  col="0"
                  :drill="result.drill"
                  :item="t.item"
                  :width="96"
                  :height="60"
                />
                <StackLayout col="1" class="missed-text">
                  <Label
                    :text="itemLabel(result.drill, t.item)"
                    class="missed-name"
                  />
                  <Label
                    :text="itemDetail(result.drill, t.item)"
                    class="missed-detail"
                  />
                </StackLayout>
                <Label
                  col="2"
                  :text="`${t.right} of ${t.asked}`"
                  class="missed-count"
                />
              </GridLayout>
            </Panel>
          </template>

          <GridLayout
            columns="auto, auto, *, auto"
            :class="['every', { 'every-pressed': everyPressed }]"
            accessible="true"
            accessibilityRole="button"
            :accessibilityLabel="`Every ${drill.noun}, ${tallies.length} practised`"
            @tap="everyOpen = true"
            @touch="onEveryTouch"
          >
            <Label col="0" :text="`Every ${drill.noun}`" class="every-title" />
            <Label
              col="1"
              :text="`  · ${tallies.length} practised`"
              class="every-count"
            />
            <Icon col="2" name="layout-grid" :size="16" class="every-grid" />
            <Icon col="3" name="chevron-right" :size="18" class="every-icon" />
          </GridLayout>

          <GridLayout columns="*, auto" class="weight">
            <StackLayout col="0">
              <Label text="Ask my misses more often" class="weight-title" />
              <Label :text="revisitText" textWrap="true" class="weight-text" />
            </StackLayout>
            <Switch
              col="1"
              v-model="weightMisses"
              accessibilityLabel="Ask my misses more often"
            />
          </GridLayout>

          <GridLayout columns="*, *" class="actions">
            <Button
              col="0"
              kind="primary"
              size="lg"
              icon="rotate-ccw"
              label="Play again"
              class="action-left"
              @press="playAgain"
            />
            <Button
              col="1"
              kind="ghost"
              size="lg"
              label="Back to exercises"
              class="action-right"
              @press="back"
            />
          </GridLayout>
        </StackLayout>
      </ScrollView>

      <BottomSheet v-model:open="everyOpen" :title="`Every ${drill.noun}`">
        <Label
          :text="`${tallies.length} practised · ${ITEM_ORDER[drill.kind]}`"
          class="every-sub"
        />
        <WrapLayout class="tiles">
          <StackLayout
            v-for="t in tallies"
            :key="t.item"
            :class="['tile', { 'tile-missed': t.right < t.asked }]"
          >
            <Label :text="shortLabel(result.drill, t.item)" class="tile-name" />
            <Label :text="`${t.right} of ${t.asked}`" class="tile-count" />
          </StackLayout>
        </WrapLayout>
      </BottomSheet>
    </GridLayout>
    <StackLayout v-else-if="loaded">
      <GameBar title="Results" @close="back" />
      <Label
        text="This result isn’t on this device any more."
        textWrap="true"
        class="results-gone"
      />
    </StackLayout>
  </Page>
</template>

<style>
.results-gone {
  margin: 64 16 0 16;
  text-align: center;
  font-size: 15;
  color: var(--ink-2);
}
.results {
  padding: 8 16 16 16;
}
.score {
  padding: 16;
}
.score-text {
  margin-left: 18;
  vertical-align: center;
}
.score-title {
  font-family: Figtree-Bold;
  font-size: 24;
  color: var(--ink);
}
.score-meta {
  margin-top: 4;
  font-size: 14;
  color: var(--ink-2);
}
.compare {
  margin-top: 16;
}
.compare-text {
  font-size: 13;
  color: var(--ink-2);
}
.compare-strong {
  font-family: Figtree-Bold;
  color: var(--ink);
}
.compare-up {
  font-family: Figtree-SemiBold;
  font-size: 13;
  color: var(--accent);
}
.compare-down {
  font-family: Figtree-SemiBold;
  font-size: 13;
  color: var(--warn);
}
.compare-bar {
  margin-top: 6;
}
.compare-mark {
  height: 14;
  background-color: var(--ink);
}
.every-grid {
  margin-left: 10;
  horizontal-align: left;
  color: var(--ink-2);
  vertical-align: center;
}
.compare-track {
  height: 8;
  margin-top: 3;
  border-radius: var(--rounded-xs);
  background-color: var(--track);
}
.compare-fill {
  border-radius: var(--rounded-xs);
  background-color: var(--accent);
}
.results-section {
  margin-top: 26;
  font-family: Figtree-Bold;
  font-size: 18;
  color: var(--ink);
}
.results-aside {
  font-family: Figtree-Medium;
  font-size: 13;
  color: var(--ink-2);
}
.missed {
  margin-top: 12;
  padding: 0 8;
}
.missed-line {
  padding: 9 0;
}
.missed-divider {
  border-top-width: 1;
  border-color: var(--hair);
}
.missed-text {
  margin-left: 12;
  vertical-align: center;
}
.missed-name {
  font-family: Figtree-SemiBold;
  font-size: 15;
  color: var(--ink);
}
.missed-detail {
  font-size: 13;
  color: var(--ink-2);
}
.missed-count {
  margin-right: 8;
  font-family: Figtree-SemiBold;
  font-size: 13;
  color: var(--warn);
  vertical-align: center;
}
.every {
  height: 50;
  margin-top: 13;
  padding: 0 16;
  border-radius: var(--rounded-card);
  border-width: 1;
  border-color: var(--hair);
  background-color: var(--card);
  box-shadow: var(--elevation-rest);
}
.every-pressed {
  background-color: var(--thumb);
}
.every-title {
  font-family: Figtree-SemiBold;
  font-size: 15;
  color: var(--ink);
  vertical-align: center;
}
.every-count {
  font-size: 15;
  color: var(--ink-2);
  vertical-align: center;
}
.every-icon {
  color: var(--ink-2);
  vertical-align: center;
}
.weight {
  margin-top: 24;
  padding: 14 16;
  border-radius: var(--rounded-card);
  border-width: 1;
  border-color: var(--hair);
  background-color: var(--card);
  box-shadow: var(--elevation-rest);
}
.weight-title {
  font-family: Figtree-SemiBold;
  font-size: 15;
  color: var(--ink);
}
.weight-text {
  margin-top: 2;
  margin-right: 12;
  font-size: 13;
  color: var(--ink-2);
}
.actions {
  margin-top: 8;
}
.action-left {
  margin-right: 5;
}
.action-right {
  margin-left: 5;
}
.every-sub {
  font-size: 13;
  color: var(--ink-2);
}
.tiles {
  margin-top: 12;
}
.tile {
  width: 76;
  height: 56;
  margin: 0 8 8 0;
  padding-top: 9;
  border-radius: var(--rounded-control);
  border-width: 1;
  border-color: var(--hair);
  background-color: var(--thumb);
}
.tile-missed {
  border-color: var(--warn-outline);
  background-color: var(--warn-soft);
}
.tile-name {
  text-align: center;
  font-family: Figtree-SemiBold;
  font-size: 16;
  color: var(--ink);
}
.tile-count {
  text-align: center;
  font-size: 12;
  color: var(--ink-2);
}
.tile-missed .tile-count {
  font-family: Figtree-SemiBold;
  color: var(--warn);
}
</style>
