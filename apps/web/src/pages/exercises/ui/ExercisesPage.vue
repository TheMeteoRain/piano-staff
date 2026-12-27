<script setup lang="ts">
// The Exercises hub: a section for each subject, a card for each drill or
// sheet in it, with the notation it asks about and the last score. The
// weakest last result, once there is one, is suggested next. Pressing a card
// offers its modes (Play, Flash cards, Look up). A wide page has one card
// with a section on a row each; a narrow one gives every exercise a card of
// its own, two to a row.
import { computed, onMounted, ref } from 'vue'
import {
  DECK_TOPICS,
  lastResult,
  playedThisWeek,
  weakestDrill,
  type DrillResult,
} from '@piano-staff/core'
import { ProfileButton } from '@/widgets/app-nav'
import { useAdapters } from '@/shared/adapters'
import DrillTile from './DrillTile.vue'
import SheetTile from './SheetTile.vue'

const { drillResults } = useAdapters()
const results = ref<DrillResult[]>([])

onMounted(async () => {
  results.value = await drillResults.list()
})

const played = computed(() => playedThisWeek(results.value))
const summary = computed(
  () =>
    `Short drills for reading music, keys and scales${played.value ? ` · ${played.value} played this week` : ''}`,
)

const suggested = computed(() => weakestDrill(results.value))
</script>

<template>
  <div class="flex flex-col pb-4">
    <header>
      <div class="flex items-center justify-between gap-3">
        <h1 class="text-display">Exercises</h1>
        <ProfileButton />
      </div>
      <p class="mt-2 text-body text-balance text-ink-2">{{ summary }}</p>
    </header>

    <div
      class="mt-6 grid gap-7 text-ink @rail/shell:gap-0 @rail/shell:rounded-card @rail/shell:border @rail/shell:border-hair @rail/shell:bg-card @rail/shell:shadow-rest"
    >
      <section
        v-for="(section, i) in DECK_TOPICS"
        :key="section.name"
        :aria-labelledby="`section-${i}`"
        class="border-hair @rail/shell:px-5 @rail/shell:py-4 @rail/shell:not-first:border-t"
      >
        <div class="@rail/shell:px-2">
          <h2 :id="`section-${i}`" class="text-section">{{ section.name }}</h2>
          <p class="text-meta text-ink-2">{{ section.line }}</p>
        </div>
        <ul
          :aria-label="section.name"
          class="mt-3 grid grid-cols-2 gap-3 @rail/shell:mt-2 @rail/shell:grid-cols-[repeat(auto-fill,minmax(max(164px,17%),1fr))]"
        >
          <li
            v-for="item in section.items"
            :key="item.id"
            class="grid min-w-0 rounded-card border border-hair bg-card shadow-rest @rail/shell:rounded-control @rail/shell:border-0 @rail/shell:bg-transparent @rail/shell:shadow-none"
          >
            <DrillTile
              v-if="item.drill"
              :drill="item.drill"
              :name="item.name"
              :result="lastResult(results, item.drill.id)"
              :suggested="suggested?.drill === item.id"
            />
            <SheetTile v-else-if="item.sheet" :sheet="item.sheet" />
          </li>
        </ul>
      </section>
    </div>
  </div>
</template>
