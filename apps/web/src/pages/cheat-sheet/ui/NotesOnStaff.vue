<script setup lang="ts">
// The Notes on the staff sheet: a Treble | Bass | Grand staff switch (kept, and
// given by `?topic=notes-treble|notes-bass|notes-mixed` when a topic's Look up
// opens it), its settings, then one panel as wide as the page with the staff's
// notes on white paper, its name in or under each and its white key under
// that, all in one column per note. The bass staff goes down from middle C, so
// its keyboard, low notes left as on a piano, has no columns: it shows whole
// and its keys are pressed on their own. Landmarks are in the accent; the
// learner chooses their own, kept for the treble and the bass staff, which
// the grand staff shares. Tapping a column (or Enter on it) plays the note and lights the
// column; while choosing it also toggles the landmark. The settings: open or
// filled notes, which of them are named and where, and how far the notes go
// from middle C. The chart scrolls sideways, from middle C, where its notes
// would get too small to fit; the clefs stay at its left edge. Print prints
// the staff alone.
import {
  computed,
  nextTick,
  onBeforeUnmount,
  onMounted,
  ref,
  watch,
} from 'vue'
import { useRoute, useRouter } from 'vue-router'
import {
  LINES_AND_SPACES,
  NOTE_STEP,
  defaultLandmarks,
  drillStaff,
  landmarkCaption,
  landmarks,
  landmarksLine,
  notePitch,
  notesWithin,
  setLandmarks,
  staffChartMei,
  staffStep,
  type Clef,
  type DrillId,
  type StaffChoice,
} from '@piano-staff/core'
import { DrillStaff } from '@/entities/drill'
import { useAdapters } from '@/shared/adapters'
import { usePreference } from '@/shared/lib/preferences'
import { Button } from '@/shared/ui/button'
import { Icon } from '@/shared/ui/icon'
import { Panel } from '@/shared/ui/panel'
import { PianoKeyboard } from '@/shared/ui/piano-keyboard'
import { SegmentedControl } from '@/shared/ui/segmented'
import LetteredNotes from './LetteredNotes.vue'
import LookChoice from './LookChoice.vue'
import PrintStaff from './PrintStaff.vue'
import RangeChoice from './RangeChoice.vue'

const STAVES = [
  { value: 'treble', label: 'Treble' },
  { value: 'bass', label: 'Bass' },
  { value: 'both', label: 'Grand staff' },
]
const LOOKS = [
  { value: 'quarter' as const, label: 'Quarter' },
  { value: 'whole' as const, label: 'Whole' },
]
const NAMES = [
  { value: 'all' as const, label: 'All notes' },
  { value: 'landmarks' as const, label: 'Only landmarks' },
  { value: 'none' as const, label: 'None' },
]
const PLACES = [
  { value: 'inside' as const, label: 'Inside the notes' },
  { value: 'under' as const, label: 'Under the notes' },
]

const route = useRoute()
const router = useRouter()
const { noteSound, preferences } = useAdapters()

// the topic in the address wins and its staff is kept for next time
const TOPIC: Record<StaffChoice, DrillId> = {
  treble: 'notes-treble',
  bass: 'notes-bass',
  both: 'notes-mixed',
}
const staff = usePreference('notesSheetStaff')
watch(
  () => drillStaff(String(route.query.topic)),
  (asked) => {
    if (asked) staff.value = asked
  },
  { immediate: true },
)
watch(
  staff,
  (s) => {
    if (route.query.topic !== TOPIC[s])
      router.replace({ query: { topic: TOPIC[s] } })
  },
  { immediate: true },
)

const down = computed(() => staff.value === 'bass')
// how many notes the sheet goes from middle C, on every staff
const reach = usePreference('notesSheetReach')
const climbing = computed(() => notesWithin(staff.value, reach.value))
const notes = computed(() =>
  down.value ? [...climbing.value].reverse() : climbing.value,
)
const marks = ref<string[]>([])
watch(staff, (s) => (marks.value = landmarks(preferences, s)), {
  immediate: true,
})
const choosing = ref(false)
function toggle(note: string) {
  const next = marks.value.includes(note)
    ? marks.value.filter((n) => n !== note)
    : [...marks.value, note]
  setLandmarks(preferences, staff.value, next)
  marks.value = landmarks(preferences, staff.value)
}
function reset() {
  setLandmarks(preferences, staff.value, defaultLandmarks(staff.value))
  marks.value = landmarks(preferences, staff.value)
}

const look = usePreference('notesSheetLook')
const names = usePreference('notesSheetNames')
const place = usePreference('notesSheetPlace')
const inside = computed(
  () => place.value === 'inside' && names.value !== 'none',
)
const named = (note: string) =>
  names.value === 'all' ||
  (names.value === 'landmarks' && marks.value.includes(note))
// the row under the staff: names, and circles while choosing landmarks
const rowHeight = computed(
  () =>
    (names.value === 'none' || inside.value ? 10 : 28) +
    (choosing.value ? 18 : 0) +
    // apart from keys that aren't the notes' own columns
    (down.value ? 18 : 0),
)
// how much of the chart shows, in px
const shown = ref(0)
// The scale: px to a staff space. The notes fill the panel's width, all at
// once; only where that would make them smaller than `least` are they `small`
// and scroll. Heads with letters, drawn in place of the engraving's own, fit
// between two lines, so they need a larger staff, and closer notes (`dur`)
// until the panel is wide enough.
const scale = computed((): { least: number; small: number; dur: 1 | 2 | 4 | 8 } => {
  const both = staff.value === 'both'
  // the size at which notes are set further apart rather than larger, and
  // the smallest they get before the chart scrolls
  const [good, least] = inside.value ? [14, 11.5] : [11, 8.5]
  const spaceAt = (dur: 1 | 2 | 4 | 8) =>
    shown.value /
    (5.5 + (notes.value.length - 0.5) * NOTE_STEP[dur])
  const closest = inside.value ? 8 : 4
  const dur =
    ([1, 2, 4, 8] as const).find((d) => spaceAt(d) >= good) ?? closest
  if (spaceAt(dur) >= least) return { least, small: least, dur }
  return inside.value
    ? { least, small: 14.5, dur: both ? 8 : 4 }
    : { least, small: both ? 12 : 10, dur: both ? 4 : 2 }
})
const space = ref(10)
let spaces = 0
/** Sets the scale for the panel's width; `svg` is a new engraving. */
function fit(svg?: string) {
  if (svg) spaces = Number(svg.match(/viewBox="\S+ \S+ ([\d.]+)/)?.[1] ?? 0) / 18
  const { least, small } = scale.value
  const room = ((scroller.value?.clientWidth ?? 0) - 16) / spaces
  space.value = spaces && room >= least ? room : small
}
const mei = computed(() =>
  staffChartMei(
    staff.value,
    marks.value,
    notes.value,
    scale.value.dur,
  ),
)
const keys = computed(() =>
  Object.fromEntries(
    notes.value.map((n) => [
      n,
      marks.value.includes(n) ? ('landmark' as const) : ('lit-right' as const),
    ]),
  ),
)
const clefs = computed<Clef[]>(() =>
  staff.value === 'both' ? ['treble', 'bass'] : [staff.value],
)
const spoken = (note: string) =>
  `${note}${marks.value.includes(note) ? `, ${landmarkCaption(note)}` : ''}`

// where each note's column sits, measured from the engraving: its centre
// and the step between columns, in px from the chart's left edge
const chart = ref<HTMLElement>()
const scroller = ref<HTMLElement>()
const centres = ref<number[]>([])
const middles = ref<number[]>([])
const pitch = computed(() => {
  const c = centres.value
  return c.length > 1 ? (c[c.length - 1]! - c[0]!) / (c.length - 1) : 0
})
// the clefs' width: everything left of the first column
const clefEdge = computed(() =>
  pitch.value ? centres.value[0]! - pitch.value / 2 : 0,
)
let fresh = true
async function measure(svg?: string) {
  fit(svg)
  await nextTick()
  const box = chart.value?.getBoundingClientRect()
  if (!box) return
  // a new staff or scale starts at middle C; a landmark changed keeps the scroll
  const start = fresh
  fresh = false
  const heads = notes.value.map((_, i) =>
    chart.value!
      .querySelector(`[id="n${i}"] .notehead`)
      ?.getBoundingClientRect(),
  )
  centres.value = heads.map((r) => (r ? r.left + r.width / 2 - box.left : 0))
  middles.value = heads.map((r) => (r ? r.top + r.height / 2 - box.top : 0))
  if (start) startAtMiddleC()
}
watch([staff, inside], () => (centres.value = []))
// the old columns stay until the new ones are measured, so the chart doesn't
// blink while the range is dragged
watch(
  () => [staff.value, inside.value, scale.value.dur, reach.value],
  () => (fresh = true),
)

// filled heads and heads that hold a letter are drawn over the engraving's
const drawn = computed(() => inside.value || look.value === 'quarter')
const lettered = computed(() =>
  notes.value.slice(0, centres.value.length).map((note, i) => ({
    note,
    x: centres.value[i]!,
    y: middles.value[i]!,
    landmark: marks.value.includes(note),
    up: staffStep(staff.value, note) < 4,
    named: inside.value && named(note),
  })),
)

// the printed sheet: laid out anew at each press, then printed
const printing = ref(false)
async function print() {
  printing.value = false
  await nextTick()
  printing.value = true
}
// shows the print dialog; what was printed stays until the sheet changes
const showPrint = () => window.print()
watch([staff, marks, look, names, place, reach], () => (printing.value = false))

// the grand staff opens with middle C in the middle of what the clefs leave; it is the
// other staves' first note
function startAtMiddleC() {
  const el = scroller.value
  const x = centres.value[notes.value.indexOf('C4')]
  if (!el || x === undefined) return
  el.scrollLeft =
    staff.value === 'both' ? x - (el.clientWidth + clefEdge.value) / 2 : 0
  hint()
}

// the 2px scroll hint under the chart, when it scrolls
const thumb = ref<{ left: number; width: number }>()
function hint() {
  const el = scroller.value
  if (!el) return
  shown.value = el.clientWidth
  thumb.value =
    el.scrollWidth > el.clientWidth + 1
      ? {
          left: (el.scrollLeft / el.scrollWidth) * 100,
          width: (el.clientWidth / el.scrollWidth) * 100,
        }
      : undefined
}
// the keyboard under its columns, or on its own under the bass staff, where
// it is as wide as what shows
const keyboard = computed(() => {
  const left = down.value ? 8 : clefEdge.value
  const width = pitch.value * notes.value.length
  // wide keys are longer too
  const height = Math.min(220, Math.max(120, pitch.value * 2.4))
  return {
    left,
    width: down.value ? shown.value - 2 * left : width,
    height,
    // its height with the chart's padding: where the bass staff's columns end
    under: down.value ? height + 16 : 0,
  }
})
let resize: ResizeObserver | undefined
onMounted(() => {
  resize = new ResizeObserver(() => {
    hint()
    if (centres.value.length) void measure()
  })
  if (scroller.value) resize.observe(scroller.value)
})

// ---- sound, and the column lit while its note sounds ----
const sounds = preferences.get('noteSounds')
onMounted(() => {
  if (sounds)
    noteSound.load().catch((error) => {
      // the sheet still shows everything without the piano
      console.warn('Could not load the piano', error)
    })
})
const lit = ref<string>()
let unlight: ReturnType<typeof setTimeout> | undefined
onBeforeUnmount(() => {
  clearTimeout(unlight)
  resize?.disconnect()
})
function press(note: string) {
  if (choosing.value) toggle(note)
  if (sounds) noteSound.play([notePitch(note)])
  lit.value = note
  clearTimeout(unlight)
  unlight = setTimeout(() => (lit.value = undefined), 600)
}

// one focus stop: ←/→ move along the notes
const focused = ref(0)
watch([staff, reach], () => (focused.value = notes.value.indexOf('C4')), {
  immediate: true,
})
function move(by: number) {
  focused.value = Math.min(
    notes.value.length - 1,
    Math.max(0, focused.value + by),
  )
  chart.value
    ?.querySelector<HTMLElement>(`[data-note="${notes.value[focused.value]}"]`)
    ?.focus()
}
</script>

<template>
  <div class="flex flex-col gap-4">
    <SegmentedControl
      v-model="staff"
      :items="STAVES"
      aria-label="Staff"
      class="w-fit"
    />
    <div class="flex flex-wrap items-center gap-2">
      <LookChoice v-model="look" label="Notes" :options="LOOKS" />
      <LookChoice v-model="names" label="Names" :options="NAMES" />
      <LookChoice
        v-model="place"
        :disabled="names === 'none'"
        label="Place"
        :options="PLACES"
      />
      <RangeChoice
        v-model="reach"
        :first="notes[0]!"
        :last="notes.at(-1)!"
        :both="staff === 'both'"
      />
      <Button
        kind="ghost"
        size="sm"
        label="Print"
        class="pointer-coarse:h-11"
        @press="print"
      />
    </div>
    <PrintStaff
      v-if="printing"
      :staff="staff"
      :notes="notes"
      :marks="marks"
      :named="notes.filter(named)"
      :look="look"
      :inside="inside"
      @ready="showPrint"
    />

    <Panel data-testid="staff-chart" class="min-w-0">
      <div
        ref="scroller"
        class="paper overflow-x-auto overscroll-x-contain rounded-control bg-thumb [scrollbar-width:none]"
        :style="{ scrollPaddingLeft: `${clefEdge}px` }"
        @scroll.passive="hint"
      >
        <div ref="chart" class="relative w-fit min-w-full pb-4">
          <!-- one column per note: under the staff and the names, which let
               presses through, and over the keys, which it lights -->
          <div
            v-if="pitch"
            role="group"
            :aria-label="`Notes on the ${staff === 'both' ? 'grand' : staff} staff`"
          >
            <button
              v-for="(n, i) in notes"
              :key="n"
              type="button"
              :tabindex="i === focused ? 0 : -1"
              :aria-label="spoken(n)"
              :aria-pressed="choosing ? marks.includes(n) : undefined"
              :data-note="n"
              :class="[
                'absolute top-0 rounded-control outline-offset-[-2px] transition-colors duration-300',
                lit === n ? 'bg-accent-soft' : 'bg-transparent',
              ]"
              :style="{
                left: `${centres[i]! - pitch / 2}px`,
                width: `${pitch}px`,
                bottom: `${keyboard.under}px`,
              }"
              @click="press(n)"
              @focus="focused = i"
              @keydown.left.prevent="move(-1)"
              @keydown.right.prevent="move(1)"
            />
          </div>
          <DrillStaff
            :key="`${staff} ${inside}`"
            :mei="mei"
            fit="box"
            aria-hidden="true"
            :class="[
              'chart-staff pointer-events-none mx-2 w-fit',
              drawn && 'drawn'
            ]"
            @engraved="measure"
          />
          <LetteredNotes
            v-if="drawn && pitch"
            data-testid="lettered-notes"
            :notes="lettered"
            :look="look"
            :space="space"
          />
          <!-- the clefs again, over the columns that scroll under them -->
          <div
            v-if="pitch"
            aria-hidden="true"
            data-testid="kept-clefs"
            class="pointer-events-none absolute inset-x-0 top-0 z-10"
            :style="{ bottom: `${keyboard.under}px` }"
          >
            <!-- the engraving goes a little past the paper, as a clef's right
                 edge reaches into the first column -->
            <div
              class="sticky left-0 h-full overflow-hidden"
              :style="{ width: `${clefEdge + 8}px` }"
            >
              <div
                class="pointer-events-auto absolute inset-y-0 left-0 bg-thumb"
                :style="{ width: `${clefEdge}px` }"
              />
              <DrillStaff
                :mei="mei"
                fit="box"
                :class="['chart-staff relative mx-2 w-fit',
                  drawn && 'drawn']"
              />
            </div>
          </div>
          <div v-if="pitch" aria-hidden="true">
            <div
              class="pointer-events-none relative"
              :style="{ height: `${rowHeight}px` }"
            >
              <div
                v-for="(n, i) in notes"
                :key="n"
                class="absolute top-0 flex flex-col items-center"
                :style="{
                  left: `${centres[i]! - pitch / 2}px`,
                  width: `${pitch}px`,
                }"
              >
                <span
                  v-if="!inside && names !== 'none'"
                  :class="['flex items-baseline gap-px', !named(n) && 'invisible']"
                >
                  <span
                    :class="[
                      'text-[15px]/[18px] font-bold',
                      marks.includes(n) ? 'text-accent' : 'text-ink',
                    ]"
                    >{{ n[0] }}</span
                  >
                  <span class="text-[11px]/[14px] font-semibold text-ink-2">{{
                    n[1]
                  }}</span>
                </span>
                <span
                  v-if="choosing"
                  data-testid="landmark-circle"
                  :class="[
                    'mt-1 grid size-[18px] place-items-center rounded-full',
                    marks.includes(n)
                      ? 'bg-accent text-on-accent'
                      : 'border border-hair-strong bg-card',
                  ]"
                >
                  <Icon
                    v-if="marks.includes(n)"
                    name="check"
                    :size="12"
                    :stroke-width="2.6"
                  />
                </span>
              </div>
            </div>
            <div
              :class="down ? 'sticky left-2' : 'pointer-events-none'"
              :style="{
                marginLeft: `${keyboard.left}px`,
                width: `${keyboard.width}px`,
                height: `${keyboard.height}px`,
              }"
            >
              <PianoKeyboard
                :key="staff"
                inert
                :from="climbing[0]!"
                :to="climbing.at(-1)!"
                :labels="false"
                readonly
                :keys="keys"
              />
              <div v-if="down" class="absolute inset-0 flex">
                <div
                  v-for="n in climbing"
                  :key="n"
                  :data-key="n"
                  :class="[
                    'flex-1 cursor-pointer rounded-control transition-colors duration-300',
                    lit === n && 'bg-accent/40',
                  ]"
                  @click="press(n)"
                />
              </div>
            </div>
          </div>
        </div>
      </div>
      <div
        v-if="thumb"
        aria-hidden="true"
        data-testid="scroll-hint"
        class="relative mt-2 h-0.5 rounded-full bg-track"
      >
        <div
          class="absolute inset-y-0 rounded-full bg-hair-strong"
          :style="{ left: `${thumb.left}%`, width: `${thumb.width}%` }"
        />
      </div>
    </Panel>

    <div
      v-if="choosing"
      data-testid="choosing-landmarks"
      class="flex flex-col gap-3 rounded-control bg-accent-soft px-4 py-3 @rail/shell:flex-row @rail/shell:items-center"
    >
      <p class="flex-1 text-control text-ink">
        Tap the notes you want as landmarks.
      </p>
      <div class="flex gap-2">
        <Button
          kind="ghost"
          label="Reset"
          class="pointer-coarse:h-11"
          @press="reset"
        />
        <Button
          label="Done"
          class="pointer-coarse:h-11"
          @press="choosing = false"
        />
      </div>
    </div>
    <div v-else class="flex flex-wrap items-center gap-x-2.5 gap-y-2">
      <p class="flex items-baseline gap-2.5" data-testid="landmarks-line">
        <span class="text-meta font-semibold text-ink-2">Landmarks</span>
        <span class="text-[15px]/5 font-bold text-accent">{{
          landmarksLine(marks.filter((n) => notes.includes(n)))
        }}</span>
      </p>
      <Button
        kind="ghost"
        size="sm"
        label="Choose landmarks"
        class="pointer-coarse:h-11"
        @press="choosing = true"
      />
    </div>

    <div
      class="flex flex-col gap-1.5 @rail/shell:flex-row @rail/shell:flex-wrap @rail/shell:gap-x-8"
    >
      <template v-for="clef in clefs" :key="clef">
        <p
          v-for="[label, letters] in [
            ['Lines', LINES_AND_SPACES[clef].lines],
            ['Spaces', LINES_AND_SPACES[clef].spaces],
          ]"
          :key="label"
          class="flex items-baseline gap-2.5"
        >
          <span class="text-meta font-semibold text-ink-2">{{
            staff === 'both'
              ? `${clef === 'treble' ? 'Treble' : 'Bass'} ${label.toLowerCase()}`
              : label
          }}</span>
          <span class="text-[15px]/5 font-bold text-ink">{{ letters }}</span>
        </p>
      </template>
    </div>
  </div>
</template>

<style scoped>
/* the clefs kept in view are only that */
[data-testid='kept-clefs'] :deep(:is(.note, .ledgerLines)) {
  display: none;
}
/* `space` px to a staff space */
.chart-staff :deep(svg[style*='--spaces']) {
  display: block;
  width: auto;
  max-width: none;
  height: calc(var(--spaces) * v-bind(space) * 1px);
}
/* room for the notes above and below the staff */
.chart-staff {
  padding-block: calc(v-bind(space) * 3.6px);
}
.drawn :deep(.notehead) {
  visibility: hidden;
}
.chart-staff :deep(.drill-staff-box) {
  height: auto;
}
</style>
