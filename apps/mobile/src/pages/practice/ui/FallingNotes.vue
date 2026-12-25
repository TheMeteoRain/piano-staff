<script setup lang="ts">
// The falling-notes view on the phone (DESIGN.md, Falling-Notes View), in
// native views: the notes of a few seconds around the playhead sit in one
// layer at fixed places on a time line, and each frame only moves that
// layer, so the lane scrolls at the display's rate. Notes fall onto the
// on-screen piano, the right hand in the accent and the left in teal; bar
// lines carry their numbers; the loop's bars are tinted and its end is a
// line, past which notes fade; the hand that isn't the learner's to play
// (muted, or played by the app in wait mode) stays at 30% and lights no
// keys. In wait mode the keys to play take the correct tint, a pill above
// the hit line names them, and a wrong key lights in ember while it is held.
// Held upright, the keyboard keeps the four octaves with the most notes: a
// note outside them falls as a chevron at the lane's edge on its side, and a
// hint (which can be closed) says that turning the phone shows every key.
// Playback from the very start (and, with Get ready after a pause on, from
// anywhere) first plays the lead-in measure (DESIGN.md, Lead-in measure):
// the lane runs a bar ahead of the playhead, empty up to it, keys unlit,
// and a pill above the hit line counts its beats down; at rest at the start
// the lane waits at the lead-in's start.
import { computed, onUnmounted, ref, shallowRef, watch } from 'nativescript-vue'
import {
  cancelAnimationFrame,
  requestAnimationFrame,
} from '@nativescript/core/animation-frame'
import * as fpsMeter from '@nativescript/core/fps-meter'
import { CoreTypes, Utils, type EventData, type View } from '@nativescript/core'
import {
  fallingNotes,
  fallingRange,
  handsFaded,
  keyColumn,
  leadIn,
  litKeys,
  loopLabel,
  loopRange,
  midiAnswer,
  notesBetween,
  type LoadedScore,
  type PracticeState,
} from '@piano-staff/core'
import { Button } from '@/shared/ui/button'
import { Icon } from '@/shared/ui/icon'
import { PianoKeyboard } from '@/shared/ui/piano-keyboard'
import WaitPill from './WaitPill.vue'

const props = defineProps<{
  score: LoadedScore
  state: PracticeState
  /** the playhead now, read every frame */
  position: () => number
  /** percent: the note speed (100 = 120pt a second) */
  zoom: number
  /** keys the learner played wrong in wait mode, held down now */
  wrong?: number[]
}>()

// notes are laid out from BEHIND_MS before the playhead to beyond the top of
// the lane, and laid out again when the playhead has moved on by STEP_MS
const BEHIND_MS = 2000
const STEP_MS = 4000
// a lane this wide has room for every key
const WIDE = 600

const notes = computed(() =>
  fallingNotes(props.score.playback.notes, props.score.parts),
)
const longest = computed(() =>
  notes.value.reduce((m, n) => Math.max(m, n.keyMs), 0),
)
// a phone held upright shows four octaves; turned, it shows every key
const range = computed(() =>
  fallingRange(notes.value, size.value.width < WIDE ? 4 : undefined),
)
const turnHint = ref(true)
const perMs = computed(() => (0.12 * props.zoom) / 100)
const size = ref({ width: 0, height: 0 })
const onLayout = (e: { object: View }) => {
  size.value = {
    width: Utils.layout.toDeviceIndependentPixels(e.object.getMeasuredWidth()),
    height: Utils.layout.toDeviceIndependentPixels(
      e.object.getMeasuredHeight(),
    ),
  }
}

const column = (pitch: number) =>
  keyColumn(pitch, range.value.low, range.value.high)
const blackColumns = computed(() => {
  const cols = []
  for (let p = range.value.low; p <= range.value.high; p++) {
    const c = column(p)
    if (c.black) cols.push({ p, left: c.left * size.value.width, width: c.width * size.value.width })
  }
  return cols
})

// the stretch of time laid out now
const windowStart = ref(0)
watch(
  () => props.state.positionMs,
  (at) => {
    if (Math.abs(at - windowStart.value) > STEP_MS)
      windowStart.value = Math.max(0, at - BEHIND_MS)
  },
  { immediate: true },
)
const loop = computed(() =>
  props.state.loop
    ? {
        ...loopRange(props.score.playback, props.state.loop),
        label: loopLabel(props.score.playback, props.state.loop),
        start: props.score.playback.measures[props.state.loop.from - 1]!.label,
      }
    : undefined,
)
// places on the layer: later is higher, from the window's far end at 0
// (Android clips what a layer draws above its top), so the layer moves down
// by the playhead's time × speed
// the window reaches past the lane's top even just before it is laid out again
const aheadMs = computed(
  () => BEHIND_MS + STEP_MS + size.value.height / perMs.value + 1000,
)
const origin = computed(() => (windowStart.value + aheadMs.value) * perMs.value)
const at = (timeMs: number) => origin.value - timeMs * perMs.value
const shown = computed(() => {
  const from = windowStart.value
  const to = from + aheadMs.value
  const { width } = size.value
  return notesBetween(notes.value, from, to, longest.value).flatMap((n) => {
    const c = column(n.pitch)
    if (n.pitch < range.value.low || n.pitch > range.value.high) return []
    // during a lead-in the lane is empty up to the playhead
    if (props.state.leadInMs > 0 && n.timeMs < props.state.positionMs)
      return []
    const inset = c.black ? 1 : 1.5
    const hand = n.part === 'lh' ? 'lh' : 'rh'
    const top = at(n.timeMs + n.keyMs) + 3
    return [
      {
        key: `${n.timeMs}-${n.pitch}`,
        left: c.left * width + inset,
        top,
        width: c.width * width - inset * 2,
        height: Math.max(4, at(n.timeMs) - top),
        hand,
        opacity: faded.value[hand]
          ? 0.3
          : loop.value && n.timeMs >= loop.value.endMs
            ? 0.32
            : 1,
      },
    ]
  })
})
// notes on keys outside the keyboard: a chevron at their start, at the edge
// on their side
const outside = computed(() => {
  const from = windowStart.value
  const { low, high } = range.value
  return notesBetween(notes.value, from, from + aheadMs.value, longest.value)
    .filter(
      (n) =>
        (n.pitch < low || n.pitch > high) &&
        !(props.state.leadInMs > 0 && n.timeMs < props.state.positionMs),
    )
    .map((n) => {
      const hand = n.part === 'lh' ? 'lh' : 'rh'
      return {
        key: `${n.timeMs}-${n.pitch}`,
        below: n.pitch < low,
        top: at(n.timeMs) - 16,
        hand,
        opacity: faded.value[hand] ? 0.3 : 1,
      }
    })
})
const bars = computed(() =>
  props.score.playback.measures
    .filter(
      (m) =>
        m.startMs >= windowStart.value - BEHIND_MS &&
        m.startMs <= windowStart.value + aheadMs.value &&
        // the lead-in's bar stays empty and unnumbered
        !(props.state.leadInMs > 0 && m.startMs < props.state.positionMs),
    )
    .map((m) => ({ key: m.index, top: at(m.startMs), label: m.label })),
)

const faded = computed(() => handsFaded(props.state.hands))
const keys = computed(() => {
  if (props.state.leadInMs > 0) return {}
  const lit: Record<string, 'lit-right' | 'lit-left' | 'correct' | 'wrong'> =
    litKeys(notes.value, props.state.positionMs, longest.value, faded.value)
  for (const p of props.state.waiting?.pitches ?? [])
    lit[midiAnswer(p)] = 'correct'
  for (const p of props.wrong ?? []) lit[midiAnswer(p)] = 'wrong'
  return lit
})

// the lead-in: the session counts it down a few times a second, and each
// frame carries on from its last count, so the lane moves smoothly
const lead = computed(() => leadIn(props.score.playback))
let counted = { ms: 0, at: 0 }
watch(
  () => props.state.leadInMs,
  (ms) => (counted = { ms, at: Date.now() }),
)
/** how far before the playhead the lane is now */
const leadAhead = () =>
  props.state.leadInMs > 0
    ? Math.max(0, counted.ms - (Date.now() - counted.at) * props.state.tempo)
    : !props.state.playing && props.state.positionMs === 0
      ? lead.value.ms
      : 0
const beatsLeft = computed(() =>
  Math.ceil(
    props.state.leadInMs /
      leadIn(props.score.playback, props.state.positionMs).beatMs,
  ),
)
// each new count rises in (180 ms)
function tickIn(e: EventData) {
  const view = e.object as View
  view.opacity = 0
  view.translateY = 6
  void view
    .animate({
      opacity: 1,
      translate: { x: 0, y: 0 },
      duration: 180,
      curve: CoreTypes.AnimationCurve.cubicBezier(0.2, 0.8, 0.2, 1),
    })
    .catch(() => {})
}

// each frame moves the layer only: every frame while playing or counting
// in, otherwise once after the playhead, the speed or the lane's size
// changed, so a paused lane asks for no frames
const layer = shallowRef<{ nativeView: View }>()
let frame = 0
const tick = () => {
  frame = 0
  const view = layer.value?.nativeView
  if (view)
    view.translateY =
      size.value.height -
      origin.value +
      (props.position() - leadAhead()) * perMs.value
  if (props.state.playing || props.state.leadInMs > 0)
    frame = requestAnimationFrame(tick)
}
const schedule = () => {
  frame ||= requestAnimationFrame(tick)
}
watch(
  () => [props.state.positionMs, props.state.playing, props.state.leadInMs, origin.value, size.value, layer.value],
  schedule,
  { immediate: true },
)

// how smoothly it scrolls while playing, in the log, for measuring on a
// device
const meter = fpsMeter.addCallback((fps, minFps) => {
  console.log(`[practice] falling notes ${Math.round(fps)} fps (min ${Math.round(minFps ?? fps)})`)
})
watch(
  () => props.state.playing,
  (playing) => (playing ? fpsMeter.start() : fpsMeter.stop()),
  { immediate: true },
)
onUnmounted(() => {
  cancelAnimationFrame(frame)
  fpsMeter.removeCallback(meter)
  fpsMeter.stop()
})
</script>

<template>
  <GridLayout
    rows="*, 92"
    class="falling"
    accessible="true"
    accessibilityLabel="Falling notes view"
  >
    <!-- an AbsoluteLayout lets the note layer be taller than the lane (a
         GridLayout would cut it to the lane's height) -->
    <AbsoluteLayout
      row="0"
      clipToBounds="true"
      class="falling-lane"
      @layoutChanged="onLayout"
    >
      <AbsoluteLayout left="0" top="0">
        <StackLayout
          v-for="c in blackColumns"
          :key="c.p"
          :left="c.left"
          top="0"
          :width="c.width"
          :height="size.height"
          class="falling-black"
        />
      </AbsoluteLayout>
      <!-- tall enough for every note laid out: Android clips a layer's
           children to its own box -->
      <AbsoluteLayout
        ref="layer"
        left="0"
        top="0"
        :width="size.width"
        :height="(aheadMs + BEHIND_MS + longest) * perMs"
      >
        <StackLayout
          v-if="loop"
          left="0"
          :top="at(loop.endMs)"
          :width="size.width"
          :height="at(loop.startMs) - at(loop.endMs)"
          class="falling-loop"
        />
        <template v-for="b in bars" :key="b.key">
          <StackLayout
            left="0"
            :top="b.top"
            :width="size.width"
            height="1"
            class="falling-bar"
          />
          <Label
            left="4"
            :top="b.top - 15"
            :text="b.label"
            class="falling-bar-label"
          />
        </template>
        <StackLayout
          v-for="n in shown"
          :key="n.key"
          :left="n.left"
          :top="n.top"
          :width="n.width"
          :height="n.height"
          :opacity="n.opacity"
          :class="['falling-note', `falling-${n.hand}`]"
        />
        <Icon
          v-for="n in outside"
          :key="n.key"
          :name="n.below ? 'chevron-left' : 'chevron-right'"
          :size="20"
          :left="n.below ? 0 : size.width - 20"
          :top="n.top"
          :opacity="n.opacity"
          :class="`falling-out-${n.hand}`"
        />
        <StackLayout
          v-if="loop"
          left="0"
          :top="at(loop.endMs) - 1"
          :width="size.width"
          height="1.5"
          class="falling-loop-end"
        />
        <Label
          v-if="loop"
          :left="size.width - 170"
          :top="at(loop.endMs) - 12"
          :text="`Loop ${loop.label} · back to ${loop.start}`"
          class="falling-loop-pill"
        />
      </AbsoluteLayout>
      <StackLayout
        left="0"
        :top="size.height - 2"
        :width="size.width"
        class="falling-hit"
      />
    </AbsoluteLayout>
    <GridLayout
      v-if="state.leadInMs > 0"
      row="0"
      columns="auto, auto"
      class="falling-lead"
      accessible="true"
      accessibilityLiveRegion="1"
      :accessibilityLabel="`Get ready · ${beatsLeft}`"
      testID="lead-in"
    >
      <Label col="0" text="Get ready · " class="falling-lead-text" />
      <Label
        :key="beatsLeft"
        col="1"
        :text="String(beatsLeft)"
        class="falling-lead-text falling-lead-beats"
        @loaded="tickIn"
      />
    </GridLayout>
    <WaitPill
      v-else-if="state.waiting"
      row="0"
      :stop="state.waiting"
      verticalAlignment="bottom"
      class="falling-wait"
    />
    <GridLayout
      v-else-if="turnHint && range.octaves > (range.high - range.low) / 12"
      row="0"
      columns="*, auto"
      verticalAlignment="bottom"
      class="falling-turn"
    >
      <StackLayout col="0" verticalAlignment="center">
        <Label
          :text="`This piece spans ${range.octaves} octaves`"
          class="falling-turn-title"
        />
        <Label text="Turn your phone to see every key" class="falling-turn-text" />
      </StackLayout>
      <Button
        col="1"
        kind="icon-plain"
        size="touch"
        icon="x"
        label="Dismiss"
        @press="turnHint = false"
      />
    </GridLayout>
    <PianoKeyboard
      row="1"
      :from="range.from"
      :to="range.to"
      :keys="keys"
      :labels="false"
      readonly
    />
  </GridLayout>
</template>

<style>
.falling {
  background-color: var(--thumb);
}
.ns-dark .falling {
  background-color: var(--card);
}
.falling-black {
  background-color: var(--ground);
}
.falling-loop {
  background-color: var(--lane-loop);
}
.falling-bar {
  background-color: var(--hair-strong);
}
.falling-bar-label {
  font-family: Figtree-Medium;
  font-size: 11;
  color: var(--ink-2);
}
.falling-note {
  border-radius: 4;
}
.falling-rh {
  background-color: var(--accent);
}
.falling-lh {
  background-color: var(--hand-left);
}
.falling-loop-end {
  background-color: var(--accent);
}
.falling-loop-pill {
  height: 24;
  padding: 0 8;
  border-radius: 6;
  border-width: 1;
  border-color: var(--hair);
  background-color: var(--card);
  font-family: Figtree-Bold;
  font-size: 12;
  color: var(--accent);
}
.falling-out-rh {
  color: var(--accent);
}
.falling-out-lh {
  color: var(--hand-left);
}
.falling-turn {
  margin: 0 16 28 16;
  padding: 4 4 4 14;
  border-radius: 8;
  border-width: 1;
  border-color: var(--hair);
  background-color: var(--card);
  box-shadow: var(--elevation-rest);
}
.falling-turn-title {
  font-family: Figtree-SemiBold;
  font-size: 13;
  color: var(--ink);
}
.falling-turn-text {
  font-size: 13;
  color: var(--ink-2);
}
.falling-wait {
  margin-bottom: 20;
}
.falling-lead {
  height: 44;
  margin-bottom: 24;
  padding: 0 16;
  border-radius: 8;
  border-width: 1;
  border-color: var(--hair);
  background-color: var(--card);
  box-shadow: var(--elevation-raised);
  horizontal-align: center;
  vertical-align: bottom;
}
.falling-lead-text {
  vertical-align: center;
  font-family: Figtree-SemiBold;
  font-size: 15;
  color: var(--ink);
}
.falling-lead-beats {
  color: var(--accent);
}
.falling-hit {
  height: 2;
  background-color: var(--accent);
}
</style>
