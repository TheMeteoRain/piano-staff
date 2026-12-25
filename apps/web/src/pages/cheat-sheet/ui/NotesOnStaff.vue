<script setup lang="ts">
// The Notes on the staff sheet: a Treble | Bass | Both switch (kept, and
// given by `?topic=notes-treble|notes-bass|notes-mixed` when a topic's Look up
// opens it), then one panel with
// every note of the staff on white paper, its name under it and its white
// key under that, all in one column per note. Landmarks are in the accent;
// the learner chooses their own, kept for the treble and the bass staff,
// which Both shares. Tapping a column (or Enter
// on it) plays the note and lights the column; while choosing it also
// toggles the landmark. The chart scrolls sideways when it is wider than
// the panel, starting at middle C.
import { computed, nextTick, onBeforeUnmount, onMounted, ref, watch } from 'vue'
import { useRoute, useRouter } from 'vue-router'
import {
  LINES_AND_SPACES,
  STAFF_NOTES,
  defaultLandmarks,
  drillStaff,
  landmarkCaption,
  landmarks,
  landmarksLine,
  notePitch,
  setLandmarks,
  staffChartMei,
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

const STAVES = [
  { value: 'treble', label: 'Treble' },
  { value: 'bass', label: 'Bass' },
  { value: 'both', label: 'Both' },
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
const asked = drillStaff(String(route.query.topic))
if (asked) staff.value = asked
watch(
  staff,
  (s) => {
    if (route.query.topic !== TOPIC[s])
      router.replace({ query: { topic: TOPIC[s] } })
  },
  { immediate: true },
)

const notes = computed(() => STAFF_NOTES[staff.value])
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

const mei = computed(() => staffChartMei(staff.value, marks.value))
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
const pitch = computed(() => {
  const c = centres.value
  return c.length > 1 ? (c[c.length - 1]! - c[0]!) / (c.length - 1) : 0
})
async function measure() {
  await nextTick()
  const box = chart.value?.getBoundingClientRect()
  if (!box) return
  // a new staff starts at middle C; a landmark changed keeps the scroll
  const fresh = !centres.value.length
  centres.value = notes.value.map((_, i) => {
    const head = chart.value!.querySelector(`[id="n${i}"] .notehead`)
    const r = head?.getBoundingClientRect()
    return r ? r.left + r.width / 2 - box.left : 0
  })
  if (fresh) startAtMiddleC()
}
watch(staff, () => (centres.value = []))

// treble: middle C's column at the left; bass: at the right; both: in the
// middle
function startAtMiddleC() {
  const el = scroller.value
  const x = centres.value[notes.value.indexOf('C4')]
  if (!el || x === undefined) return
  // a little of the next column shows, so a caption wider than its column
  // isn't cut
  const edge = pitch.value / 2 + 12
  el.scrollLeft = {
    treble: x - edge,
    bass: x + edge - el.clientWidth,
    both: x - el.clientWidth / 2,
  }[staff.value]
  hint()
}

// the 2px scroll hint under the chart, when it scrolls
const thumb = ref<{ left: number; width: number }>()
function hint() {
  const el = scroller.value
  if (!el) return
  thumb.value =
    el.scrollWidth > el.clientWidth + 1
      ? {
          left: (el.scrollLeft / el.scrollWidth) * 100,
          width: (el.clientWidth / el.scrollWidth) * 100,
        }
      : undefined
}
let resize: ResizeObserver | undefined
onMounted(() => {
  resize = new ResizeObserver(hint)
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
watch(staff, () => (focused.value = notes.value.indexOf('C4')), {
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
      class="self-start"
    />

    <Panel data-testid="staff-chart" class="min-w-0">
      <div
        ref="scroller"
        class="paper overflow-x-auto overscroll-x-contain rounded-control bg-thumb [scrollbar-width:none]"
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
                'absolute top-0 bottom-0 rounded-control outline-offset-[-2px] transition-colors duration-300',
                lit === n ? 'bg-accent-soft' : 'bg-transparent',
              ]"
              :style="{
                left: `${centres[i]! - pitch / 2}px`,
                width: `${pitch}px`,
              }"
              @click="press(n)"
              @focus="focused = i"
              @keydown.left.prevent="move(-1)"
              @keydown.right.prevent="move(1)"
            />
          </div>
          <DrillStaff
            :key="staff"
            :mei="mei"
            fit="box"
            aria-hidden="true"
            :class="[
              'chart-staff pointer-events-none mx-2 w-fit',
              staff === 'both' ? 'py-9' : 'pt-9 pb-7',
            ]"
            @engraved="measure"
          />
          <div v-if="pitch" aria-hidden="true">
            <div class="pointer-events-none relative h-[46px]">
              <div
                v-for="(n, i) in notes"
                :key="n"
                class="absolute top-0 flex flex-col items-center"
                :style="{
                  left: `${centres[i]! - pitch / 2}px`,
                  width: `${pitch}px`,
                }"
              >
                <span class="flex items-baseline gap-px">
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
                <span
                  v-else-if="marks.includes(n)"
                  class="mt-0.5 text-[12px]/[15px] font-semibold whitespace-nowrap text-accent"
                  >{{ landmarkCaption(n) }}</span
                >
              </div>
            </div>
            <div
              inert
              class="pointer-events-none h-[120px]"
              :style="{
                marginLeft: `${centres[0]! - pitch / 2}px`,
                width: `${pitch * notes.length}px`,
              }"
            >
              <PianoKeyboard
                :key="staff"
                :from="notes[0]!"
                :to="notes[notes.length - 1]!"
                :labels="false"
                readonly
                :keys="keys"
              />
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
        Tap the notes you want as landmarks. They're kept on this device.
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
          landmarksLine(marks)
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
/* one scale for every staff: a 10px staff space */
.chart-staff :deep(svg[style*='--spaces']) {
  display: block;
  width: auto;
  max-width: none;
  height: calc(var(--spaces) * 10px);
}
.chart-staff :deep(.drill-staff-box) {
  height: auto;
}
</style>
