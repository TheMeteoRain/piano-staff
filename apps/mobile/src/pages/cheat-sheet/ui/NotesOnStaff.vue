<script setup lang="ts">
// The Notes on the staff sheet, as on the web phone: a Treble | Bass | Both
// switch (kept, and given by the topic whose Look up opened it), then one
// panel with every note of the staff on paper, its name under it and its
// white key under that, one column per note. Landmarks are in the accent;
// the learner chooses their own, kept for the treble and the bass staff,
// which Both shares. A tap on a column plays its note (silently with Note
// sounds off) and lights it for 600ms; while choosing it also toggles the
// landmark.
// The chart scrolls sideways inside its panel, starting at middle C.
import { computed, onBeforeUnmount, ref, watch } from 'nativescript-vue'
import type { ScrollView } from '@nativescript/core'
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
  type SnippetImage,
} from '@piano-staff/core'
import { useAdapters } from '@/shared/adapters'
import { useNotationPaper } from '@/shared/lib/notation-paper'
import { useNoteSound } from '@/shared/lib/note-sound'
import { usePreference } from '@/shared/lib/preferences'
import { Button } from '@/shared/ui/button'
import { Icon } from '@/shared/ui/icon'
import { Panel } from '@/shared/ui/panel'
import { PianoKeyboard } from '@/shared/ui/piano-keyboard'
import { SegmentedControl } from '@/shared/ui/segmented'

const props = defineProps<{ topic?: DrillId }>()

const STAVES = [
  { value: 'treble', label: 'Treble' },
  { value: 'bass', label: 'Bass' },
  { value: 'both', label: 'Both' },
]
// the web chart's column at its 10pt staff space; the engraving is drawn
// this wide per note, so its staff takes the same scale
const COLUMN = 46.7

const { preferences, thumbnails } = useAdapters()
const { dark, paperClass } = useNotationPaper()
const staff = usePreference('notesSheetStaff')
const asked = props.topic && drillStaff(props.topic)
if (asked) staff.value = asked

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

// ---- the engraving and where each column sits ----
const width = computed(() => Math.round(notes.value.length * COLUMN))
const image = ref<SnippetImage>()
// another staff waits for its own engraving, so no column sits on the old one
watch(staff, () => (image.value = undefined))
watch(
  () => [staff.value, marks.value, dark.value] as const,
  async ([s, m, inDark]) => {
    try {
      const next = await thumbnails.snippet(staffChartMei(s, m), width.value, {
        dark: inDark,
      })
      if (s === staff.value) image.value = next
    } catch (error) {
      console.log(`[notes on the staff] ${String(error)}`)
    }
  },
  { immediate: true, deep: true },
)
const centres = computed(() =>
  notes.value.map(
    (_, i) => (image.value?.positions[`n${i}`]?.x ?? 0) * width.value,
  ),
)
const pitch = computed(() => {
  const c = centres.value
  return c.length > 1 ? (c[c.length - 1]! - c[0]!) / (c.length - 1) : 0
})
const staffHeight = computed(() => width.value * (image.value?.ratio ?? 0))
const ready = computed(() => !!image.value && pitch.value > 0)

// treble: middle C's column at the left; bass: at the right; both: in the
// middle
const scroller = ref<{ nativeView: ScrollView }>()
const started = ref('')
function startAtMiddleC() {
  const view = scroller.value?.nativeView
  const x = centres.value[notes.value.indexOf('C4')]
  if (!view || !ready.value || x === undefined) return
  if (started.value === staff.value) return
  const shown = view.getActualSize().width
  if (!shown) return
  started.value = staff.value
  // a little of the next column shows, so a caption isn't cut
  const edge = pitch.value / 2 + 12
  const at = {
    treble: x - edge,
    bass: x + edge - shown,
    both: x - shown / 2,
  }[staff.value]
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
const left = (i: number) => centres.value[i]! - pitch.value / 2
</script>

<template>
  <StackLayout>
    <SegmentedControl
      v-model="staff"
      :items="STAVES"
      horizontalAlignment="left"
      accessibilityLabel="Staff"
    />

    <Panel class="chart-panel" testID="staff-chart">
      <ScrollView
        ref="scroller"
        orientation="horizontal"
        scrollBarIndicatorVisible="false"
        :class="['chart-paper', paperClass]"
        @layoutChanged="startAtMiddleC"
      >
        <AbsoluteLayout
          v-if="ready"
          :width="width + 16"
          :height="staffHeight + 46 + 120 + 16"
          @layoutChanged="startAtMiddleC"
        >
          <!-- one column per note, under the staff and the names -->
          <StackLayout
            v-for="(n, i) in notes"
            :key="`col-${n}`"
            :left="left(i) + 8"
            top="0"
            :width="pitch"
            :height="staffHeight + 46 + 120 + 16"
            :class="['chart-column', { 'chart-column-lit': lit === n }]"
          />
          <Image
            left="8"
            top="0"
            :width="width"
            :height="staffHeight"
            :src="image!.src"
            stretch="fill"
          />
          <StackLayout
            v-for="(n, i) in notes"
            :key="`name-${n}`"
            :left="left(i) + 8 - pitch / 2"
            :top="staffHeight"
            :width="pitch * 2"
            height="46"
          >
            <Label horizontalAlignment="center">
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
            <Label
              v-else-if="marks.includes(n)"
              :text="landmarkCaption(n)"
              class="chart-caption"
            />
          </StackLayout>
          <PianoKeyboard
            :key="staff"
            :left="left(0) + 8"
            :top="staffHeight + 46"
            :width="pitch * notes.length"
            height="120"
            :from="notes[0]!"
            :to="notes[notes.length - 1]!"
            :labels="false"
            readonly
            :keys="keys"
          />
          <!-- the taps, over everything -->
          <StackLayout
            v-for="(n, i) in notes"
            :key="`tap-${n}`"
            :left="left(i) + 8"
            top="0"
            :width="pitch"
            :height="staffHeight + 46 + 120 + 16"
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
    </Panel>

    <StackLayout v-if="choosing" class="chart-choosing">
      <Label
        text="Tap the notes you want as landmarks. They're kept on this device."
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
          <Span :text="landmarksLine(marks)" class="chart-marks-names" />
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
  margin-top: 16;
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
.chart-caption {
  margin-top: 2;
  font-family: Figtree-SemiBold;
  font-size: 12;
  color: var(--accent);
  horizontal-align: center;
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
