<script setup lang="ts">
// What a practice tool's bottom sheet holds (Penpot "Phone / Practice · loop
// tool"): the loop's bars with steppers and "At playhead", its switch,
// the empty measure before each round and the transport; the tempo on a slider
// with − and + in steps of 5%, counted in the score's beat unit; the
// hands, worded by what the learner does (Hear, or
// with wait mode on, You play), with the wait mode switch where the phone
// has MIDI. Bar numbers are the score's own.
import { computed } from 'nativescript-vue'
import {
  metronomeChoices,
  TEMPO_MAX,
  TEMPO_MIN,
  TEMPO_STEP,
  barAt,
  beatUnitName,
  loopLabel,
  metronomeLine,
  noHandsLine,
  type Hands,
  type LoopBars,
  type MarkedBeat,
  type Metronome,
  type Practice,
  type PracticeState,
} from '@piano-staff/core'
import { Button } from '@/shared/ui/button'
import { usePreference } from '@/shared/lib/preferences'
import { SegmentedControl } from '@/shared/ui/segmented'
import { Stepper } from '@/shared/ui/stepper'
import { Switch } from '@/shared/ui/switch'
import type { Tool } from './PlayerPanel.vue'

const props = defineProps<{
  tool: Tool
  session: Practice
  state: PracticeState
  draft: LoopBars
  marked?: MarkedBeat
  /** the piece has a right and a left hand */
  hasHands: boolean
  staves: number
  /** the hands tool offers wait mode */
  waitOffered?: boolean
}>()
const emit = defineEmits<{ draft: [bars: LoopBars]; done: [] }>()

// --- loop
const measures = computed(() => props.session.score.measures)
const bars = computed(() => props.state.loop ?? props.draft)
const count = computed(() => bars.value.to - bars.value.from + 1)
const label = (index: number) => measures.value[index - 1]?.label ?? ''
function setBars(next: LoopBars) {
  emit('draft', next)
  if (props.state.loop) props.session.setLoop(next)
}
const from = computed({
  get: () => bars.value.from,
  set: (v: number) => setBars({ from: v, to: bars.value.to }),
})
const to = computed({
  get: () => bars.value.to,
  set: (v: number) => setBars({ from: bars.value.from, to: v }),
})
const playheadBar = () => barAt(measures.value, props.state.positionMs).index
const on = computed({
  get: () => props.state.loop !== null,
  set: (value: boolean) => props.session.setLoop(value ? bars.value : null),
})
// an empty measure before every round, whichever loop is on
const leadIn = usePreference('loopLeadIn')

// --- tempo
const percent = computed(() => Math.round(props.state.tempo * 100))
/** The slider counts in steps, as Android's has whole numbers only. */
function slide(steps: number) {
  if (steps !== Math.round(props.state.tempo / TEMPO_STEP))
    props.session.setTempo(steps * TEMPO_STEP)
}

// --- metronome
const clicks = computed({
  get: () => props.state.metronome,
  set: (value: string) => props.session.setMetronome(value as Metronome),
})
const clicksLine = computed(() =>
  metronomeLine(props.state.metronome, props.state.tempo, props.marked),
)

// --- hands
const HANDS = [
  { value: 'lh', label: 'Left' },
  { value: 'both', label: 'Both' },
  { value: 'rh', label: 'Right' },
]
const hands = computed({
  get: () => props.state.hands,
  set: (value: string) => props.session.setHands(value as Hands),
})
const wait = computed({
  get: () => props.state.wait,
  set: (on: boolean) => props.session.setWait(on),
})
const caption = computed(() => {
  if (!props.hasHands) return noHandsLine(props.staves)
  if (!props.state.wait) return undefined
  const other = props.state.hands === 'rh' ? 'left' : 'right'
  if (props.state.hands === 'both')
    return 'The app waits for every note and stays silent'
  return props.state.appSound
    ? `The app plays the ${other} hand`
    : `App sound is off, so the ${other} hand stays silent`
})
</script>

<template>
  <StackLayout v-if="tool === 'loop'">
    <GridLayout columns="*, auto, auto" class="ts-head">
      <StackLayout col="0">
        <Label
          :text="`${count} ${count === 1 ? 'measure' : 'measures'}`"
          class="ts-meta"
        />
        <Label
          :text="
            count === 1
              ? `Measure ${label(bars.from)}`
              : `Measures ${loopLabel(session.score, bars)}`
          "
          class="ts-title"
        />
      </StackLayout>
      <!-- the label and the switch are one control -->
      <StackLayout
        col="1"
        colSpan="2"
        orientation="horizontal"
        accessible="true"
        accessibilityRole="switch"
        accessibilityLabel="Loop these measures"
        :accessibilityState="on ? 'checked' : 'unchecked'"
        @tap="on = !on"
      >
        <Label :text="on ? 'On' : 'Off'" class="ts-meta ts-switch-label" />
        <Switch :model-value="on" isUserInteractionEnabled="false" />
      </StackLayout>
    </GridLayout>
    <GridLayout
      v-for="row in ['from', 'to'] as const"
      :key="row"
      columns="100, auto, *"
      class="ts-row"
    >
      <Label
        col="0"
        :text="row === 'from' ? 'Start measure' : 'End measure'"
        class="ts-row-label"
      />
      <Stepper
        v-if="row === 'from'"
        v-model="from"
        col="1"
        :min="1"
        :max="to"
        :step="1"
        :format="label"
      />
      <Stepper
        v-else
        v-model="to"
        col="1"
        :min="from"
        :max="measures.length"
        :step="1"
        :format="label"
      />
      <Label
        col="2"
        text="At playhead"
        class="ts-link"
        accessibilityRole="button"
        :accessibilityLabel="`Set the ${row === 'from' ? 'start' : 'end'} measure at the playhead`"
        @tap="
          row === 'from'
            ? (from = Math.min(playheadBar(), to))
            : (to = Math.max(playheadBar(), from))
        "
      />
    </GridLayout>
    <GridLayout
      columns="*, auto"
      class="ts-lead"
      accessible="true"
      accessibilityRole="switch"
      accessibilityLabel="Empty measure first"
      :accessibilityState="leadIn ? 'checked' : 'unchecked'"
      @tap="leadIn = !leadIn"
    >
      <StackLayout col="0" verticalAlignment="center">
        <Label text="Empty measure first" class="ts-now-title" />
        <Label
          text="Time to get ready before each round"
          textWrap="true"
          class="ts-meta"
        />
      </StackLayout>
      <Switch
        col="1"
        :model-value="leadIn"
        isUserInteractionEnabled="false"
        verticalAlignment="center"
      />
    </GridLayout>
    <GridLayout columns="auto, *, auto" class="ts-now">
      <Button
        col="0"
        kind="play"
        size="lg"
        :playing="state.playing"
        :label="state.playing ? 'Pause' : 'Play'"
        class="ts-play"
        @press="session.toggle()"
      />
      <StackLayout col="1" class="ts-now-text">
        <Label
          :text="
            state.playing
              ? state.loop
                ? 'Playing the loop'
                : 'Playing'
              : 'Paused'
          "
          class="ts-now-title"
        />
        <Label
          :text="`Measure ${session.bar().label}${marked ? ` · ${Math.round(marked.bpm * state.tempo)} bpm` : ''}`"
          class="ts-meta"
        />
      </StackLayout>
      <Button
        col="2"
        kind="ghost"
        size="touch"
        label="Done"
        @press="emit('done')"
      />
    </GridLayout>
  </StackLayout>

  <StackLayout v-else-if="tool === 'tempo'">
    <Label text="Tempo" class="ts-title" />
    <GridLayout columns="auto, *" class="ts-tempo">
      <Label
        col="0"
        :text="
          marked ? String(Math.round(marked.bpm * state.tempo)) : `${percent}%`
        "
        class="ts-numeral"
      />
      <StackLayout col="1" class="ts-tempo-text">
        <Label
          v-if="marked"
          :text="`${percent}% of ${Math.round(marked.bpm)}`"
          class="ts-tempo-share"
        />
        <Label
          :text="
            marked
              ? `marked tempo, ${beatUnitName(marked.quarters)} notes per minute`
              : 'of the written tempo'
          "
          class="ts-meta"
        />
      </StackLayout>
    </GridLayout>
    <GridLayout columns="44, *, 44" class="ts-speed">
      <Button
        kind="icon-plain"
        icon="minus"
        label="Slower"
        :disabled="percent <= TEMPO_MIN * 100"
        @press="session.setTempo(state.tempo - TEMPO_STEP)"
      />
      <StackLayout col="1">
        <Slider
          :value="Math.round(state.tempo / TEMPO_STEP)"
          :minValue="Math.round(TEMPO_MIN / TEMPO_STEP)"
          :maxValue="Math.round(TEMPO_MAX / TEMPO_STEP)"
          accessibilityLabel="Tempo"
          class="ts-slider"
          @valueChange="slide(Math.round($event.value))"
        />
        <GridLayout columns="*, *, *" class="ts-scale">
          <Label :text="`${TEMPO_MIN * 100}%`" class="ts-mark" />
          <Label
            col="1"
            :text="`${((TEMPO_MIN + TEMPO_MAX) / 2) * 100}%`"
            textAlignment="center"
            class="ts-mark"
          />
          <Label
            col="2"
            :text="`${TEMPO_MAX * 100}%`"
            textAlignment="right"
            class="ts-mark"
          />
        </GridLayout>
      </StackLayout>
      <Button
        col="2"
        kind="icon-plain"
        icon="plus"
        label="Faster"
        :disabled="percent >= TEMPO_MAX * 100"
        @press="session.setTempo(state.tempo + TEMPO_STEP)"
      />
    </GridLayout>
  </StackLayout>

  <StackLayout v-else-if="tool === 'metronome'">
    <Label text="Metronome" class="ts-title" />
    <SegmentedControl
      v-model="clicks"
      :items="metronomeChoices(marked)"
      fill
      class="ts-hands"
    />
    <Label :text="clicksLine" textWrap="true" class="ts-meta ts-note" />
    <Button kind="ghost" label="Done" class="ts-done" @press="emit('done')" />
  </StackLayout>

  <StackLayout v-else>
    <Label :text="state.wait ? 'You play' : 'Hear'" class="ts-title" />
    <SegmentedControl
      v-model="hands"
      :items="HANDS"
      :isEnabled="hasHands"
      :class="['ts-hands', { 'ts-off': !hasHands }]"
    />
    <Label
      v-if="caption"
      :text="caption"
      textWrap="true"
      class="ts-meta ts-note"
    />
    <GridLayout
      v-if="waitOffered"
      columns="*, auto"
      class="ts-wait"
      accessible="true"
      accessibilityRole="switch"
      accessibilityLabel="Wait mode"
      :accessibilityState="wait ? 'checked' : 'unchecked'"
      @tap="wait = !wait"
    >
      <StackLayout col="0" verticalAlignment="center">
        <Label text="Wait mode" class="ts-now-title" />
        <Label
          :text="
            state.wait && state.waitPaused
              ? 'Paused: no MIDI keyboard connected'
              : 'Stops at each note until you play it'
          "
          textWrap="true"
          class="ts-meta"
        />
      </StackLayout>
      <Switch
        col="1"
        :model-value="wait"
        isUserInteractionEnabled="false"
        verticalAlignment="center"
      />
    </GridLayout>
    <Button kind="ghost" label="Done" class="ts-done" @press="emit('done')" />
  </StackLayout>
</template>

<style>
.ts-head {
  padding-bottom: 10;
}
.ts-meta {
  font-size: 13;
  color: var(--ink-2);
}
.ts-title {
  font-family: Figtree-Bold;
  font-size: 20;
  letter-spacing: -0.015;
  color: var(--ink);
}
.ts-switch-label {
  margin-right: 10;
  vertical-align: center;
}
.ts-row {
  height: 60;
  border-top-width: 1;
  border-color: var(--hair);
}
.ts-row-label {
  font-size: 15;
  color: var(--ink-2);
  vertical-align: center;
}
.ts-link {
  font-family: Figtree-SemiBold;
  font-size: 14;
  color: var(--accent);
  text-align: right;
  vertical-align: center;
}
.ts-lead {
  padding: 10 0;
  border-top-width: 1;
  border-color: var(--hair);
}
.ts-now {
  padding-top: 12;
  border-top-width: 1;
  border-color: var(--hair);
}
.ts-play {
  width: 48;
  height: 48;
  border-radius: 24;
}
.ts-now-text {
  margin-left: 12;
  vertical-align: center;
}
.ts-now-title {
  font-family: Figtree-SemiBold;
  font-size: 15;
  color: var(--ink);
}
.ts-tempo {
  margin: 10 0 14 0;
}
.ts-numeral {
  font-family: Figtree-Bold;
  font-size: 36;
  letter-spacing: -0.03;
  color: var(--ink);
  vertical-align: center;
}
.ts-tempo-text {
  margin-left: 12;
  vertical-align: center;
}
.ts-tempo-share {
  font-family: Figtree-SemiBold;
  font-size: 13;
  color: var(--ink);
}
.ts-speed {
  margin-bottom: 8;
}
.ts-slider {
  height: 44;
  color: var(--accent);
  background-color: var(--accent);
}
.ts-scale {
  margin: 0 16;
}
.ts-mark {
  font-size: 11;
  color: var(--ink-2);
}
.ts-done {
  margin-top: 16;
  horizontal-align: right;
}
.ts-hands {
  margin-top: 12;
}
.ts-off {
  opacity: 0.4;
}
.ts-wait {
  margin-top: 14;
  padding: 12 0;
  border-top-width: 1;
  border-color: var(--hair);
}
.ts-note {
  margin-top: 10;
}
</style>
