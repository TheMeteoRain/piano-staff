<script setup lang="ts">
// One flash card on white paper, as on the web (FEATURES.md › Flash cards).
// The front shows the notation alone; turned over (a half turn on its
// vertical axis, 420ms in one ease, with depth: Android's camera is set
// back so the card turns rather than swelling out of frame) the back keeps
// the notation,
// smaller, over the answer: a key's major, relative minor and accidentals,
// or a note's name, its place on the staff and a small keyboard with its key
// lit ("Your landmark" under the name when it is one of the learner's). Both
// faces are laid out from the start, so the back's staff is drawn before the
// turn reaches it. A tap on the card turns it either way. A new card slides
// in from the right.
import { computed, ref, watch } from 'nativescript-vue'
import {
  CoreTypes,
  Screen,
  type EventData,
  type View,
} from '@nativescript/core'
import { requestAnimationFrame } from '@nativescript/core/animation-frame'
import {
  KEY_SIGNATURES,
  accidentalCount,
  clefOf,
  flashCardMei,
  majorKey,
  staffPlace,
  type DrillId,
} from '@piano-staff/core'
import { DrillStaff } from '@/entities/drill'
import { PianoKeyboard } from '@/shared/ui/piano-keyboard'

const props = defineProps<{
  drill: DrillId
  item: string
  flipped: boolean
  landmark?: boolean
}>()
defineEmits<{ turn: [] }>()

const keys = computed(() => props.drill.startsWith('keys'))
const mei = computed(() => flashCardMei(props.drill, props.item))
const key = computed(() =>
  keys.value ? KEY_SIGNATURES.find((k) => k.key.id === props.item) : undefined,
)
const clef = computed(() => clefOf(props.drill, props.item))
const place = computed(() => staffPlace(props.item, clef.value))
const octave = computed(() => props.item.slice(-1))

const front = computed(() =>
  keys.value
    ? `Key signature with ${accidentalCount(majorKey(props.item))}. Which key is this?`
    : `A note on the ${clef.value} staff. Which note is this?`,
)
const back = computed(() =>
  key.value
    ? `${key.value.major}, relative minor ${key.value.minor}`
    : `${props.item}, the ${place.value}`,
)

// the face showing: it changes half way through the turn
const face = ref<'front' | 'back'>(props.flipped ? 'back' : 'front')
let card: View | undefined
const EASE_OUT = CoreTypes.AnimationCurve.cubicBezier(0.2, 0.8, 0.2, 1)
const TURN_MS = 420
// a camera this far back (in dp, as Android's own guides set it) keeps the
// near edge of the turning card inside the screen
const CAMERA = 8000

/** cubic-bezier(.2,.8,.2,1) at time share t: its progress share */
function easeOut(t: number) {
  // the curve's x for a parameter u, solved for u by bisection
  const at = (u: number, a: number, b: number) =>
    3 * a * u * (1 - u) ** 2 + 3 * b * u * u * (1 - u) + u ** 3
  let lo = 0
  let hi = 1
  for (let i = 0; i < 24; i++) {
    const mid = (lo + hi) / 2
    if (at(mid, 0.2, 0.2) < t) lo = mid
    else hi = mid
  }
  return at((lo + hi) / 2, 0.8, 1)
}

function loaded(e: EventData) {
  card = e.object as View
  if (__ANDROID__)
    (
      card.nativeViewProtected as android.view.View | undefined
    )?.setCameraDistance(CAMERA * Screen.mainScreen.scale)
  card.translateX = 64
  card.opacity = 0
  void card
    .animate({
      translate: { x: 0, y: 0 },
      opacity: 1,
      duration: 300,
      curve: EASE_OUT,
    })
    .catch(() => {})
}

// each frame sets the turn's angle; past half way the other face shows,
// drawn from -90° so it reads the right way round
let turning = 0
watch(
  () => props.flipped,
  (flipped) => {
    const view = card
    const to = flipped ? 'back' : 'front'
    if (!view) return (face.value = to)
    const turn = ++turning
    const start = Date.now()
    const frame = () => {
      if (turn !== turning) return
      const t = Math.min(1, (Date.now() - start) / TURN_MS)
      const angle = 180 * easeOut(t)
      if (angle >= 90) face.value = to
      view.rotateY = angle < 90 ? angle : angle - 180
      if (t < 1) requestAnimationFrame(frame)
    }
    requestAnimationFrame(frame)
  },
)
const capital = (s: string) => s.charAt(0).toUpperCase() + s.slice(1)
</script>

<template>
  <GridLayout
    class="paper flash-card"
    accessible="true"
    accessibilityRole="button"
    :accessibilityLabel="flipped ? back : front"
    testID="flash-card"
    @loaded="loaded"
    @tap="$emit('turn')"
  >
    <DrillStaff
      :mei="mei"
      :visibility="face === 'front' ? 'visible' : 'hidden'"
      :class="keys ? 'flash-front-keys' : 'flash-front-note'"
    />
    <StackLayout
      :visibility="face === 'back' ? 'visible' : 'hidden'"
      verticalAlignment="center"
      class="flash-back"
    >
      <DrillStaff
        :mei="mei"
        crop
        :class="keys ? 'flash-back-keys' : 'flash-back-note'"
      />
      <template v-if="key">
        <Label :text="key.major" class="flash-major" />
        <Label :text="key.minor" class="flash-minor" />
        <Label :text="key.accidentals" class="flash-detail" />
      </template>
      <template v-else>
        <Label :text="item" class="flash-note" />
        <Label :text="capital(place)" class="flash-detail" />
        <Label v-if="landmark" text="Your landmark" class="flash-landmark" />
        <PianoKeyboard
          :from="`C${octave}`"
          :to="`B${octave}`"
          readonly
          :labels="false"
          :keys="{ [item]: 'lit-right' }"
          class="flash-piano"
        />
      </template>
    </StackLayout>
  </GridLayout>
</template>

<style>
.flash-card {
  height: 300;
  border-radius: var(--rounded-card);
  border-width: 1;
  border-color: var(--hair);
  background-color: var(--card);
  box-shadow: var(--elevation-raised);
}
.flash-front-note {
  height: 200;
  margin: 0 20;
}
.flash-front-keys {
  height: 180;
  margin: 0 24;
}
.flash-back {
  padding: 0 24;
}
.flash-back-note {
  height: 76;
}
.flash-back-keys {
  height: 84;
}
.flash-major {
  margin-top: 20;
  font-family: Figtree-Bold;
  font-size: 28;
  letter-spacing: -0.015;
  color: var(--ink);
  horizontal-align: center;
}
.flash-minor {
  margin-top: 6;
  font-family: Figtree-Medium;
  font-size: 18;
  color: var(--ink-2);
  horizontal-align: center;
}
.flash-note {
  margin-top: 12;
  font-family: Figtree-Bold;
  font-size: 40;
  letter-spacing: -0.025;
  color: var(--ink);
  horizontal-align: center;
}
.flash-detail {
  margin-top: 6;
  font-size: 15;
  color: var(--ink-2);
  horizontal-align: center;
}
.flash-landmark {
  margin-top: 2;
  font-family: Figtree-SemiBold;
  font-size: 13;
  color: var(--accent);
  horizontal-align: center;
}
.flash-piano {
  margin-top: 12;
  width: 260;
  height: 52;
  border-top-width: 1;
  border-color: var(--piano-key-edge);
  horizontal-align: center;
}
</style>
