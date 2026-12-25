<script setup lang="ts">
// The chords and scales sheet, as on the web phone: what to see (Chord,
// Scale or Degrees), the name, a panel with a full-width Piano | Staff
// toggle and the view, then the controls (key, type, hand). The keys are
// two even rows: the seven naturals, then the five black keys. Tapping the
// view plays it: a chord as the block then its notes broken, a scale up its
// octave; silently with Note sounds off.
import { computed, onBeforeUnmount, watch, ref } from 'nativescript-vue'
import {
  CHART_KEYS,
  chartStaffMei,
  chartView,
  degreeChords,
  type ChartHand,
  type ChartMode,
  type ChordType,
} from '@piano-staff/core'
import { DrillStaff } from '@/entities/drill'
import { useNotationPaper } from '@/shared/lib/notation-paper'
import { useNoteSound } from '@/shared/lib/note-sound'
import { Panel } from '@/shared/ui/panel'
import { PianoKeyboard } from '@/shared/ui/piano-keyboard'
import { SegmentedControl } from '@/shared/ui/segmented'
import { StaffThumbnail } from '@/shared/ui/staff-thumbnail'

const MODES = [
  { value: 'chord', label: 'Chord' },
  { value: 'scale', label: 'Scale' },
  { value: 'degrees', label: 'Degrees' },
]
const DISPLAYS = [
  { value: 'piano', label: 'Piano' },
  { value: 'staff', label: 'Staff' },
]
const CHORD_TYPES = [
  { value: 'major', label: 'Major' },
  { value: 'minor', label: 'Minor' },
  { value: 'seventh', label: '7th' },
  { value: 'augmented', label: 'Aug' },
  { value: 'diminished', label: 'Dim' },
]
const HANDS = [
  { value: 'left', label: 'Left' },
  { value: 'off', label: 'Off' },
  { value: 'right', label: 'Right' },
]
const KEY_ROWS = [CHART_KEYS.slice(0, 7), CHART_KEYS.slice(7)]

const { paperClass } = useNotationPaper()
const mode = ref<ChartMode>('chord')
const display = ref('piano')
const key = ref(0)
const type = ref<ChordType>('major')
const degree = ref(0)
const hand = ref<ChartHand>('right')

// Scale has only major and minor
watch(mode, (m) => {
  if (m === 'scale' && type.value !== 'minor') type.value = 'major'
})
const types = computed(() =>
  mode.value === 'scale' ? CHORD_TYPES.slice(0, 2) : CHORD_TYPES,
)

const view = computed(() =>
  chartView({
    mode: mode.value,
    pc: key.value,
    type: type.value,
    degree: degree.value,
    hand: hand.value,
  }),
)
const degrees = computed(() => degreeChords(key.value))
const lit = computed(() =>
  Object.fromEntries(
    view.value.keys.map((k) => [
      k,
      hand.value === 'left' && mode.value !== 'degrees'
        ? ('lit-left' as const)
        : ('lit-right' as const),
    ]),
  ),
)
const mei = computed(() =>
  chartStaffMei(view.value.notes, mode.value === 'scale'),
)
const spoken = (text: string) =>
  text
    .replace(/♯/g, ' sharp')
    .replace(/♭/g, ' flat')
    .replace(/°/g, ' diminished')
// the staff's captions: a chord's block and broken notes, a scale's fingers
const marks = computed(() =>
  mode.value === 'scale'
    ? view.value.notes.map((_, i) => ({
        id: `n${i}`,
        text: String(view.value.fingers[view.value.keys[i]!] ?? ''),
        top: true,
      }))
    : [
        { id: 'b0', text: 'block', top: false },
        { id: 'n0', text: 'broken', top: false },
      ],
)

const { sounds, play: strike } = useNoteSound()
let timers: ReturnType<typeof setTimeout>[] = []
const stop = () => {
  timers.forEach(clearTimeout)
  timers = []
}
onBeforeUnmount(stop)
function play() {
  stop()
  if (!sounds.value) return
  const { pitches } = view.value
  const strikes =
    mode.value === 'scale'
      ? pitches.map((p) => [p])
      : [pitches, ...pitches.map((p) => [p])]
  // the block rings a little longer before the broken notes
  const at = (i: number) =>
    mode.value === 'scale' || i === 0 ? i * 300 : 400 + i * 300
  strikes.forEach((s, i) => timers.push(setTimeout(() => strike(s), at(i))))
}
</script>

<template>
  <StackLayout>
    <SegmentedControl
      :modelValue="mode"
      :items="MODES"
      accessibilityLabel="What to see"
      @update:modelValue="mode = $event as ChartMode"
    />
    <Label :text="view.name" textWrap="true" class="chart-name-line" />

    <Panel class="chart-view-panel" testID="chart-panel">
      <StackLayout>
        <SegmentedControl v-model="display" :items="DISPLAYS" fill />
        <GridLayout
          v-if="mode === 'degrees'"
          columns="*, *, *, *, *, *, *"
          class="chart-degrees"
        >
          <StackLayout
            v-for="(d, i) in degrees"
            :key="d.roman"
            :col="i"
            :class="[
              'chart-degree',
              `chart-degree-${d.quality}`,
              { 'chart-degree-on': i === degree },
            ]"
            accessible="true"
            accessibilityRole="button"
            :accessibilityLabel="`${spoken(d.roman)}, ${spoken(d.name.replace(/m$/, ' minor'))}`"
            :accessibilityState="i === degree ? 'selected' : undefined"
            @tap="degree = i"
          >
            <Label :text="d.roman" class="chart-degree-roman" />
            <Label :text="d.name" class="chart-degree-name" />
          </StackLayout>
        </GridLayout>
        <GridLayout
          accessible="true"
          accessibilityRole="button"
          :accessibilityLabel="`Play ${spoken(view.name)}`"
          testID="chart-view"
          @tap="play"
        >
          <PianoKeyboard
            v-if="display === 'piano'"
            :key="view.range[0]"
            :from="view.range[0]"
            :to="view.range[1]"
            readonly
            :isUserInteractionEnabled="false"
            :keys="lit"
            :fingers="view.fingers"
            :crossovers="view.crossovers"
            class="chart-piano"
          />
          <StaffThumbnail
            v-else
            :class="['chart-staff', paperClass]"
            accessible="true"
            :accessibilityLabel="view.notes.join(' ')"
          >
            <DrillStaff
              :mei="mei"
              crop
              :room="{ above: 22, below: 22 }"
              class="chart-staff-music"
            >
              <template #default="{ positions, size }">
                <Label
                  v-for="m in marks"
                  :key="m.id"
                  :text="m.text"
                  :left="(positions[m.id]?.x ?? 0) - 20"
                  :top="m.top ? 2 : size.height + 24"
                  width="40"
                  :class="m.top ? 'chart-finger' : 'chart-caption-note'"
                />
              </template>
            </DrillStaff>
          </StaffThumbnail>
        </GridLayout>
      </StackLayout>
    </Panel>

    <Panel class="chart-controls">
      <StackLayout>
        <Label text="Key" class="chart-control-title" />
        <GridLayout
          v-for="(row, r) in KEY_ROWS"
          :key="r"
          :columns="row.map(() => '*').join(', ')"
          class="chart-key-row"
        >
          <GridLayout
            v-for="(k, i) in row"
            :key="k.pc"
            :col="i"
            :class="['chart-key', { 'chart-key-on': k.pc === key }]"
            :testID="`key-${k.label}`"
            accessible="true"
            accessibilityRole="button"
            :accessibilityLabel="spoken(k.label).replace('/', ' or ')"
            :accessibilityState="k.pc === key ? 'selected' : undefined"
            @tap="key = k.pc"
          >
            <Label :text="k.label" class="chart-key-label" />
          </GridLayout>
        </GridLayout>
        <template v-if="mode !== 'degrees'">
          <Label text="Type" class="chart-control-title chart-control-gap" />
          <SegmentedControl
            :modelValue="type"
            :items="types"
            class="chart-control"
            @update:modelValue="type = $event as ChordType"
          />
          <Label text="Hand" class="chart-control-title chart-control-gap" />
          <SegmentedControl
            :modelValue="hand"
            :items="HANDS"
            class="chart-control"
            @update:modelValue="hand = $event as ChartHand"
          />
        </template>
      </StackLayout>
    </Panel>
  </StackLayout>
</template>

<style>
.chart-name-line {
  margin-top: 16;
  font-family: Figtree-Bold;
  font-size: 18;
  color: var(--ink);
}
.chart-view-panel {
  margin-top: 16;
}
.chart-degrees {
  margin-top: 16;
}
.chart-degree {
  margin: 0 3;
  padding: 8 0;
  border-radius: var(--rounded-control);
  border-width: 2;
  border-color: transparent;
}
.chart-degree-major {
  background-color: var(--accent-soft);
}
.chart-degree-minor {
  background-color: var(--track);
}
.chart-degree-diminished {
  background-color: var(--warn-soft);
}
.chart-degree-on {
  border-color: var(--accent);
}
.chart-degree-roman {
  font-family: Figtree-Bold;
  font-size: 15;
  color: var(--ink);
  horizontal-align: center;
}
.chart-degree-name {
  font-size: 12;
  color: var(--ink-2);
  horizontal-align: center;
}
.chart-piano {
  margin-top: 16;
  height: 120;
  border-top-width: 1;
  border-color: var(--piano-key-edge);
}
.chart-staff {
  margin-top: 16;
  height: 120;
}
.chart-staff-music {
  margin: 4 12;
}
.chart-finger {
  font-family: Figtree-SemiBold;
  font-size: 12;
  text-align: center;
  color: var(--ink);
}
.chart-caption-note {
  font-size: 12;
  text-align: center;
  color: var(--ink-2);
}
.chart-controls {
  margin-top: 16;
}
.chart-control-title {
  font-family: Figtree-Medium;
  font-size: 13;
  color: var(--ink-2);
}
.chart-control-gap {
  margin-top: 16;
}
.chart-control {
  margin-top: 8;
}
.chart-key-row {
  margin-top: 8;
}
.chart-key {
  height: 44;
  margin: 0 2;
  border-radius: var(--rounded-control);
  border-width: 1;
  border-color: var(--hair);
  background-color: var(--card);
}
.chart-key-label {
  horizontal-align: center;
  vertical-align: center;
  font-family: Figtree-Medium;
  font-size: 14;
  color: var(--ink);
}
.chart-key-on {
  border-color: var(--accent);
  background-color: var(--accent);
}
.chart-key-on .chart-key-label {
  font-family: Figtree-SemiBold;
  color: var(--on-accent);
}
</style>
