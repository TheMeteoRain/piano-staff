<script setup lang="ts">
// The Notes on the staff sheet, as on the web phone: a Treble | Bass | Grand
// staff switch (kept, and given by the topic whose Look up opened it), its
// settings, then one panel with the staff's notes on paper, its name in or
// under each and its white key under that, one column per note. The bass
// staff goes down from middle C, so its keyboard, low notes left as on a
// piano, stands on its own under the chart. Landmarks are in the accent; the
// learner chooses their own, kept for the treble and the bass staff, which
// the grand staff shares. A tap on a column plays its note (silently with
// Note sounds off) and lights it for 600ms; while choosing it also toggles
// the landmark. The settings: open or filled notes, which of them are named
// and where, and how far the notes go from middle C.
// The chart scrolls sideways inside its panel, starting at middle C; the
// clefs stay at its left edge. Print prints the staff alone, on white paper.
import { computed, onBeforeUnmount, ref, watch, type Ref } from 'nativescript-vue'
import type { ScrollView } from '@nativescript/core'
import {
  LINES_AND_SPACES,
  NOTE_STEP,
  PREFERENCE_RANGES,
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
  type SnippetHead,
  type SnippetImage,
  type StaffChoice,
} from '@piano-staff/core'
import { useAdapters } from '@/shared/adapters'
import { useNotationPaper } from '@/shared/lib/notation-paper'
import { useNoteSound } from '@/shared/lib/note-sound'
import { usePreference } from '@/shared/lib/preferences'
import { BottomSheet } from '@/shared/ui/bottom-sheet'
import { Button } from '@/shared/ui/button'
import { ChoiceSheet } from '@/shared/ui/choice'
import { Icon } from '@/shared/ui/icon'
import { Panel } from '@/shared/ui/panel'
import { PianoKeyboard } from '@/shared/ui/piano-keyboard'
import { SegmentedControl } from '@/shared/ui/segmented'
import LookButton from './LookButton.vue'
import RangeSlider from './RangeSlider.vue'

const props = defineProps<{ topic?: DrillId }>()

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

const { preferences, printer, thumbnails } = useAdapters()
const { dark, paperClass } = useNotationPaper()
const staff = usePreference('notesSheetStaff')
const asked = props.topic && drillStaff(props.topic)
if (asked) staff.value = asked

const down = computed(() => staff.value === 'bass')
// how many notes the sheet goes from middle C, on every staff
const reach = usePreference('notesSheetReach')
const RANGE = PREFERENCE_RANGES.notesSheetReach
const climbing = computed(() => notesWithin(staff.value, reach.value))
const notes = computed(() =>
  down.value ? [...climbing.value].reverse() : climbing.value,
)

const look = usePreference('notesSheetLook')
const names = usePreference('notesSheetNames')
const place = usePreference('notesSheetPlace')
const inside = computed(
  () => place.value === 'inside' && names.value !== 'none',
)
const named = (note: string) =>
  names.value === 'all' ||
  (names.value === 'landmarks' && marks.value.includes(note))

// the settings' buttons; Range opens a slider, the others their choices
const ranging = ref(false)
const picking = ref<(typeof settings.value)[number]>()
const pickOpen = ref(false)
const setting = <T extends string>(
  label: string,
  model: Ref<T>,
  options: { value: T; label: string }[],
  disabled = false,
) => ({
  label,
  disabled,
  value: options.find((o) => o.value === model.value)!.label,
  changed: model.value !== options[0]!.value,
  items: options.map((o) => ({
    label: o.label,
    checked: o.value === model.value,
    run: () => {
      model.value = o.value
    },
  })),
})
const settings = computed(() => [
  setting('Notes', look, LOOKS),
  setting('Names', names, NAMES),
  setting('Place', place, PLACES, names.value === 'none'),
])
const range = computed(() => `${notes.value[0]} to ${notes.value.at(-1)}`)
function pick(s: (typeof settings.value)[number]) {
  picking.value = s
  pickOpen.value = true
}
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

const keys = computed(() =>
  Object.fromEntries(
    notes.value.map((n) => [
      n,
      marks.value.includes(n) ? ('landmark' as const) : ('lit-right' as const),
    ]),
  ),
)
const mei = computed(() =>
  staffChartMei(staff.value, marks.value, notes.value, scale.value.dur),
)
const heads = computed<SnippetHead[]>(() =>
  notes.value.map((note, i) => ({
    id: `n${i}`,
    look: look.value,
    up: staffStep(staff.value, note) < 4,
    landmark: marks.value.includes(note),
    ...(inside.value && named(note) && { letter: note[0]! }),
  })),
)

// the printed sheet: every note on one staff as wide as the page, as close as
// they go, so as large as the paper lets them
const PRINTED_WIDTH = 1030
const printing = ref(false)
async function print() {
  printing.value = true
  try {
    const { src } = await thumbnails.snippet(
      staffChartMei(staff.value, marks.value, notes.value, 8),
      PRINTED_WIDTH,
      {
        crop: true,
        heads: heads.value.map((head, i) => {
          const note = notes.value[i]!
          return {
            ...head,
            ...(!inside.value && named(note) && { name: note }),
          }
        }),
      },
    )
    printer.print('Notes on the staff', src)
  } catch (error) {
    console.warn('Could not print the staff', error)
  } finally {
    printing.value = false
  }
}
const clefs = computed<Clef[]>(() =>
  staff.value === 'both' ? ['treble', 'bass'] : [staff.value],
)
const spoken = (note: string) =>
  `${note}${marks.value.includes(note) ? `, ${landmarkCaption(note)}` : ''}`

// ---- the engraving and where each column sits ----
// The scale: points to a staff space, and how close the notes are (`dur`,
// NOTE_STEP). Heads with letters need a larger staff and closer notes.
const scale = computed((): { space: number; dur: 2 | 4 | 8 } => {
  const both = staff.value === 'both'
  if (inside.value) return { space: 14.5, dur: both ? 8 : 4 }
  return both ? { space: 12, dur: 4 } : { space: 10, dur: 2 }
})
const width = computed(() =>
  Math.round(
    scale.value.space *
      (5.5 + (notes.value.length - 0.5) * NOTE_STEP[scale.value.dur]),
  ),
)
// what the engraving on show was drawn for: the columns follow it, not a
// setting whose engraving is still to come
const drawn = ref<{
  image: SnippetImage
  notes: string[]
  width: number
  staff: StaffChoice
}>()
let latest = 0
watch(
  () => [mei.value, heads.value, width.value, dark.value] as const,
  async ([m, h, w, inDark]) => {
    const mine = ++latest
    const [n, s] = [notes.value, staff.value]
    try {
      const image = await thumbnails.snippet(m, w, { dark: inDark, heads: h })
      if (mine === latest) drawn.value = { image, notes: n, width: w, staff: s }
    } catch (error) {
      console.log(`[notes on the staff] ${String(error)}`)
    }
  },
  { immediate: true },
)
const shownNotes = computed(() => drawn.value?.notes ?? [])
const chartWidth = computed(() => drawn.value?.width ?? 0)
const centres = computed(() =>
  shownNotes.value.map(
    (_, i) =>
      (drawn.value!.image.positions[`n${i}`]?.x ?? 0) * chartWidth.value,
  ),
)
const pitch = computed(() => {
  const c = centres.value
  return c.length > 1 ? (c[c.length - 1]! - c[0]!) / (c.length - 1) : 0
})
const staffHeight = computed(
  () => chartWidth.value * (drawn.value?.image.ratio ?? 0),
)
const ready = computed(() => pitch.value > 0)
// the clefs' width: everything left of the first column
const clefEdge = computed(() => Math.max(0, left(0) + 8))
// the row under the staff: names, and circles while choosing landmarks
const rowHeight = computed(
  () =>
    (names.value === 'none' || inside.value ? 10 : 28) +
    (choosing.value ? 22 : 0),
)
const KEYS = 120
const chartHeight = computed(
  () => staffHeight.value + rowHeight.value + (down.value ? 0 : KEYS + 16),
)

// the grand staff opens with middle C in the middle of what the clefs leave;
// it is the other staves' first note
const scroller = ref<{ nativeView: ScrollView }>()
const started = ref('')
function startAtMiddleC() {
  const view = scroller.value?.nativeView
  const x = centres.value[shownNotes.value.indexOf('C4')]
  if (!view || !ready.value || x === undefined) return
  const now = `${drawn.value!.staff} ${chartWidth.value}`
  if (started.value === now) return
  const shown = view.getActualSize().width
  if (!shown) return
  started.value = now
  const at =
    drawn.value!.staff === 'both' ? x + 8 - (shown + clefEdge.value) / 2 : 0
  // once the content is laid out, or the scroll view has nothing to scroll
  setTimeout(() => view.scrollToHorizontalOffset(Math.max(0, at), false))
}

// ---- sound, and the column lit while its note sounds ----
const { play } = useNoteSound()
const lit = ref<string>()
let unlight: ReturnType<typeof setTimeout> | undefined
onBeforeUnmount(() => clearTimeout(unlight))
function press(note: string) {
  if (choosing.value) toggle(note)
  play([notePitch(note)])
  lit.value = note
  clearTimeout(unlight)
  unlight = setTimeout(() => (lit.value = undefined), 600)
}
// the bass staff's own keyboard; its black keys aren't on the sheet
const pressKey = (key: string) => {
  if (notes.value.includes(key)) press(key)
}
function left(i: number) {
  return (centres.value[i] ?? 0) - pitch.value / 2
}
</script>

<template>
  <StackLayout>
    <SegmentedControl
      v-model="staff"
      :items="STAVES"
      horizontalAlignment="left"
      accessibilityLabel="Staff"
    />

    <WrapLayout class="chart-settings">
      <LookButton
        v-for="s in settings"
        :key="s.label"
        :label="s.label"
        :value="s.value"
        :changed="s.changed"
        :disabled="s.disabled"
        @press="pick(s)"
      />
      <LookButton
        label="Range"
        :value="range"
        :changed="reach !== RANGE.max"
        @press="ranging = true"
      />
      <Button
        kind="ghost"
        label="Print"
        :loading="printing"
        horizontalAlignment="left"
        class="chart-print"
        @press="print"
      />
    </WrapLayout>
    <ChoiceSheet
      v-model:open="pickOpen"
      :title="picking?.label"
      :items="picking?.items ?? []"
    />
    <BottomSheet v-model:open="ranging" title="Range">
      <RangeSlider
        v-model="reach"
        :first="notes[0]!"
        :last="notes.at(-1)!"
        :both="staff === 'both'"
      />
    </BottomSheet>

    <Panel class="chart-panel" testID="staff-chart">
      <GridLayout :class="['chart-paper', paperClass]">
        <ScrollView
          ref="scroller"
          orientation="horizontal"
          scrollBarIndicatorVisible="false"
          @layoutChanged="startAtMiddleC"
        >
          <AbsoluteLayout
            v-if="ready"
            :width="chartWidth + 16"
            :height="chartHeight"
            @layoutChanged="startAtMiddleC"
          >
            <!-- one column per note, under the staff and the names -->
            <StackLayout
              v-for="(n, i) in shownNotes"
              :key="`col-${n}`"
              :left="left(i) + 8"
              top="0"
              :width="pitch"
              :height="chartHeight"
              :class="['chart-column', { 'chart-column-lit': lit === n }]"
            />
            <Image
              left="8"
              top="0"
              :width="chartWidth"
              :height="staffHeight"
              :src="drawn!.image.src"
              stretch="fill"
            />
            <StackLayout
              v-for="(n, i) in shownNotes"
              :key="`name-${n}`"
              :left="left(i) + 8"
              :top="staffHeight"
              :width="pitch"
              :height="rowHeight"
            >
              <Label
                v-if="!inside && names !== 'none'"
                horizontalAlignment="center"
                :visibility="named(n) ? 'visible' : 'hidden'"
              >
                <FormattedString>
                  <Span
                    :text="n[0]"
                    :class="marks.includes(n) ? 'chart-name-mark' : 'chart-name'"
                  />
                  <Span :text="n[1]" class="chart-octave" />
                </FormattedString>
              </Label>
              <GridLayout
                v-if="choosing"
                :class="[
                  'chart-circle',
                  { 'chart-circle-on': marks.includes(n) },
                ]"
              >
                <Icon
                  v-if="marks.includes(n)"
                  name="check"
                  :size="12"
                  class="chart-check"
                />
              </GridLayout>
            </StackLayout>
            <PianoKeyboard
              v-if="!down"
              :key="range"
              :left="left(0) + 8"
              :top="staffHeight + rowHeight"
              :width="pitch * shownNotes.length"
              :height="KEYS"
              :from="climbing[0]!"
              :to="climbing.at(-1)!"
              :labels="false"
              readonly
              :keys="keys"
            />
            <!-- the taps, over everything -->
            <StackLayout
              v-for="(n, i) in shownNotes"
              :key="`tap-${n}`"
              :left="left(i) + 8"
              top="0"
              :width="pitch"
              :height="chartHeight"
              accessible="true"
              accessibilityRole="button"
              :accessibilityLabel="spoken(n)"
              :accessibilityState="
                choosing && marks.includes(n) ? 'checked' : undefined
              "
              @tap="press(n)"
            />
          </AbsoluteLayout>
        </ScrollView>
        <!-- the clefs again, over the columns that scroll under them -->
        <AbsoluteLayout
          v-if="ready"
          :width="clefEdge"
          :height="staffHeight"
          horizontalAlignment="left"
          verticalAlignment="top"
          accessibilityHidden="true"
          class="chart-clefs"
        >
          <Image
            left="8"
            top="0"
            :width="chartWidth"
            :height="staffHeight"
            :src="drawn!.image.src"
            stretch="fill"
          />
        </AbsoluteLayout>
      </GridLayout>
      <PianoKeyboard
        v-if="ready && down"
        :key="range"
        :height="KEYS"
        :from="climbing[0]!"
        :to="climbing.at(-1)!"
        :labels="false"
        :keys="keys"
        class="chart-keys"
        @press="pressKey"
      />
    </Panel>

    <StackLayout v-if="choosing" class="chart-choosing">
      <Label
        text="Tap the notes you want as landmarks."
        textWrap="true"
        class="chart-choosing-text"
      />
      <GridLayout columns="auto, 8, auto" class="chart-choosing-buttons">
        <Button col="0" kind="ghost" label="Reset" @press="reset" />
        <Button col="2" label="Done" @press="choosing = false" />
      </GridLayout>
    </StackLayout>
    <StackLayout v-else class="chart-marks">
      <Label textWrap="true">
        <FormattedString>
          <Span text="Landmarks   " class="chart-meta" />
          <Span :text="landmarksLine(marks.filter((n) => notes.includes(n)))" class="chart-marks-names" />
        </FormattedString>
      </Label>
      <Button
        kind="ghost"
        label="Choose landmarks"
        horizontalAlignment="left"
        class="chart-choose"
        @press="choosing = true"
      />
    </StackLayout>

    <StackLayout class="chart-lines">
      <template v-for="clef in clefs" :key="clef">
        <Label
          v-for="[label, letters] in [
            ['Lines', LINES_AND_SPACES[clef].lines],
            ['Spaces', LINES_AND_SPACES[clef].spaces],
          ]"
          :key="label"
          class="chart-line"
        >
          <FormattedString>
            <Span
              :text="`${
                staff === 'both'
                  ? `${clef === 'treble' ? 'Treble' : 'Bass'} ${label!.toLowerCase()}`
                  : label
              }   `"
              class="chart-meta"
            />
            <Span :text="letters" class="chart-letters" />
          </FormattedString>
        </Label>
      </template>
    </StackLayout>
  </StackLayout>
</template>

<style>
.chart-panel {
  margin-top: 8;
  padding: 12;
}
.chart-paper {
  border-radius: var(--rounded-control);
  background-color: var(--thumb);
}
.chart-column {
  border-radius: var(--rounded-control);
}
.chart-column-lit {
  background-color: var(--accent-soft);
}
.chart-name {
  font-family: Figtree-Bold;
  font-size: 15;
  color: var(--ink);
}
.chart-name-mark {
  font-family: Figtree-Bold;
  font-size: 15;
  color: var(--accent);
}
.chart-octave {
  font-family: Figtree-SemiBold;
  font-size: 11;
  color: var(--ink-2);
}
.chart-settings {
  margin-top: 12;
}
.chart-print {
  margin-bottom: 8;
}
.chart-clefs {
  border-top-left-radius: var(--rounded-control);
  background-color: var(--thumb);
}
.chart-keys {
  margin-top: 12;
}
.chart-circle {
  margin-top: 4;
  width: 18;
  height: 18;
  border-radius: 9;
  border-width: 1;
  border-color: var(--hair-strong);
  background-color: var(--card);
  horizontal-align: center;
}
.chart-circle-on {
  border-width: 0;
  background-color: var(--accent);
}
.chart-check {
  horizontal-align: center;
  vertical-align: center;
  color: var(--on-accent);
}
.chart-choosing {
  margin-top: 16;
  padding: 12 16;
  border-radius: var(--rounded-control);
  background-color: var(--accent-soft);
}
.chart-choosing-text {
  font-size: 14;
  color: var(--ink);
}
.chart-choosing-buttons {
  margin-top: 12;
}
.chart-marks {
  margin-top: 16;
}
.chart-meta {
  font-family: Figtree-SemiBold;
  font-size: 13;
  color: var(--ink-2);
}
.chart-marks-names {
  font-family: Figtree-Bold;
  font-size: 15;
  color: var(--accent);
}
.chart-choose {
  margin-top: 8;
}
.chart-lines {
  margin-top: 16;
}
.chart-line {
  margin-bottom: 6;
}
.chart-letters {
  font-family: Figtree-Bold;
  font-size: 15;
  color: var(--ink);
}
</style>
