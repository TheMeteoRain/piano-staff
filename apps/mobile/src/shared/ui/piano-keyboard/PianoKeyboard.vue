<script setup lang="ts">
// The on-screen piano: an answer surface in drills and a display keyboard
// (chord viewer, fingering charts), the same as the web one. Renders the keys
// from `from` to `to` and emits the pressed key with its octave ("C4",
// "C#4"). Never themed: real white and black keys in every mode (the piano-*
// tokens); `keys` tints single keys for answers and lit notes. It fills the
// height its parent gives it (180pt by default).
import { computed, ref } from 'nativescript-vue'
import type { TouchGestureEventData } from '@nativescript/core'
import { Icon } from '../icon'
import { BLACK_SPAN, keyboardLayout, UNITS } from './layout'

type KeyState =
  'correct' | 'wrong' | 'revealed' | 'lit-right' | 'lit-left' | 'landmark'

const props = withDefaults(
  defineProps<{
    /** lowest key, e.g. "C3" */
    from: string
    /** highest key, e.g. "B4" */
    to: string
    /** letter names at the bottom of the white keys */
    labels?: boolean
    /** key states by name and octave: { C4: 'correct', 'F#4': 'wrong' } */
    keys?: Record<string, KeyState>
    disabled?: boolean
    /** display only: keys don't emit presses (chord viewer) */
    readonly?: boolean
    /** finger numbers to badge on keys, by name and octave: { C4: 1, E4: 3 } */
    fingers?: Record<string, string | number>
    /** keys where the hand shifts position in a scale (thumb-under,
     * cross-over), marked on their finger badge */
    crossovers?: string[]
  }>(),
  {
    labels: true,
    keys: () => ({}),
    fingers: () => ({}),
    crossovers: () => [],
  },
)
const emit = defineEmits<{ press: [key: string] }>()

const layout = computed(() => keyboardLayout(props.from, props.to))
const columns = computed(() => Array(layout.value.columns).fill('*').join(','))

const pressedKey = ref<string>()
function touch(id: string, e: TouchGestureEventData) {
  if (props.readonly) return
  if (e.action === 'down') pressedKey.value = id
  else if (e.action === 'up' || e.action === 'cancel')
    pressedKey.value = undefined
}
function press(id: string) {
  if (!props.readonly) emit('press', id)
}
const keyClass = (id: string) => [
  props.keys[id] && `key-${props.keys[id]}`,
  { 'key-pressed': pressedKey.value === id && !props.keys[id] },
]
const spoken = (id: string) => id.replace('#', '♯')
</script>

<template>
  <GridLayout
    :columns="columns"
    rows="6*, 4*"
    :class="['piano', { 'piano-disabled': disabled }]"
    :isEnabled="!disabled"
  >
    <GridLayout
      v-for="k in layout.whites"
      :key="k.id"
      row="0"
      rowSpan="2"
      :col="k.col"
      :colSpan="UNITS"
      :class="['white-key', ...keyClass(k.id)]"
      accessible="true"
      accessibilityRole="button"
      :accessibilityLabel="spoken(k.id)"
      @tap="press(k.id)"
      @touch="touch(k.id, $event)"
    >
      <StackLayout class="key-tint" />
      <StackLayout
        v-if="fingers[k.id] !== undefined"
        class="finger finger-white"
      >
        <Icon
          v-if="crossovers.includes(k.id)"
          name="corner-right-up"
          :size="12"
          class="finger-cross"
        />
        <Label
          :text="String(fingers[k.id])"
          :class="[
            'finger-badge',
            { 'finger-shift': crossovers.includes(k.id) },
          ]"
        />
      </StackLayout>
      <Label
        v-if="labels"
        :text="k.name"
        :class="['key-label', { 'key-label-c': k.name === 'C' }]"
      />
    </GridLayout>
    <GridLayout
      v-for="k in layout.blacks"
      :key="k.id"
      row="0"
      :col="k.col"
      :colSpan="BLACK_SPAN"
      :class="['black-key', ...keyClass(k.id)]"
      accessible="true"
      accessibilityRole="button"
      :accessibilityLabel="spoken(k.id)"
      @tap="press(k.id)"
      @touch="touch(k.id, $event)"
    >
      <StackLayout class="key-tint" />
      <StackLayout
        v-if="fingers[k.id] !== undefined"
        class="finger finger-black"
      >
        <Icon
          v-if="crossovers.includes(k.id)"
          name="corner-right-up"
          :size="12"
          class="finger-cross"
        />
        <Label
          :text="String(fingers[k.id])"
          :class="[
            'finger-badge',
            { 'finger-shift': crossovers.includes(k.id) },
          ]"
        />
      </StackLayout>
    </GridLayout>
  </GridLayout>
</template>

<style>
.piano {
  height: 180;
}
.piano-disabled {
  opacity: 0.4;
}
.white-key {
  margin: 0 1;
  border-width: 0 1 1 1;
  border-color: var(--piano-key-edge);
  border-radius: 0 0 6 6;
  background-color: var(--piano-white-key);
}
.black-key {
  border-radius: 0 0 4 4;
  background-color: var(--piano-black-key);
}
.white-key.key-pressed {
  background-color: var(--piano-white-key-pressed);
}
.black-key.key-pressed {
  background-color: var(--piano-black-key-pressed);
}
.white-key .key-tint {
  border-radius: 0 0 5 5;
}
.black-key .key-tint {
  border-radius: 0 0 4 4;
}
.key-tint {
  opacity: 0;
}
.key-label {
  margin-bottom: 10;
  horizontal-align: center;
  vertical-align: bottom;
  font-family: Figtree-Medium;
  font-size: 12;
  color: var(--piano-label);
}
.key-label-c {
  font-family: Figtree-Bold;
  color: var(--piano-label-c);
}

/* answers and lit notes: the state colour mixed into the key (white keys
   32%, black keys 70%, a correct black key 55%), light values in every theme */
.key-correct .key-tint,
.key-wrong .key-tint,
.key-lit-right .key-tint,
.key-lit-left .key-tint {
  opacity: 0.32;
}
.black-key.key-wrong .key-tint,
.black-key.key-lit-right .key-tint,
.black-key.key-lit-left .key-tint {
  opacity: 0.7;
}
.black-key.key-correct .key-tint {
  opacity: 0.55;
}
.white-key.key-correct .key-tint {
  background-color: var(--piano-correct-tint);
  opacity: 1;
}
.black-key.key-correct .key-tint {
  background-color: var(--piano-correct);
}
.key-wrong .key-tint {
  background-color: var(--piano-wrong);
}
.key-lit-right .key-tint,
.key-landmark .key-tint {
  background-color: var(--piano-lit-right);
}
/* a landmark (Notes on the staff) is the right-hand accent at 60% */
.key-landmark .key-tint {
  opacity: 0.6;
}
.key-lit-left .key-tint {
  background-color: var(--piano-lit-left);
}
.white-key.key-correct,
.white-key.key-revealed {
  border-width: 2;
  border-color: var(--piano-correct);
}
.black-key.key-correct,
.black-key.key-revealed {
  border-width: 2;
  border-color: var(--piano-key-edge);
}

/* fingering badges (chord chart, scales) */
.finger {
  horizontal-align: center;
  vertical-align: bottom;
}
.finger-white {
  margin-bottom: 36;
}
.finger-black {
  margin-bottom: 6;
}
.finger-cross {
  horizontal-align: center;
  color: var(--piano-correct);
}
.finger-badge {
  width: 20;
  height: 20;
  border-radius: 10;
  background-color: var(--piano-white-key);
  box-shadow: var(--elevation-knob);
  text-align: center;
  font-family: Figtree-Bold;
  font-size: 11;
  color: var(--piano-label-c);
}
.finger-shift {
  border-width: 2;
  border-color: var(--piano-correct);
}
</style>
