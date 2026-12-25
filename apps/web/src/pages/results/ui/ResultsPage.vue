<script setup lang="ts">
// A finished round, read back from the stored results: the score ring with
// right answers and time, the last result of the same drill for comparison,
// the missed items with their staves, every item asked, the "ask my misses
// more often" switch, and Play again (R) or Back to exercises. Desktop and
// tablet put the score panel beside the lists; phone stacks them and opens
// every item in a sheet.
import { computed, onBeforeUnmount, onMounted, ref } from 'vue'
import { useRoute, useRouter } from 'vue-router'
import {
  ITEM_ORDER,
  drill as findDrill,
  durationLabel,
  durationMs,
  everyItem,
  itemDetail,
  itemLabel,
  itemsToRevisit,
  missInsight,
  missedItems,
  percent,
  previousResult,
  revisitLine,
  shortLabel,
  type DrillResult,
} from '@piano-staff/core'
import { DrillThumbnail } from '@/entities/drill'
import { useAdapters } from '@/shared/adapters'
import { usePreference } from '@/shared/lib/preferences'
import { BottomSheet } from '@/shared/ui/bottom-sheet'
import { Button } from '@/shared/ui/button'
import { Icon } from '@/shared/ui/icon'
import { Panel } from '@/shared/ui/panel'
import { ProgressRing } from '@/shared/ui/progress-ring'
import { Switch } from '@/shared/ui/switch'
import { GameBar } from '@/widgets/game-bar'

const route = useRoute()
const router = useRouter()
const { drillResults } = useAdapters()
const weightMisses = usePreference('weightMisses')
const all = ref<DrillResult[]>([])
const loaded = ref(false)
const everyOpen = ref(false)

onMounted(async () => {
  all.value = await drillResults.list()
  loaded.value = true
})

const result = computed(() => all.value.find((r) => r.id === route.params.id))
const drill = computed(() => result.value && findDrill(result.value.drill)!)
const before = computed(
  () => result.value && previousResult(all.value, result.value),
)
const missed = computed(() =>
  result.value ? missedItems(result.value.answers) : [],
)
const tallies = computed(() => (result.value ? everyItem(result.value) : []))
const insight = computed(() => result.value && missInsight(result.value))
const revisitText = computed(() =>
  result.value
    ? revisitLine(
        result.value.drill,
        itemsToRevisit(all.value, result.value.drill),
        missed.value.map((t) => t.item),
      )
    : '',
)

const noun = computed(() => drill.value?.noun ?? 'item')
const plural = (n: number, word: string) => `${n} ${word}${n === 1 ? '' : 's'}`
const tileName = (item: string) => shortLabel(result.value!.drill, item)
const detail = (item: string) => itemDetail(result.value!.drill, item)

const playAgain = () =>
  void router.replace({
    name: 'game',
    params: { drill: result.value!.drill },
  })
const back = () => void router.push({ name: 'exercises' })

function onKey(e: KeyboardEvent) {
  if (e.metaKey || e.ctrlKey || e.altKey) return
  if (e.key === 'r' || e.key === 'R') playAgain()
  if (e.key === 'Escape') back()
}
onMounted(() => window.addEventListener('keydown', onKey))
onBeforeUnmount(() => window.removeEventListener('keydown', onKey))
</script>

<template>
  <div v-if="result && drill" class="flex flex-col">
    <GameBar
      :title="drill.title"
      :subtitle="`Drill finished · ${plural(result.asked, 'question')}`"
      class="shrink-0"
      @close="back"
    />

    <div
      class="mx-auto mt-3 grid w-full max-w-[1018px] gap-4 @rail/shell:mt-[72px] @rail/shell:max-w-[640px] @sidebar/shell:mt-[106px] @sidebar/shell:max-w-[1018px] @sidebar/shell:grid-cols-[378px_minmax(0,1fr)] @sidebar/shell:items-start @sidebar/shell:gap-[22px]"
    >
      <!-- score, comparison, the misses switch and the actions -->
      <Panel class="flex flex-col @rail/shell:p-6">
        <p
          v-if="insight"
          class="mb-2.5 hidden text-meta text-ink-2 @rail/shell:block"
        >
          {{ insight[0] }}<span class="font-bold text-ink">{{ insight[1] }}</span
          >.
        </p>
        <div class="flex items-center gap-[18px] @rail/shell:gap-5">
          <ProgressRing
            :value="result.correct / Math.max(1, result.asked)"
            size="result"
          />
          <div class="min-w-0">
            <p
              class="text-[24px] leading-tight font-bold text-ink @rail/shell:text-[26px]"
            >
              {{ result.correct }} of {{ result.asked }} correct
            </p>
            <p class="mt-1 text-control text-ink-2 @rail/shell:text-body">
              {{ durationLabel(durationMs(result)) }} ·
              {{
                missed.length === 0
                  ? `no ${noun}s missed`
                  : `${plural(missed.length, noun)} to revisit`
              }}
            </p>
          </div>
        </div>

        <template v-if="before">
          <p
            class="mt-4 flex items-center text-meta text-ink-2 @rail/shell:mt-[22px] @rail/shell:text-control"
          >
            <span
              >Last time
              <span class="font-bold text-ink">{{ percent(before) }}%</span> →
              today
              <span class="font-bold text-ink"
                >{{ percent(result) }}%</span
              ></span
            >
            <span
              :class="[
                'ml-auto font-semibold',
                percent(result) >= percent(before)
                  ? 'text-accent'
                  : 'text-warn',
              ]"
              >{{ percent(result) - percent(before) >= 0 ? '+' : '−'
              }}{{ Math.abs(percent(result) - percent(before)) }}</span
            >
          </p>
          <div class="relative mt-1.5 h-4" aria-hidden="true">
            <span class="absolute inset-x-0 top-1 h-2 rounded-xs bg-track" />
            <span
              class="absolute top-1 left-0 h-2 rounded-xs bg-accent"
              :style="{ width: `${percent(result)}%` }"
            />
            <span
              class="absolute top-0 h-4 w-0.5 bg-ink"
              :style="{ left: `calc(${percent(before)}% - 1px)` }"
            />
          </div>
        </template>

        <!-- wider shells: the switch and the actions sit in this panel -->
        <div class="hidden @rail/shell:contents">
          <hr class="mt-[22px] border-hair" />
          <label class="mt-[22px] flex items-start gap-3">
            <span class="min-w-0 flex-1">
              <span class="block text-body font-semibold text-ink"
                >Ask my misses more often</span
              >
              <span class="mt-0.5 block text-meta text-ink-2">{{
                revisitText
              }}</span>
            </span>
            <Switch v-model="weightMisses" />
          </label>
          <!-- tablet: Back and Play again side by side; desktop: stacked -->
          <div
            class="mt-[22px] flex flex-row-reverse gap-2.5 @sidebar/shell:flex-col"
          >
            <Button
              kind="primary"
              size="lg"
              icon="rotate-ccw"
              label="Play again"
              aria-keyshortcuts="r"
              class="flex-1 text-body @sidebar/shell:flex-none"
              @press="playAgain"
            >
              <kbd
                aria-hidden="true"
                class="rounded-xs border border-on-accent px-1 text-tab font-semibold pointer-coarse:hidden"
                >R</kbd
              >
            </Button>
            <Button
              kind="ghost"
              size="lg"
              label="Back to exercises"
              class="flex-1 text-body @sidebar/shell:flex-none"
              @press="back"
            />
          </div>
        </div>
      </Panel>

      <div class="flex min-w-0 flex-col gap-4 @sidebar/shell:gap-5">
        <!-- missed: tiles on wider shells, rows on phone -->
        <section v-if="missed.length" aria-labelledby="missed-title">
          <Panel class="hidden @rail/shell:block @rail/shell:p-5">
            <h2
              id="missed-title"
              class="flex items-baseline gap-2.5 text-section"
            >
              Missed
              <span class="text-meta font-medium text-ink-2">{{
                plural(missed.length, noun)
              }}</span>
            </h2>
            <ul
              class="mt-3.5 grid grid-cols-[repeat(auto-fill,minmax(160px,1fr))] gap-3"
            >
              <li
                v-for="t in missed"
                :key="t.item"
                class="overflow-hidden rounded-control border border-hair bg-card"
              >
                <DrillThumbnail
                  :drill="result.drill"
                  :item="t.item"
                  class="h-[116px] rounded-none border-0 border-b [--staff-space:10px]"
                />
                <p class="px-3 pt-2.5 text-meta text-ink-2">
                  {{ detail(t.item) }} ·
                  <span class="font-semibold text-warn"
                    >{{ t.right }} of {{ t.asked }} right</span
                  >
                </p>
                <p class="px-3 pb-2.5 text-body font-semibold text-ink">
                  {{ itemLabel(result.drill, t.item) }}
                </p>
              </li>
            </ul>
          </Panel>
          <div class="@rail/shell:hidden">
            <h2 class="flex items-baseline gap-2.5 text-section">
              Missed
              <span class="text-meta font-medium text-ink-2">{{
                plural(missed.length, noun)
              }}</span>
            </h2>
            <Panel class="mt-3 px-2 py-0">
              <ul class="divide-y divide-hair">
                <li
                  v-for="t in missed"
                  :key="t.item"
                  class="flex items-center gap-3 py-2"
                >
                  <DrillThumbnail
                    :drill="result.drill"
                    :item="t.item"
                    class="h-[60px] w-24 shrink-0"
                  />
                  <span class="min-w-0 flex-1">
                    <span class="block text-body font-semibold text-ink">{{
                      itemLabel(result.drill, t.item)
                    }}</span>
                    <span class="block text-meta text-ink-2">{{
                      detail(t.item)
                    }}</span>
                  </span>
                  <span class="pr-1 text-meta font-semibold text-warn"
                    >{{ t.right }} of {{ t.asked }}</span
                  >
                </li>
              </ul>
            </Panel>
          </div>
        </section>

        <!-- every item asked: inline on wider shells, a sheet on phone -->
        <Panel class="hidden @rail/shell:block @rail/shell:p-5">
          <h2 class="flex items-baseline gap-2.5 text-section">
            Every {{ noun }}
            <span class="text-meta font-medium text-ink-2"
              >{{ tallies.length }} practised ·
              {{ ITEM_ORDER[drill.kind] }}</span
            >
          </h2>
          <ul
            class="mt-3.5 grid grid-cols-[repeat(auto-fill,minmax(76px,1fr))] gap-2"
            :aria-label="`Every ${noun}`"
          >
            <li
              v-for="t in tallies"
              :key="t.item"
              :class="[
                'flex h-14 flex-col items-center justify-center rounded-control border px-1',
                t.right < t.asked
                  ? 'border-warn-outline bg-warn-soft'
                  : 'border-hair bg-thumb',
              ]"
            >
              <span class="truncate text-title text-ink">{{
                tileName(t.item)
              }}</span>
              <span
                :class="[
                  'text-label',
                  t.right < t.asked
                    ? 'font-semibold text-warn'
                    : 'font-normal text-ink-2',
                ]"
                >{{ t.right }} of {{ t.asked }}</span
              >
            </li>
          </ul>
        </Panel>
        <button
          type="button"
          class="flex h-[50px] items-center gap-2.5 rounded-card border border-hair bg-card px-4 text-left shadow-rest active:bg-thumb @rail/shell:hidden"
          @click="everyOpen = true"
        >
          <span class="text-body font-semibold text-ink">Every {{ noun }}</span>
          <span class="text-body text-ink-2"
            >· {{ tallies.length }} practised</span
          >
          <Icon name="layout-grid" :size="16" class="text-ink-2" />
          <Icon name="chevron-right" :size="18" class="ml-auto text-ink-2" />
        </button>
        <BottomSheet v-model:open="everyOpen" :title="`Every ${noun}`">
          <ul
            class="grid grid-cols-[repeat(auto-fill,minmax(76px,1fr))] gap-2 pb-2"
          >
            <li
              v-for="t in tallies"
              :key="t.item"
              :class="[
                'flex h-14 flex-col items-center justify-center rounded-control border px-1',
                t.right < t.asked
                  ? 'border-warn-outline bg-warn-soft'
                  : 'border-hair bg-thumb',
              ]"
            >
              <span class="truncate text-title text-ink">{{
                tileName(t.item)
              }}</span>
              <span
                :class="[
                  'text-label',
                  t.right < t.asked
                    ? 'font-semibold text-warn'
                    : 'font-normal text-ink-2',
                ]"
                >{{ t.right }} of {{ t.asked }}</span
              >
            </li>
          </ul>
        </BottomSheet>

        <!-- phone: the switch and the actions close the column -->
        <label
          class="flex items-start gap-3 rounded-card border border-hair bg-card px-4 py-3.5 shadow-rest @rail/shell:hidden"
        >
          <span class="min-w-0 flex-1">
            <span class="block text-body font-semibold text-ink"
              >Ask my misses more often</span
            >
            <span class="mt-0.5 block text-meta text-ink-2">{{
              revisitText
            }}</span>
          </span>
          <Switch v-model="weightMisses" />
        </label>
        <div class="grid grid-cols-2 gap-2.5 @rail/shell:hidden">
          <Button
            kind="primary"
            size="lg"
            icon="rotate-ccw"
            label="Play again"
            class="text-body"
            @press="playAgain"
          />
          <Button
            kind="ghost"
            size="lg"
            label="Back to exercises"
            class="px-2 text-body"
            @press="back"
          />
        </div>
      </div>
    </div>
  </div>

  <div v-else-if="loaded" class="flex flex-col">
    <GameBar title="Results" class="shrink-0" @close="back" />
    <p class="mt-16 text-center text-body text-ink-2">
      This result isn’t on this device any more.
    </p>
  </div>
</template>
