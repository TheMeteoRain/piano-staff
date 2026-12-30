<script setup lang="ts">
// Calibrating the sound (the cog of an open score and Settings › Sound): how late a sound output is,
// for the playhead to wait for it, found by a test or set by hand. In the
// test the learner taps to a click that is heard, then with the sound off to
// a playhead that is seen; the difference is the delay (core,
// calibration.ts). Each tap to the click drops a dot on a line in
// milliseconds. The test ends, and setting by hand begins, with the playhead
// and the click together, the delay applied, to fine-tune by the Stepper;
// Done keeps it, closing changes nothing. Back leaves the test or setting by
// hand for the first step, and from there goes where it was opened from
// (`onBack`), as Done then does. Taps are the pad, Space or Enter.
// Where the browser can tell the outputs apart by name, a switch remembers
// the delay of each.
import { computed, onBeforeUnmount, onMounted, ref, useTemplateRef, watch } from 'vue'
import {
  CALIBRATION_BEAT_MS as BEAT_MS,
  CALIBRATION_TAPS as TAPS,
  PREFERENCE_RANGES,
  soundDelayFrom,
  steadyOffset,
  tapOffset,
} from '@piano-staff/core'
import { useAdapters } from '@/shared/adapters'
import { allowAgain } from '@/shared/lib/allow-again'
import { whenHidden } from '@/shared/lib/app-hidden'
import { BottomSheet } from '@/shared/ui/bottom-sheet'
import { Button } from '@/shared/ui/button'
import { Stepper } from '@/shared/ui/stepper'
import { Switch } from '@/shared/ui/switch'
import type { SoundOutput } from '../model/sound-output'

const props = defineProps<{ output: SoundOutput; onBack?: () => void }>()
const open = defineModel<boolean>('open', { required: true })
const { player } = useAdapters()

const step = ref<'start' | 'hear' | 'see' | 'done' | 'adjust'>('start')
const offsets = ref<number[]>([])
const delay = ref(0)
let heard = 0
let track: ReturnType<NonNullable<typeof player.clickTrack>>
/** when the step began, so that taps meant for the one before don't count */
let since = 0

const tapping = computed(() => step.value === 'hear' || step.value === 'see')
const latest = computed(() => offsets.value.slice(-TAPS))
const progress = computed(() =>
  offsets.value.length < TAPS
    ? `${offsets.value.length} of ${TAPS} taps`
    : 'Almost there. Keep tapping evenly',
)

function silence() {
  track?.stop()
  track = undefined
}
function go(to: typeof step.value) {
  silence()
  offsets.value = []
  since = performance.now()
  if (to !== 'see' && to !== 'start') track = player.clickTrack?.(BEAT_MS)
  step.value = to
}
/** the time since the first beat: heard as the system says, or seen */
const now = () =>
  step.value === 'see'
    ? performance.now() - since - 2 * BEAT_MS
    : (track?.heardMs() ?? 0)

function tap() {
  const at = now()
  // before the first beat there is nothing to tap to
  if (at < -BEAT_MS / 4) return
  offsets.value.push(tapOffset(at))
  const steady = steadyOffset(offsets.value)
  if (steady === undefined) return
  if (step.value === 'hear') {
    heard = steady
    go('see')
  } else {
    delay.value = soundDelayFrom(heard, steady)
    go('done')
  }
}

// Space and Enter belong to the game while it is on: they neither play the
// music behind it nor, tapped once too often, press Done
function onKey(e: KeyboardEvent) {
  if (!open.value || (e.key !== ' ' && e.key !== 'Enter')) return
  // Back and Close, reached with Tab, keep their keys
  if (e.target instanceof Element && e.target.matches('[aria-label="Back"], [aria-label="Close"]'))
    return
  const settling = step.value === 'done' && performance.now() - since < 1200
  if (!tapping.value && !settling) return
  e.preventDefault()
  e.stopImmediatePropagation()
  if (tapping.value && !e.repeat) tap()
}

// the staff: four quarter notes a bar, the playhead at each on its beat
const NOTES = [60, 180, 300, 420]
const WIDTH = 480
const playhead = useTemplateRef<SVGGElement>('playhead')
let frame = 0
function draw() {
  frame = requestAnimationFrame(draw)
  // read every frame, as the reported delay settles over its readings
  const at = now() - (tapping.value ? 0 : delay.value)
  const bar = NOTES.length
  const beats = (((at / BEAT_MS + 0.5) % bar) + bar) % bar
  playhead.value?.setAttribute(
    'transform',
    `translate(${(beats / bar) * WIDTH} 0)`,
  )
}

// where a time stands on the line of dots, in percent
const FROM = -100
const TO = 500
const place = (ms: number) =>
  ((Math.min(TO, Math.max(FROM, ms)) - FROM) / (TO - FROM)) * 100

function stop() {
  silence()
  cancelAnimationFrame(frame)
}
watch(open, (on) => {
  stop()
  if (!on) return
  step.value = 'start'
  frame = requestAnimationFrame(draw)
})
whenHidden(() => (open.value = false))
onMounted(() => window.addEventListener('keydown', onKey, true))
onBeforeUnmount(() => {
  window.removeEventListener('keydown', onKey, true)
  stop()
})

const names = computed({
  get: () => props.output.naming.value,
  set: async (on) => {
    refused.value = false
    if (!on) return props.output.stopNaming()
    asking.value = true
    refused.value = !(await props.output.nameThem())
    asking.value = false
  },
})
const asking = ref(false)
const refused = ref(false)
/** By hand, with the line and the click to go by. */
function adjust() {
  delay.value = props.output.delay.value
  go('adjust')
}
function keep() {
  props.output.save(delay.value)
  if (props.onBack) props.onBack()
  else open.value = false
}
const back = computed(() =>
  step.value === 'start' ? props.onBack : () => go('start'),
)
</script>

<template>
  <BottomSheet
    v-model:open="open"
    title="Calibrate sound"
    title-class="mb-1 text-title font-bold"
    :on-back="back"
  >
    <div class="mx-auto max-w-[520px]" data-testid="calibrate">
      <template v-if="step === 'start'">
        <p class="text-body text-ink-2">
          Wireless headphones, TVs and some speakers play sound a little late,
          so the playhead runs ahead of the music. Take the test to calibrate
          your device.
        </p>
        <p class="mt-3 text-body text-ink-2">
          Use the speakers or headphones you practise with.
        </p>
        <div class="mt-5 flex items-center justify-between gap-3">
          <div>
            <p class="text-body font-semibold">Sound delay</p>
            <p v-if="output.name.value" class="text-meta text-ink-2">
              {{ output.name.value }}
            </p>
          </div>
          <p class="text-title font-bold tabular-nums">
            {{ output.delay.value }} ms
          </p>
        </div>
        <label
          v-if="output.offered.value"
          class="mt-5 flex items-center justify-between gap-3"
        >
          <span class="min-w-0">
            <span class="block text-body font-semibold"
              >Remember this for each device</span
            >
            <span class="block text-meta text-ink-2" role="status">{{
              refused
                ? `The browser didn’t give the device’s name. ${allowAgain('the microphone')}`
                : 'Uses the right delay when you switch, and tells you when a device needs the test. The browser asks for microphone permission, the only way to recognise your sound device. Nothing is ever recorded.'
            }}</span>
          </span>
          <Switch
            v-model="names"
            :disabled="asking"
            aria-label="Remember this for each device"
          />
        </label>
        <Button
          size="lg"
          label="Take the test"
          class="mt-5 w-full"
          @press="go('hear')"
        />
        <Button
          kind="ghost"
          size="lg"
          label="Adjust by hand"
          class="mt-2.5 w-full"
          @press="adjust"
        />
      </template>

      <template v-else>
        <h3 class="text-headline font-bold" aria-live="polite">
          <template v-if="step === 'hear'">Tap on every click you hear</template>
          <template v-else-if="step === 'see'"
            >Now tap as the line reaches each note</template
          >
          <template v-else-if="step === 'adjust'"
            >Match the line to the click</template
          >
          <template v-else-if="delay">Your sound is {{ delay }} ms late</template>
          <template v-else>Your sound is on time</template>
        </h3>
        <p class="mt-1 text-body text-ink-2">
          <template v-if="step === 'hear'">Closing your eyes helps.</template>
          <template v-else-if="step === 'see'"
            >There is no sound this time.</template
          >
          <template v-else-if="step === 'adjust'"
            >Raise the delay if the line reaches a note before you hear the
            click, lower it if after.</template
          >
          <template v-else
            >The line should now reach each note as it clicks. If not, adjust
            it or try again.</template
          >
        </p>

        <!-- each tap to the click, by how late it came -->
        <div
          v-if="step === 'hear'"
          class="mt-5 flex aspect-[480/104] flex-col justify-center"
          aria-hidden="true"
        >
          <div class="relative mr-6 h-px bg-hair-strong">
            <span
              v-for="ms in [0, 100, 200, 300, 400, 500]"
              :key="ms"
              class="absolute top-0 h-2 w-px bg-hair-strong"
              :style="{ left: `${place(ms)}%` }"
            >
              <span
                class="absolute top-3 left-1/2 -translate-x-1/2 text-tab whitespace-nowrap text-ink-2 tabular-nums"
                >{{ ms === 500 ? '500 ms' : ms }}</span
              >
            </span>
            <span
              v-for="(ms, i) in latest"
              :key="offsets.length - latest.length + i"
              class="absolute -top-3.5 size-3 -translate-x-1/2 rounded-full bg-accent"
              :style="{
                left: `${place(ms)}%`,
                opacity: 0.25 + (0.6 * (i + 1)) / latest.length,
              }"
            />
          </div>
        </div>
        <svg
          v-else
          :viewBox="`0 0 ${WIDTH} 104`"
          class="mt-5 block w-full text-ink"
          aria-hidden="true"
        >
          <path
            d="M0 34H480M0 44H480M0 54H480M0 64H480M0 74H480"
            stroke="currentColor"
            stroke-opacity=".45"
          />
          <g v-for="x in NOTES" :key="x" fill="currentColor">
            <ellipse :cx="x" cy="59" rx="6.6" ry="4.6" :transform="`rotate(-22 ${x} 59)`" />
            <rect :x="x + 4.9" y="24" width="1.4" height="33" />
          </g>
          <g ref="playhead" class="text-accent" fill="currentColor">
            <rect x="-1" y="14" width="2" height="76" />
            <circle cy="14" r="4" />
          </g>
        </svg>

        <template v-if="tapping">
          <button
            type="button"
            class="mt-5 grid h-28 w-full touch-manipulation place-items-center rounded-card border border-hair-strong bg-accent-soft text-title font-bold text-accent transition-[scale,background-color] duration-100 select-none active:scale-[.98]"
            data-testid="calibrate-tap"
            @pointerdown.prevent="tap"
          >
            <span>
              Tap
              <span class="block text-center text-meta font-normal text-ink-2 pointer-coarse:hidden"
                >or press Space</span
              >
            </span>
          </button>
          <p class="mt-3 text-center text-meta text-ink-2 tabular-nums" role="status">
            {{ progress }}
          </p>
        </template>
        <template v-else>
          <div class="mt-5 flex items-center justify-between gap-3">
            <p id="calibrated-delay" class="text-body font-semibold">Sound delay</p>
            <Stepper
              v-model="delay"
              v-bind="PREFERENCE_RANGES.soundDelayMs"
              :step="10"
              unit="ms"
              aria-labelledby="calibrated-delay"
            />
          </div>
          <div class="mt-5 flex gap-2.5">
            <Button
              kind="ghost"
              size="lg"
              :label="step === 'adjust' ? 'Take the test' : 'Try again'"
              class="flex-1"
              @press="go('hear')"
            />
            <Button size="lg" label="Done" class="flex-1" @press="keep" />
          </div>
        </template>
      </template>
    </div>
  </BottomSheet>
</template>
