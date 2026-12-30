<script setup lang="ts">
// Calibrating the sound (the cog of an open score and Settings › Sound), as on the
// web: how late a sound output is, for the playhead to wait for it, found by
// a test or set by hand. In the test the learner taps to a click that is
// heard, then with the sound off to a playhead that is seen; the difference
// is the delay (core, calibration.ts). Each tap to the click drops a dot on
// a line in milliseconds. The test ends, and setting by hand begins, with the
// playhead and the click together, the delay applied, to fine-tune by the
// Stepper; Done keeps it, closing changes nothing. Back leaves the test or
// setting by hand for the first step, and from there goes where it was opened
// from (`onBack`), as Done then does. The delay is remembered
// for the output by its name.
import {
  Application,
  Utils,
  type EventData,
  type TouchGestureEventData,
  type View,
} from '@nativescript/core'
import {
  cancelAnimationFrame,
  requestAnimationFrame,
} from '@nativescript/core/animation-frame'
import { computed, onUnmounted, ref, watch } from 'nativescript-vue'
import {
  CALIBRATION_BEAT_MS as BEAT_MS,
  CALIBRATION_TAPS as TAPS,
  PREFERENCE_RANGES,
  soundDelayFrom,
  steadyOffset,
  tapOffset,
} from '@piano-staff/core'
import { useAdapters } from '@/shared/adapters'
import { useLowScreen } from '@/shared/lib/low-screen'
import { BottomSheet } from '@/shared/ui/bottom-sheet'
import { Button } from '@/shared/ui/button'
import { Stepper } from '@/shared/ui/stepper'
import type { SoundOutput } from '../model/sound-output'

const props = defineProps<{
  open: boolean
  output: SoundOutput
  onBack?: () => void
}>()
const emit = defineEmits<{ 'update:open': [open: boolean] }>()
const { clicks, steadyFrames } = useAdapters()
const low = useLowScreen()

const step = ref<'start' | 'hear' | 'see' | 'done' | 'adjust'>('start')
const offsets = ref<number[]>([])
const delay = ref(0)
let heard = 0
let track: Awaited<ReturnType<typeof clicks.start>> | undefined
/** when the step began */
let since = 0
/** counts the steps, so a click asked for by one that is over is stopped */
let turn = 0

const tapping = computed(() => step.value === 'hear' || step.value === 'see')
const latest = computed(() => offsets.value.slice(-TAPS))
const progress = computed(() =>
  offsets.value.length < TAPS
    ? `${offsets.value.length} of ${TAPS} taps`
    : 'Almost there. Keep tapping evenly',
)
const title = computed(
  () =>
    ({
      start: '',
      hear: 'Tap on every click you hear',
      see: 'Now tap as the line reaches each note',
      adjust: 'Match the line to the click',
      done: delay.value
        ? `Your sound is ${delay.value} ms late`
        : 'Your sound is on time',
    })[step.value],
)
const line = computed(
  () =>
    ({
      start: '',
      hear: 'Closing your eyes helps.',
      see: 'There is no sound this time.',
      adjust:
        'Raise the delay if the line reaches a note before you hear the click, lower it if after.',
      done: 'The line should now reach each note as it clicks. If not, adjust it or try again.',
    })[step.value],
)

function silence() {
  turn++
  track?.stop()
  track = undefined
}
async function go(to: typeof step.value) {
  silence()
  offsets.value = []
  since = Date.now()
  step.value = to
  if (to === 'see' || to === 'start') return
  const mine = turn
  try {
    const started = await clicks.start(BEAT_MS)
    if (mine === turn) track = started
    else started.stop()
  } catch (error) {
    console.warn('Could not play the click', error)
  }
}
/** the time since the first beat, heard as the system says or seen; unknown
 * until the click plays */
const now = () =>
  step.value === 'see' ? Date.now() - since - 2 * BEAT_MS : track?.heardMs()

function tap(e: TouchGestureEventData) {
  if (e.action !== 'down') return
  const at = now()
  // before the first beat there is nothing to tap to
  if (at === undefined || at < -BEAT_MS / 4) return
  offsets.value.push(tapOffset(at))
  const steady = steadyOffset(offsets.value)
  if (steady === undefined) return
  if (step.value === 'hear') {
    heard = steady
    void go('see')
  } else {
    delay.value = soundDelayFrom(heard, steady)
    void go('done')
  }
}

// the staff: four quarter notes a bar, the playhead at each on its beat
const BEATS = 4
const width = ref(0)
const onLayout = (e: EventData) =>
  (width.value = Utils.layout.toDeviceIndependentPixels(
    (e.object as View).getMeasuredWidth(),
  ))
let playhead: View | undefined
const onPlayhead = (e: EventData) => (playhead = e.object as View)
let frame = 0
function draw() {
  frame = requestAnimationFrame(draw)
  const at = now()
  if (!playhead || at === undefined || step.value === 'hear') return
  const beat = (at - (tapping.value ? 0 : delay.value)) / BEAT_MS + 0.5
  playhead.translateX =
    ((((beat % BEATS) + BEATS) % BEATS) / BEATS) * width.value
}

// where a time stands on the line of dots
const FROM = -100
const TO = 500
const MARKS = [0, 100, 200, 300, 400, 500]
const place = (ms: number) =>
  ((Math.min(TO, Math.max(FROM, ms)) - FROM) / (TO - FROM)) *
  Math.max(0, width.value - 24)

let on = false
function stop() {
  if (!on) return
  on = false
  silence()
  cancelAnimationFrame(frame)
  steadyFrames.release()
  Application.off(Application.suspendEvent, close)
}
const close = () => emit('update:open', false)
watch(
  () => props.open,
  (open) => {
    stop()
    if (!open) return
    on = true
    step.value = 'start'
    steadyFrames.hold()
    frame = requestAnimationFrame(draw)
    Application.on(Application.suspendEvent, close)
  },
)
onUnmounted(stop)

/** By hand, with the line and the click to go by. */
function adjust() {
  delay.value = props.output.delay.value
  void go('adjust')
}
function keep() {
  props.output.save(delay.value)
  if (props.onBack) props.onBack()
  else close()
}
const back = computed(() =>
  step.value === 'start' ? props.onBack : () => void go('start'),
)
</script>

<template>
  <BottomSheet
    :open="open"
    title="Calibrate sound"
    :on-back="back"
    @update:open="emit('update:open', $event)"
  >
    <ScrollView>
      <StackLayout>
        <StackLayout v-if="step === 'start'">
          <Label
            text="Wireless headphones, TVs and some speakers play sound a little late, so the playhead runs ahead of the music. Take the test to calibrate your device."
            textWrap="true"
            class="cal-body"
          />
          <Label
            text="Use the speakers or headphones you practise with."
            textWrap="true"
            class="cal-body cal-gap"
          />
          <GridLayout columns="*, auto" class="cal-delay">
            <StackLayout col="0" verticalAlignment="center">
              <Label text="Sound delay" class="cal-label" />
              <Label
                v-if="output.name.value"
                :text="output.name.value"
                textWrap="true"
                class="cal-meta"
              />
            </StackLayout>
            <Label
              col="1"
              :text="`${output.delay.value} ms`"
              class="cal-value"
            />
          </GridLayout>
          <Label
            text="Remembered for each device you calibrate."
            textWrap="true"
            class="cal-meta cal-note"
          />
          <GridLayout
            :columns="low ? '*, *' : '*'"
            :rows="low ? 'auto' : 'auto, auto'"
            class="cal-actions"
          >
            <Button
              size="lg"
              label="Take the test"
              :class="{ 'cal-left': low }"
              @press="go('hear')"
            />
            <Button
              :row="low ? 0 : 1"
              :col="low ? 1 : 0"
              kind="ghost"
              size="lg"
              label="Adjust by hand"
              :class="low ? 'cal-right' : 'cal-below'"
              @press="adjust"
            />
          </GridLayout>
        </StackLayout>

        <StackLayout v-else>
          <Label :text="title" textWrap="true" class="cal-title" />
          <Label :text="line" textWrap="true" class="cal-body" />

          <GridLayout class="cal-stage" @layoutChanged="onLayout">
            <!-- each tap to the click, by how late it came -->
            <GridLayout
              v-if="step === 'hear'"
              accessibilityHidden="true"
              class="cal-fill"
            >
              <StackLayout class="cal-line" />
              <template v-for="ms in MARKS" :key="ms">
                <StackLayout class="cal-tick" :translateX="place(ms)" />
                <Label
                  :text="ms === 500 ? '500 ms' : String(ms)"
                  class="cal-mark"
                  :translateX="place(ms) - 24"
                />
              </template>
              <StackLayout
                v-for="(ms, i) in latest"
                :key="offsets.length - latest.length + i"
                class="cal-dot"
                :translateX="place(ms) - 6"
                :opacity="0.25 + (0.6 * (i + 1)) / latest.length"
              />
            </GridLayout>
            <GridLayout
              v-else
              columns="*, *, *, *"
              accessibilityHidden="true"
              class="cal-fill"
            >
              <StackLayout colSpan="4" verticalAlignment="center">
                <StackLayout
                  v-for="n in 5"
                  :key="n"
                  :class="['cal-staff', { 'cal-staff-first': n === 1 }]"
                />
              </StackLayout>
              <template v-for="n in BEATS" :key="n">
                <StackLayout :col="n - 1" class="cal-head" />
                <StackLayout :col="n - 1" class="cal-stem" />
              </template>
              <GridLayout colSpan="4" class="cal-playhead" @loaded="onPlayhead">
                <StackLayout class="cal-playhead-line" />
                <StackLayout class="cal-playhead-dot" />
              </GridLayout>
            </GridLayout>
          </GridLayout>

          <StackLayout v-if="tapping">
            <GridLayout
              :class="['cal-pad', { 'cal-pad-low': low }]"
              accessible="true"
              accessibilityRole="button"
              accessibilityLabel="Tap"
              testID="calibrate-tap"
              @touch="tap"
            >
              <Label text="Tap" class="cal-pad-text" />
            </GridLayout>
            <Label :text="progress" class="cal-meta cal-progress" />
          </StackLayout>
          <GridLayout
            v-else
            :columns="low ? '*, *' : '*'"
            :rows="low ? 'auto' : 'auto, auto'"
          >
            <GridLayout
              columns="*, auto"
              :class="['cal-row', { 'cal-left': low }]"
            >
              <Label col="0" text="Sound delay" class="cal-label" />
              <Stepper
                v-model="delay"
                col="1"
                :min="PREFERENCE_RANGES.soundDelayMs.min"
                :max="PREFERENCE_RANGES.soundDelayMs.max"
                :step="10"
                :format="(ms: number) => `${ms} ms`"
              />
            </GridLayout>
            <GridLayout
              :row="low ? 0 : 1"
              :col="low ? 1 : 0"
              columns="*, *"
              :class="['cal-actions', { 'cal-right': low }]"
            >
              <Button
                col="0"
                kind="ghost"
                size="lg"
                :label="step === 'adjust' ? 'Take the test' : 'Try again'"
                class="cal-left"
                @press="go('hear')"
              />
              <Button
                col="1"
                size="lg"
                label="Done"
                class="cal-right"
                @press="keep"
              />
            </GridLayout>
          </GridLayout>
        </StackLayout>
      </StackLayout>
    </ScrollView>
  </BottomSheet>
</template>

<style>
.cal-body {
  font-size: 15;
  color: var(--ink-2);
}
.cal-gap {
  margin-top: 12;
}
.cal-title {
  margin-bottom: 4;
  font-family: Figtree-Bold;
  font-size: 18;
  color: var(--ink);
}
.cal-label {
  font-family: Figtree-SemiBold;
  font-size: 15;
  color: var(--ink);
  vertical-align: center;
}
.cal-meta {
  font-size: 13;
  color: var(--ink-2);
}
.cal-note {
  margin-top: 6;
}
.cal-value {
  font-family: Figtree-Bold;
  font-size: 22;
  color: var(--ink);
  vertical-align: center;
}
.cal-delay,
.cal-row,
.cal-actions {
  margin-top: 20;
}
.cal-left {
  margin-right: 5;
}
.cal-right {
  margin-left: 5;
}
.cal-below {
  margin-top: 10;
}
.cal-stage {
  height: 84;
  margin-top: 16;
}
.cal-fill {
  height: 84;
}
.cal-line {
  height: 1;
  margin: 0 24 0 0;
  vertical-align: center;
  background-color: var(--hair-strong);
}
.cal-tick {
  width: 1;
  height: 8;
  margin-top: 8;
  horizontal-align: left;
  vertical-align: center;
  background-color: var(--hair-strong);
}
.cal-mark {
  width: 48;
  margin-top: 40;
  horizontal-align: left;
  vertical-align: center;
  text-align: center;
  font-size: 11;
  color: var(--ink-2);
}
.cal-dot {
  width: 12;
  height: 12;
  margin-bottom: 20;
  border-radius: 6;
  horizontal-align: left;
  vertical-align: center;
  background-color: var(--accent);
}
.cal-staff {
  height: 1;
  margin-top: 8;
  background-color: var(--hair-strong);
}
.cal-staff-first {
  margin-top: 0;
}
.cal-head {
  width: 12;
  height: 9;
  margin-top: 18;
  border-radius: 5;
  horizontal-align: center;
  vertical-align: center;
  transform: rotate(-20);
  background-color: var(--ink);
}
.cal-stem {
  width: 1.5;
  height: 28;
  margin-left: 11;
  margin-bottom: 11;
  horizontal-align: center;
  vertical-align: center;
  background-color: var(--ink);
}
.cal-playhead {
  width: 8;
  margin-left: -4;
  horizontal-align: left;
}
.cal-playhead-line {
  width: 2;
  horizontal-align: center;
  background-color: var(--accent);
}
.cal-playhead-dot {
  width: 8;
  height: 8;
  border-radius: 4;
  vertical-align: top;
  background-color: var(--accent);
}
.cal-pad {
  height: 112;
  margin-top: 16;
  border-radius: 12;
  border-width: 1;
  border-color: var(--hair-strong);
  background-color: var(--accent-soft);
}
.cal-pad-low {
  height: 72;
}
.cal-pad-text {
  horizontal-align: center;
  vertical-align: center;
  font-family: Figtree-Bold;
  font-size: 22;
  color: var(--accent);
}
.cal-progress {
  margin-top: 10;
  text-align: center;
}
</style>
