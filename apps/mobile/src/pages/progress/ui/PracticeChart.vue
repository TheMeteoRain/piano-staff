<script setup lang="ts">
// Minutes practised per day (drills and pieces) as columns, as on the web
// phone: gridlines at 0, one step and two steps, every day labelled with its
// weekday's initial over its date, bars in the accent at 68% with today at
// full strength and its time above it, a short track line on days without
// practice. A tap on a day's column pins its detail beside its bar, on the
// side with more room, until the same day is tapped again.
import { computed, ref } from 'nativescript-vue'
import {
  minuteScale,
  practiceChartSummary,
  practiceTimeLabel,
  shortDayLabel,
  weekdayLabel,
  type PracticeDay,
} from '@piano-staff/core'

const props = defineProps<{ days: PracticeDay[] }>()
const PLOT = 150
const step = computed(() => minuteScale(props.days))
const height = (d: PracticeDay) =>
  Math.max(3, Math.min(1, d.ms / 60_000 / (2 * step.value)) * PLOT)
const last = computed(() => props.days.length - 1)
const columns = computed(() => props.days.map(() => '*').join(', '))
const today = computed(() => props.days[last.value]!)
const selected = ref<number | null>(null)
const select = (i: number) =>
  (selected.value = selected.value === i ? null : i)
const name = (d: PracticeDay, i: number) =>
  `${i === last.value ? 'Today, ' : ''}${shortDayLabel(d.start)}: ${
    d.ms ? practiceTimeLabel(d.ms) : 'no practice'
  }`
const opacity = (i: number) =>
  selected.value === i || i === last.value
    ? 1
    : selected.value === null
      ? 0.68
      : 0.16
/** the pinned day's detail: the columns it spans, and its place up the plot */
const detail = computed(() => {
  const i = selected.value
  if (i === null) return undefined
  const d = props.days[i]!
  const late = i >= props.days.length / 2
  return {
    late,
    col: late ? 0 : i + 1,
    span: late ? i : last.value - i,
    top: Math.min(PLOT - (d.ms ? height(d) : 0), PLOT - 58),
    time: d.ms ? practiceTimeLabel(d.ms) : 'No practice',
    day: shortDayLabel(d.start),
  }
})
</script>

<template>
  <GridLayout rows="auto, auto" columns="26, *">
    <!-- gridlines with their minutes -->
    <!-- 8pt above and below the plot, so the axis numbers are not cut -->
    <AbsoluteLayout
      row="0"
      col="0"
      colSpan="2"
      :height="PLOT + 16"
      accessible="true"
      :accessibilityLabel="practiceChartSummary(days)"
    >
      <template v-for="(m, i) in [2 * step, step, 0]" :key="i">
        <Label
          :text="String(m)"
          class="chart-axis"
          :top="(i * PLOT) / 2 + 1"
          left="0"
        />
        <StackLayout
          class="chart-grid"
          :top="(i * PLOT) / 2 + 8"
          left="26"
          width="1000"
        />
      </template>
    </AbsoluteLayout>
    <GridLayout
      row="0"
      col="1"
      :columns="columns"
      :height="PLOT"
      marginTop="8"
      verticalAlignment="top"
    >
      <GridLayout
        v-for="(d, i) in days"
        :key="i"
        :col="i"
        :class="['practice-column', { 'practice-column-on': selected === i }]"
        accessible="true"
        accessibilityRole="button"
        :accessibilityLabel="name(d, i)"
        @tap="select(i)"
      >
        <StackLayout
          v-if="d.ms"
          :height="height(d)"
          :opacity="opacity(i)"
          class="chart-bar"
        />
        <StackLayout v-else class="chart-none" />
      </GridLayout>
      <!-- today's time, right-aligned over the last bar -->
      <Label
        v-if="today.ms && selected === null"
        col="0"
        :colSpan="days.length"
        :text="practiceTimeLabel(today.ms)"
        class="chart-value"
        :marginBottom="height(today) + 2"
      />
      <StackLayout
        v-if="detail"
        :col="detail.col"
        :colSpan="detail.span"
        :horizontalAlignment="detail.late ? 'right' : 'left'"
        verticalAlignment="top"
        :marginTop="detail.top"
        class="chart-detail"
        isUserInteractionEnabled="false"
        testID="chart-detail"
      >
        <Label :text="detail.time" class="chart-detail-time" />
        <Label :text="detail.day" class="chart-detail-day" />
      </StackLayout>
    </GridLayout>
    <GridLayout
      row="1"
      col="1"
      :columns="columns"
      class="chart-days"
      accessibilityHidden="true"
    >
      <StackLayout v-for="(d, i) in days" :key="i" :col="i">
        <Label
          :text="(i === last ? 'Today' : weekdayLabel(d.start))[0]"
          :class="['chart-day', { 'chart-day-today': i === last }]"
        />
        <Label
          :text="String(d.start.getDate())"
          :class="['chart-day', { 'chart-day-today': i === last }]"
        />
      </StackLayout>
    </GridLayout>
  </GridLayout>
</template>

<style>
.chart-axis {
  font-size: 11;
  color: var(--ink-2);
}
.chart-grid {
  height: 1;
  background-color: var(--hair);
}
.chart-bar {
  width: 70%;
  vertical-align: bottom;
  border-radius: 2;
  background-color: var(--accent);
}
.practice-column {
  border-radius: 6;
}
.practice-column-on {
  background-color: var(--accent-soft);
}
.chart-detail {
  padding: 6 10;
  border-radius: 8;
  border-width: 1;
  border-color: var(--hair);
  background-color: var(--card);
  box-shadow: var(--elevation-raised);
}
.chart-detail-time {
  font-family: Figtree-Bold;
  font-size: 14;
  color: var(--ink);
}
.chart-detail-day {
  font-size: 12;
  color: var(--ink-2);
}
.chart-none {
  width: 70%;
  height: 2;
  vertical-align: bottom;
  background-color: var(--track);
}
.chart-value {
  vertical-align: bottom;
  horizontal-align: right;
  font-family: Figtree-Bold;
  font-size: 11;
  color: var(--accent);
}
.chart-days {
  margin-top: 8;
}
.chart-day {
  font-size: 11;
  text-align: center;
  color: var(--ink-2);
}
.chart-day-today {
  font-family: Figtree-Bold;
  color: var(--ink);
}
</style>
