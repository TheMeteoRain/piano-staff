<script setup lang="ts">
// Progress, from real data only: practice time per day over two weeks
// (drills and pieces), and over the same days each played drill's latest score with its change,
// best and rounds, the items missed most, and the library's pieces with
// where the learner is in each and the time spent on it (its practice
// record) or "Not started". Two columns (1.45fr / 1fr) on the full
// sidebar width; one column below it.
import { computed, ref, watch } from 'vue'
import { RouterLink, useRouter } from 'vue-router'
import {
  andList,
  dayRangeLabel,
  drill as findDrill,
  drillSummaries,
  itemLabel,
  percent,
  practiceDays,
  practiceTimeLabel,
  playedDaysLabel,
  practisedLabel,
  recentPlayedMs,
  type DrillResult,
  type Piece,
  type PracticeRecord,
} from '@piano-staff/core'
import { ProfileButton } from '@/widgets/app-nav'
import { useAdapters } from '@/shared/adapters'
import { libraryChanges } from '@/shared/lib/library-changes'
import { Button } from '@/shared/ui/button'
import { Icon } from '@/shared/ui/icon'
import { Panel } from '@/shared/ui/panel'
import PracticeChart from './PracticeChart.vue'

const { drillResults, practice, scores } = useAdapters()
const router = useRouter()
const results = ref<DrillResult[]>([])
const pieces = ref<Piece[]>([])
const records = ref(new Map<string, PracticeRecord>())
// drawn once read: an empty page would grow and push itself down
const loaded = ref(false)

async function read() {
  try {
    const [list, practised] = await Promise.all([
      scores.list(),
      practice.list(),
      drillResults.list().then((r) => (results.value = r)),
    ])
    records.value = new Map(practised.map((r) => [r.pieceId, r]))
    pieces.value = list
  } finally {
    loaded.value = true
  }
}
watch(libraryChanges, read, { immediate: true })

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
const drills = computed(() =>
  drillSummaries(results.value).map((s) => ({
    ...s,
    title: findDrill(s.drill)!.title,
    score: percent(s.last),
  })),
)
const missed = computed(() => drills.value.filter((d) => d.missed.length))
</script>

<template>
  <div class="flex flex-col pb-4">
    <div class="flex items-center justify-between gap-3">
      <h1 class="text-display">Progress</h1>
      <ProfileButton />
    </div>
    <p v-if="loaded" class="mt-2 text-body text-ink-2">{{ summary }}</p>

    <div
      v-if="loaded"
      class="mt-6 flex flex-col gap-7 @sidebar/shell:mt-[21px] @sidebar/shell:grid @sidebar/shell:grid-cols-[1.45fr_1fr] @sidebar/shell:items-start @sidebar/shell:gap-x-[26px]"
    >
      <div class="flex min-w-0 flex-col gap-7">
        <section aria-labelledby="time-title">
          <h2
            id="time-title"
            class="flex flex-wrap items-baseline gap-x-2.5 text-section"
          >
            Practice time
            <span class="text-meta font-medium text-ink-2"
              >minutes per day, {{ dayRangeLabel(days) }}</span
            >
          </h2>
          <Panel class="mt-3.5 px-[18px] py-2">
            <PracticeChart :days="days" />
          </Panel>
        </section>

        <section aria-labelledby="pieces-title">
          <h2
            id="pieces-title"
            class="flex flex-wrap items-baseline gap-x-2.5 text-section"
          >
            Scores
            <span class="text-meta font-medium text-ink-2"
              >in your library</span
            >
          </h2>
          <Panel class="mt-3.5 px-4 py-0">
            <ul v-if="pieces.length" class="divide-y divide-hair">
              <li
                v-for="p in pieces"
                :key="p.id"
                class="flex min-h-[62px] flex-wrap items-center gap-x-3 py-2.5"
              >
                <div class="min-w-0 flex-1">
                  <p class="truncate text-body font-semibold text-ink">
                    {{ p.title }}
                  </p>
                  <p v-if="p.composer" class="truncate text-meta text-ink-2">
                    {{ p.composer }}
                  </p>
                </div>
                <span
                  v-if="records.get(p.id)"
                  class="shrink-0 text-right text-meta text-ink-2"
                  ><span class="font-semibold text-ink"
                    >Measure {{ records.get(p.id)!.bar }} of
                    {{ records.get(p.id)!.lastBar }}</span
                  ><template v-if="!playedDaysLabel(records.get(p.id)!)"
                    ><br />{{
                      practisedLabel(records.get(p.id)!.practisedAt)
                    }}</template
                  ></span
                >
                <span v-else class="text-meta text-ink-2">Not started</span>
                <span
                  v-if="
                    records.get(p.id) && recentPlayedMs(records.get(p.id)!) > 0
                  "
                  class="min-w-18 shrink-0 text-right text-body font-bold text-ink"
                  data-testid="piece-time"
                  >{{
                    practiceTimeLabel(recentPlayedMs(records.get(p.id)!))
                  }}</span
                >
                <p
                  v-if="records.get(p.id) && playedDaysLabel(records.get(p.id)!)"
                  class="mt-1 w-full text-meta text-ink-2"
                  data-testid="piece-days"
                >
                  {{ playedDaysLabel(records.get(p.id)!) }}
                </p>
              </li>
            </ul>
            <p v-else class="py-4 text-body text-ink-2">
              No scores yet.
              <RouterLink
                to="/"
                class="relative font-semibold text-accent pointer-coarse:after:absolute pointer-coarse:after:inset-x-0 pointer-coarse:after:-inset-y-3.5"
                >Import one in the Library</RouterLink
              >
            </p>
          </Panel>
        </section>
      </div>

      <!-- portrait tablet: the two side by side at 1:1 (DESIGN.md, Layout) -->
      <div
        class="flex min-w-0 flex-col gap-7 @rail/shell:grid @rail/shell:grid-cols-2 @rail/shell:items-start @rail/shell:gap-4 @sidebar/shell:flex @sidebar/shell:items-stretch @sidebar/shell:gap-7"
      >
        <section aria-labelledby="accuracy-title">
          <h2
            id="accuracy-title"
            class="flex flex-wrap items-baseline gap-x-2.5 text-section"
          >
            Drill accuracy
            <span class="text-meta font-medium text-ink-2"
              >latest, change from previous</span
            >
          </h2>
          <Panel class="mt-3.5 px-0 py-0">
            <ul v-if="drills.length" class="divide-y divide-hair">
              <li
                v-for="d in drills"
                :key="d.drill"
                class="flex min-h-[52px] items-center gap-3 px-4 py-2"
              >
                <div class="min-w-0 flex-1">
                  <p class="truncate text-control font-normal text-ink">
                    {{ d.title }}
                  </p>
                  <p class="text-meta text-ink-2">
                    Best {{ d.best }}% ·
                    {{ d.rounds === 1 ? '1 round' : `${d.rounds} rounds` }}
                  </p>
                </div>
                <span
                  :class="[
                    'text-body font-bold',
                    d.score < 80 ? 'text-warn' : 'text-ink',
                  ]"
                  >{{ d.score }}%</span
                >
                <span
                  :class="[
                    'flex w-[52px] items-center justify-end gap-0.5 text-meta font-semibold',
                    d.change === undefined || d.change === 0
                      ? 'text-ink-2'
                      : d.change > 0
                        ? 'text-accent'
                        : 'text-warn',
                  ]"
                >
                  <template v-if="d.change === undefined">
                    <span class="sr-only">first round</span>
                    <span aria-hidden="true">–</span>
                  </template>
                  <template v-else-if="d.change === 0">– 0</template>
                  <template v-else>
                    <Icon
                      :name="d.change > 0 ? 'arrow-up' : 'arrow-down'"
                      :size="13"
                    />
                    <span class="sr-only">{{
                      d.change > 0 ? 'up' : 'down'
                    }}</span>
                    {{ d.change > 0 ? '+' : '−' }}{{ Math.abs(d.change) }}
                  </template>
                </span>
              </li>
            </ul>
            <div v-else class="flex items-center gap-3 px-4 py-3">
              <p class="flex-1 text-body text-ink-2">
                Play a drill to see its score here.
              </p>
              <Button
                kind="ghost"
                size="sm"
                label="Exercises"
                class="pointer-coarse:h-11"
                @press="router.push('/exercises')"
              />
            </div>
          </Panel>
        </section>

        <section v-if="missed.length" aria-labelledby="missed-title">
          <h2
            id="missed-title"
            class="flex flex-wrap items-baseline gap-x-2.5 text-section"
          >
            Missed most
            <span class="text-meta font-medium text-ink-2"
              >in the last 14 days</span
            >
          </h2>
          <Panel class="mt-3.5 px-4 py-0">
            <ul class="divide-y divide-hair">
              <li v-for="d in missed" :key="d.drill" class="py-2.5">
                <p class="truncate text-meta text-ink-2">{{ d.title }}</p>
                <p class="text-body font-semibold text-ink">
                  {{ andList(d.missed.map((t) => itemLabel(d.drill, t.item))) }}
                </p>
              </li>
            </ul>
          </Panel>
        </section>
      </div>
    </div>
  </div>
</template>
