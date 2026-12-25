<script setup lang="ts">
// Minutes practised per day (drills and pieces) as columns (DESIGN.md, Practice-time chart):
// gridlines at 0, one step and two steps under "min", every day labelled
// (weekday over date; phone weekday initials), bars in the accent at 68%
// with today at full strength and its time above it, a short track line on
// days without practice. Each day's column is a button: pointer hover,
// keyboard focus (arrows, Home, End, Escape) and a touch tap (pinned until
// the same day or anything else is tapped) show that day's detail beside
// its bar, on the side with more room.
import { computed, nextTick, onBeforeUnmount, onMounted, ref } from 'vue'
import {
  minuteScale,
  practiceChartSummary,
  practiceTimeLabel,
  shortDayLabel,
  weekdayLabel,
  type PracticeDay,
} from '@piano-staff/core'

const props = defineProps<{ days: PracticeDay[] }>()
const step = computed(() => minuteScale(props.days))
const share = (d: PracticeDay) =>
  Math.min(1, d.ms / 60_000 / (2 * step.value))
const last = computed(() => props.days.length - 1)

const hovered = ref<number | null>(null)
const selected = ref<number | null>(null)
const focused = ref<number | null>(null)
/** the day that takes Tab into the chart: today, or the last one focused */
const current = ref<number | null>(null)
const shown = computed(
  () => hovered.value ?? selected.value ?? focused.value,
)
const tabStop = computed(() => current.value ?? last.value)

const root = ref<HTMLElement>()
const columns = ref<HTMLButtonElement[]>([])

const name = (d: PracticeDay, i: number) =>
  `${i === last.value ? 'Today, ' : ''}${shortDayLabel(d.start)}: ${
    d.ms ? practiceTimeLabel(d.ms) : 'no practice'
  }`

function onFocus(i: number, e: FocusEvent) {
  current.value = i
  // a pointer focuses the button too; only the keyboard shows the detail
  focused.value = (e.target as HTMLElement).matches(':focus-visible')
    ? i
    : null
}

function onKey(i: number, e: KeyboardEvent) {
  const to = {
    ArrowLeft: i - 1,
    ArrowRight: i + 1,
    Home: 0,
    End: last.value,
  }[e.key]
  if (e.key === 'Escape') {
    focused.value = null
    columns.value[i]?.blur()
    return
  }
  if (to === undefined) return
  e.preventDefault()
  const next = Math.max(0, Math.min(last.value, to))
  current.value = next
  void nextTick(() => columns.value[next]?.focus())
}

// a tap pins a day; tapping it again or anywhere else lets go
function onPointerDown(e: PointerEvent) {
  if (e.pointerType !== 'touch') return
  const day = (e.target as Element).closest<HTMLElement>('[data-day]')
  const i = day && root.value?.contains(day) ? Number(day.dataset.day) : null
  selected.value = i === selected.value ? null : i
}
onMounted(() => document.addEventListener('pointerdown', onPointerDown))
onBeforeUnmount(() =>
  document.removeEventListener('pointerdown', onPointerDown),
)

const hover = (i: number | null, e: PointerEvent) => {
  if (e.pointerType === 'mouse') hovered.value = i
}
</script>

<template>
  <div ref="root" class="pb-px">
    <p class="sr-only">{{ practiceChartSummary(days) }}</p>
    <p
      aria-hidden="true"
      class="text-[11px] leading-[14px] font-semibold text-ink-2"
    >
      min
    </p>
    <div class="relative mt-[7px] ml-[27px] h-[120px] @rail/shell:h-[173px]">
      <!-- gridlines with their minutes; the baseline is the strong one -->
      <div
        v-for="(m, i) in [2 * step, step, 0]"
        :key="i"
        aria-hidden="true"
        :class="[
          'absolute inset-x-0 h-px',
          i === 2 ? 'bg-hair-strong' : 'bg-hair',
        ]"
        :style="{ top: `${i * 50}%` }"
      >
        <span
          class="absolute -top-[7px] -left-[27px] text-[11px] leading-[14px] text-ink-2"
          >{{ m }}</span
        >
      </div>
      <ul
        class="absolute inset-0 flex"
        aria-label="Minutes practised per day"
      >
        <li
          v-for="(d, i) in days"
          :key="d.start.getTime()"
          class="relative flex h-full flex-1 justify-center"
        >
          <button
            ref="columns"
            type="button"
            :data-day="i"
            :tabindex="i === tabStop ? 0 : -1"
            :aria-label="name(d, i)"
            :class="[
              'relative -mt-1.5 flex h-[calc(100%+6px)] w-full max-w-[30px] cursor-default touch-manipulation flex-col items-center justify-end rounded-t-sm focus-visible:rounded-sm focus-visible:outline-offset-0',
              (hovered ?? selected) === i && 'bg-accent-soft',
            ]"
            @focus="onFocus(i, $event)"
            @blur="focused = null"
            @keydown="onKey(i, $event)"
            @pointerenter="hover(i, $event)"
            @pointerleave="hover(null, $event)"
          >
            <span
              v-if="d.ms"
              aria-hidden="true"
              :class="[
                'block w-[68%] max-w-5 min-h-[3px] rounded-t-xs bg-accent transition-opacity duration-150',
                shown === i || i === last
                  ? ''
                  : shown === null
                    ? 'opacity-68'
                    : 'opacity-16',
              ]"
              :style="{ height: `calc((100% - 6px) * ${share(d)})` }"
            />
            <span
              v-else
              aria-hidden="true"
              class="block h-0.5 w-[68%] max-w-5 bg-track"
            />
          </button>
          <!-- centred over today's bar; a value wider than the column grows
               leftwards so it stays inside the chart -->
          <span
            v-if="i === last && d.ms && shown === null"
            aria-hidden="true"
            class="pointer-events-none absolute right-0 min-w-full text-center text-[11px] leading-[14px] font-bold whitespace-nowrap text-accent"
            :style="{ bottom: `calc(${share(d) * 100}% + 4px)` }"
            >{{ practiceTimeLabel(d.ms) }}</span
          >
        </li>
      </ul>
      <!-- the shown day's detail, beside its bar and inside the chart -->
      <div
        v-if="shown !== null"
        aria-hidden="true"
        data-testid="chart-detail"
        class="pointer-events-none absolute z-10 rounded-control border border-hair bg-card px-2.5 py-1.5 whitespace-nowrap shadow-raised"
        :style="{
          // level with the bar's top; a short bar's or an empty day's sits above it
          top: `min(${(1 - share(days[shown]!)) * 100}%, calc(100% - 58px))`,
          // on the side with more room, so it never covers today's bar
          ...(shown >= days.length / 2
            ? { right: `${((days.length - shown) / days.length) * 100}%` }
            : { left: `${((shown + 1) / days.length) * 100}%` }),
        }"
      >
        <p class="text-[14px] leading-[18px] font-bold text-ink">
          {{
            days[shown]!.ms ? practiceTimeLabel(days[shown]!.ms) : 'No practice'
          }}
        </p>
        <p class="text-label text-ink-2">
          {{ shortDayLabel(days[shown]!.start) }}
        </p>
      </div>
    </div>
    <div aria-hidden="true" class="mt-1.5 ml-[27px] flex">
      <span
        v-for="(d, i) in days"
        :key="d.start.getTime()"
        :class="[
          'flex-1 text-center text-[11px] leading-[15px]',
          i === last ? 'font-bold text-ink' : 'text-ink-2',
        ]"
      >
        <span class="@rail/shell:hidden">{{
          (i === last ? 'Today' : weekdayLabel(d.start))[0]
        }}</span>
        <span class="hidden @rail/shell:inline">{{
          i === last ? 'Today' : weekdayLabel(d.start)
        }}</span>
        <span class="block">{{ d.start.getDate() }}</span>
      </span>
    </div>
  </div>
</template>
