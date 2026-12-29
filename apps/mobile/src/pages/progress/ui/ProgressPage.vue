<script setup lang="ts">
// Progress on the phone, from real data only, as on web: practice time per
// day over two weeks (drills and pieces), the library's pieces with where
// the learner is in each and the time spent on it (its practice record) or
// "Not started", each played drill's latest score with its change, best and
// rounds, and the items missed most. Data loads again whenever the page or
// its tab shows, so a finished round or a practised piece appears.
import { computed, ref, watch } from 'nativescript-vue'
import {
  andList,
  dayRangeLabel,
  drill as findDrill,
  drillSummaries,
  itemLabel,
  percent,
  practiceDays,
  practiceTimeLabel,
  practisedLabel,
  recentPlayedMs,
  playedDaysLabel,
  type DrillResult,
  type Piece,
  type PracticeRecord,
} from '@piano-staff/core'
import { ProfileButton } from '@/widgets/app-nav'
import { useAdapters } from '@/shared/adapters'
import { libraryChanges } from '@/shared/lib/library-changes'
import { activeTab, fullScreen, showTab } from '@/shared/lib/navigation'
import { Button } from '@/shared/ui/button'
import { Icon } from '@/shared/ui/icon'
import { Panel } from '@/shared/ui/panel'
import { ScreenTitle } from '@/shared/ui/screen-title'
import PracticeChart from './PracticeChart.vue'

const { drillResults, practice, scores } = useAdapters()
const results = ref<DrillResult[]>([])
const pieces = ref<Piece[]>([])
const records = ref(new Map<string, PracticeRecord>())

async function read() {
  const [list, practised, drills] = await Promise.all([
    scores.list(),
    practice.list(),
    drillResults.list(),
  ])
  records.value = new Map(practised.map((r) => [r.pieceId, r]))
  pieces.value = list
  results.value = drills
}

function shown() {
  fullScreen.value = false
  void read()
}

// the tab stays alive behind the others: read again each time it shows
// and when a sync brings changes
watch(activeTab, (tab) => tab === 'progress' && shown())
watch(libraryChanges, () => void read())

const days = computed(() =>
  practiceDays(results.value, [...records.value.values()]),
)
const summary = computed(() => {
  const practised = days.value.filter((d) => d.ms > 0)
  if (practised.length === 0) return 'Last 14 days · no practice yet'
  const total = practised.reduce((sum, d) => sum + d.ms, 0)
  const on = practised.length === 1 ? '1 day' : `${practised.length} days`
  return `Last 14 days · ${practiceTimeLabel(total)} practised on ${on}`
})
// a piece's place and time, when it has a practice record
const pieceFacts = (p: Piece) => {
  const r = records.value.get(p.id)
  if (!r) return undefined
  const ms = recentPlayedMs(r)
  return {
    bar: `Measure ${r.bar} of ${r.lastBar}`,
    days: playedDaysLabel(r),
    when: practisedLabel(r.practisedAt),
    time: ms > 0 ? practiceTimeLabel(ms) : '',
  }
}
const drills = computed(() =>
  drillSummaries(results.value).map((s) => ({
    ...s,
    title: findDrill(s.drill)!.title,
    score: percent(s.last),
  })),
)
const missed = computed(() => drills.value.filter((d) => d.missed.length))
const roundsText = (n: number) => (n === 1 ? '1 round' : `${n} rounds`)
const changeText = (change?: number) =>
  change === undefined
    ? '–'
    : change === 0
      ? '– 0'
      : `${change > 0 ? '+' : '−'}${Math.abs(change)}`
</script>

<template>
  <Page actionBarHidden="true" @navigatedTo="shown">
    <ScrollView>
      <StackLayout class="progress">
        <GridLayout columns="*, auto">
          <ScreenTitle text="Progress" verticalAlignment="center" />
          <ProfileButton col="1" />
        </GridLayout>
        <Label :text="summary" textWrap="true" class="progress-summary" />

        <Label class="section" textWrap="true">
          <FormattedString>
            <Span text="Practice time" />
            <Span
              :text="`   minutes per day, ${dayRangeLabel(days)}`"
              class="section-aside"
            />
          </FormattedString>
        </Label>
        <Panel class="progress-chart">
          <PracticeChart :days="days" />
        </Panel>

        <Label class="section">
          <FormattedString>
            <Span text="Scores" />
            <Span text="   in your library" class="section-aside" />
          </FormattedString>
        </Label>
        <Panel class="progress-list">
          <GridLayout
            v-for="(p, i) in pieces"
            :key="p.id"
            columns="*, auto, auto"
            rows="auto, auto"
            :class="['list-row', 'piece-row', { 'list-divider': i > 0 }]"
          >
            <StackLayout col="0" class="list-text">
              <Label :text="p.title" class="list-title" />
              <Label v-if="p.composer" :text="p.composer" class="list-meta" />
            </StackLayout>
            <StackLayout v-if="pieceFacts(p)" col="1" class="list-end">
              <Label
                :text="pieceFacts(p)!.bar"
                class="list-meta piece-bar"
                horizontalAlignment="right"
              />
              <Label
                v-if="!pieceFacts(p)!.days"
                :text="pieceFacts(p)!.when"
                class="list-meta"
                horizontalAlignment="right"
              />
            </StackLayout>
            <Label
              v-else
              col="1"
              text="Not started"
              class="list-meta list-end"
            />
            <Label
              v-if="pieceFacts(p)?.time"
              col="2"
              :text="pieceFacts(p)!.time"
              class="piece-time"
              testID="piece-time"
            />
            <Label
              v-if="pieceFacts(p)?.days"
              row="1"
              colSpan="3"
              :text="pieceFacts(p)!.days"
              textWrap="true"
              class="list-meta piece-days"
              testID="piece-days"
            />
          </GridLayout>
          <Label
            v-if="pieces.length === 0"
            textWrap="true"
            class="list-empty"
            @tap="showTab('library')"
          >
            <FormattedString>
              <Span text="No scores yet. " />
              <Span text="Import one in the Library" class="list-link" />
            </FormattedString>
          </Label>
        </Panel>

        <Label class="section">
          <FormattedString>
            <Span text="Drill accuracy" />
            <Span
              text="   latest, change from previous"
              class="section-aside"
            />
          </FormattedString>
        </Label>
        <Panel class="progress-list">
          <GridLayout
            v-for="(d, i) in drills"
            :key="d.drill"
            columns="*, auto, 56"
            :class="['list-row', { 'list-divider': i > 0 }]"
            accessible="true"
            :accessibilityLabel="`${d.title}: ${d.score}%, best ${d.best}%, ${roundsText(d.rounds)}`"
          >
            <StackLayout col="0" class="list-text">
              <Label :text="d.title" class="list-name" />
              <Label
                :text="`Best ${d.best}% · ${roundsText(d.rounds)}`"
                class="list-meta"
              />
            </StackLayout>
            <Label
              col="1"
              :text="`${d.score}%`"
              :class="['list-score', { 'list-weak': d.score < 80 }]"
            />
            <StackLayout
              col="2"
              orientation="horizontal"
              horizontalAlignment="right"
              verticalAlignment="center"
              :class="[
                'list-change',
                d.change && d.change > 0 ? 'change-up' : '',
                d.change && d.change < 0 ? 'change-down' : '',
              ]"
            >
              <Icon
                v-if="d.change"
                :name="d.change > 0 ? 'arrow-up' : 'arrow-down'"
                :size="13"
                class="change-icon"
              />
              <Label :text="changeText(d.change)" class="change-text" />
            </StackLayout>
          </GridLayout>
          <GridLayout
            v-if="drills.length === 0"
            columns="*, auto"
            class="list-empty-row"
          >
            <Label
              col="0"
              text="Play a drill to see its score here."
              textWrap="true"
              class="list-empty-text"
            />
            <Button
              col="1"
              kind="ghost"
              label="Exercises"
              class="list-empty-action"
              @press="showTab('exercises')"
            />
          </GridLayout>
        </Panel>

        <template v-if="missed.length">
          <Label class="section">
            <FormattedString>
              <Span text="Missed most" />
              <Span text="   in the last 14 days" class="section-aside" />
            </FormattedString>
          </Label>
          <Panel class="progress-list">
            <GridLayout
              v-for="(d, i) in missed"
              :key="d.drill"
              :class="['list-row', 'missed-row', { 'list-divider': i > 0 }]"
            >
              <StackLayout class="list-text">
                <Label :text="d.title" class="list-meta" />
                <Label
                  :text="
                    andList(d.missed.map((t) => itemLabel(d.drill, t.item)))
                  "
                  textWrap="true"
                  class="list-title"
                />
              </StackLayout>
            </GridLayout>
          </Panel>
        </template>
      </StackLayout>
    </ScrollView>
  </Page>
</template>

<style>
.progress {
  padding: 16 16 24 16;
}
.progress-summary {
  margin-top: 8;
  font-size: 15;
  color: var(--ink-2);
}
.progress-chart {
  margin-top: 13;
  padding: 12 14 10 14;
}
.progress-list {
  margin-top: 13;
  padding: 0 16;
}
.list-row {
  padding: 10 0;
}
.missed-row {
  padding: 10 0;
}
.list-divider {
  border-top-width: 1;
  border-color: var(--hair);
}
.list-text {
  vertical-align: center;
}
.list-title {
  font-family: Figtree-SemiBold;
  font-size: 15;
  color: var(--ink);
}
.list-name {
  font-size: 15;
  color: var(--ink);
}
.list-meta {
  font-size: 13;
  color: var(--ink-2);
}
.list-end {
  margin-left: 12;
  vertical-align: center;
}
.list-score {
  margin-left: 12;
  font-family: Figtree-Bold;
  font-size: 15;
  color: var(--ink);
  vertical-align: center;
}
.list-weak {
  color: var(--warn);
}
.list-change .change-text,
.list-change .change-icon {
  font-family: Figtree-SemiBold;
  font-size: 13;
  color: var(--ink-2);
  vertical-align: center;
}
.list-change .change-icon {
  font-family: lucide;
  margin-right: 2;
}
.change-up .change-text,
.change-up .change-icon {
  color: var(--accent);
}
.change-down .change-text,
.change-down .change-icon {
  color: var(--warn);
}
.piece-row {
  min-height: 62;
}
.piece-bar {
  font-family: Figtree-SemiBold;
  color: var(--ink);
}
.piece-days {
  margin-top: 4;
}
.piece-time {
  min-width: 72;
  margin-left: 12;
  font-family: Figtree-Bold;
  font-size: 15;
  color: var(--ink);
  text-align: right;
  vertical-align: center;
}
.list-link {
  font-family: Figtree-SemiBold;
  color: var(--accent);
}
.list-empty-row {
  padding: 12 0;
}
.list-empty-text {
  font-size: 15;
  color: var(--ink-2);
  vertical-align: center;
}
.list-empty-action {
  margin-left: 12;
}
.list-empty {
  padding: 16 0;
  font-size: 15;
  color: var(--ink-2);
}
</style>
