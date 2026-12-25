<script setup lang="ts">
// The Exercises hub: every drill on one card, its notation on paper, a section each
// for note reading, key signatures and theory, with the notation it asks
// about and the last score. The weakest last result, once there is one, is
// suggested next. Pressing a topic offers its modes (Play, Flash cards, Look
// up); the cheat sheets no topic opens stand with theory. On a phone the hub is a deck
// (ExerciseDeck) that opens on the suggested drill, sized to fit the screen.
import {
  computed,
  nextTick,
  onBeforeUnmount,
  onMounted,
  ref,
  useTemplateRef,
  watch,
} from 'vue'
import {
  CHEAT_SHEETS,
  DRILLS,
  lastResult,
  playedThisWeek,
  weakestDrill,
  type DrillResult,
} from '@piano-staff/core'
import { useAdapters } from '@/shared/adapters'
import { useOnPhone } from '@/shared/lib/on-phone'
import DrillTile from './DrillTile.vue'
import ExerciseDeck from './ExerciseDeck.vue'
import SheetTile from './SheetTile.vue'

const { drillResults } = useAdapters()
const results = ref<DrillResult[]>([])
const loaded = ref(false)
const onPhone = useOnPhone()

onMounted(async () => {
  results.value = await drillResults.list()
  loaded.value = true
})

// The deck fits between the header and the tab bar without scrolling: the
// staff frame takes the room left over (150px, up to 250 on a tall phone),
// gives first when short (down to 104), then the compact layout
// (no swipe hint, staff space 8) with a frame from
// 104px down to 72. Measured when the deck first shows, once the fonts are
// in and whenever the page resizes; never on a swipe, so nothing moves
// between drills or topics.
const FRAME = { full: 150, most: 250, compact: 104, least: 72 }
const page = useTemplateRef('page')
const frame = ref(FRAME.full)
const compact = ref(false)

/** The page's height left over once the header and the deck are in. */
function room(el: HTMLElement) {
  return [...el.children].reduce(
    (left, child) => left - child.getBoundingClientRect().height,
    el.getBoundingClientRect().height,
  )
}
async function fit() {
  const el = page.value
  if (!el || !loaded.value) return
  compact.value = false
  frame.value = FRAME.full
  await nextTick()
  const full = Math.floor(FRAME.full + room(el))
  if (full >= FRAME.compact) {
    frame.value = Math.min(full, FRAME.most)
    return
  }
  compact.value = true
  frame.value = FRAME.compact
  await nextTick()
  frame.value = Math.max(
    FRAME.least,
    Math.min(Math.floor(FRAME.compact + room(el)), FRAME.compact),
  )
}

// the page keeps its size while the deck changes, so this never loops
let resize: ResizeObserver | undefined
watch(
  [page, loaded],
  ([el, ready]) => {
    resize?.disconnect()
    if (!el || !ready) return
    resize = new ResizeObserver(() => void fit())
    resize.observe(el)
    void document.fonts.ready.then(fit)
  },
  { flush: 'post' },
)
onBeforeUnmount(() => resize?.disconnect())

// Key signatures is the key topics' Look up
const sheets = CHEAT_SHEETS.filter((s) => s.id !== 'key-signatures')
const SECTIONS = [
  { kind: 'notes', name: 'Note reading', line: 'name the note on the staff' },
  { kind: 'keys', name: 'Key signatures', line: 'name the key from its signature' },
  { kind: 'chords', name: 'Theory', line: 'chords, and sheets to look up' },
] as const
const drillsOf = (kind: string) => DRILLS.filter((d) => d.kind === kind)
// "Sharps" under Key signatures
const nameOf = (d: (typeof DRILLS)[number]) =>
  d.kind === 'keys' ? d.title.split(' · ')[1]! : d.name
const last = (id: (typeof DRILLS)[number]['id']) =>
  lastResult(results.value, id)

const played = computed(() => playedThisWeek(results.value))
const summary = computed(
  () =>
    `Short drills for reading and theory${played.value ? ` · ${played.value} played this week` : ''}`,
)

const suggested = computed(() => weakestDrill(results.value))
</script>

<template>
  <div
    v-if="onPhone"
    ref="page"
    class="group/deck flex h-full flex-col"
    :data-compact="compact || undefined"
    :style="{ '--deck-frame': `${frame}px` }"
  >
    <header>
      <h1 class="text-display">Exercises</h1>
      <p class="mt-2 text-control text-ink-2 group-data-compact/deck:hidden">
        Swipe sideways for drills, up or down for topics
      </p>
    </header>
    <!-- centred between the header and the tab bar, in thumb reach; it opens
         once the results are in so it can start on the suggested drill -->
    <ExerciseDeck
      v-if="loaded"
      :results="results"
      :start="suggested?.drill"
      class="my-auto py-4"
    />
  </div>
  <div v-else class="flex flex-col pb-4">
    <header>
      <h1 class="text-display">Exercises</h1>
      <p class="mt-2 text-body text-balance text-ink-2">{{ summary }}</p>
    </header>

    <div class="mt-6 rounded-card border border-hair bg-card text-ink shadow-rest">
      <section
        v-for="section in SECTIONS"
        :key="section.kind"
        :aria-labelledby="`section-${section.kind}`"
        class="grid gap-x-5 gap-y-2 border-t border-hair px-3 py-4 first:border-t-0 @rail/shell:px-5 @sidebar/shell:grid-cols-[180px_minmax(0,1fr)] @sidebar/shell:items-center"
      >
        <div class="px-2 @sidebar/shell:px-0">
          <h2 :id="`section-${section.kind}`" class="text-section">{{ section.name }}</h2>
          <p class="text-meta text-ink-2 @sidebar/shell:mt-1">{{ section.line }}</p>
        </div>
        <ul
          :aria-label="section.name"
          class="grid grid-cols-2 gap-2 @[480px]/shell:grid-cols-3 @rail/shell:gap-5"
        >
          <li v-for="d in drillsOf(section.kind)" :key="d.id" class="grid min-w-0">
            <DrillTile
              :drill="d"
              :name="nameOf(d)"
              :result="last(d.id)"
              :suggested="suggested?.drill === d.id"
            />
          </li>
          <template v-if="section.kind === 'chords'">
            <li v-for="sheet in sheets" :key="sheet.id" class="grid min-w-0">
              <SheetTile :sheet="sheet" />
            </li>
          </template>
        </ul>
      </section>
    </div>
  </div>
</template>
