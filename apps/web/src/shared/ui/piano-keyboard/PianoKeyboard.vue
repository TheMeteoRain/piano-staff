<script setup lang="ts">
// The on-screen piano: an answer surface in drills and a display keyboard
// (chord viewer, fingering charts). Renders the keys from `from` to `to` and
// emits the pressed key with its octave ("C4", "C#4"). It fills its
// container's height. Never themed: real white and black keys in every mode
// (the piano-* tokens); `keys` tints single keys for answers and lit notes.
import { computed } from 'vue'
import { Icon } from '@/shared/ui/icon'
import { layoutKeys } from './layout'

type KeyState =
  | 'correct'
  | 'wrong'
  | 'revealed'
  | 'lit-right'
  | 'lit-left'
  | 'landmark'

const {
  from,
  to,
  labels = true,
  keys = {},
  disabled = false,
  readonly = false,
  fingers = {},
  crossovers = [],
} = defineProps<{
  /** lowest key, e.g. "C3" */
  from: string
  /** highest key, e.g. "B4" */
  to: string
  /** letter names at the bottom of the white keys; 'octaves': only the
   * C keys, with their octave ("C4"), small (the falling-notes keyboard);
   * 'c-octaves': every letter, the C keys with their octave and C4 bold
   * (the score editor) */
  labels?: boolean | 'octaves' | 'c-octaves'
  /** key states by name and octave: { C4: 'correct', 'F#4': 'wrong' } */
  keys?: Record<string, KeyState>
  disabled?: boolean
  /** display only: keys don't emit presses (chord viewer) */
  readonly?: boolean
  /** finger numbers to badge on keys, by name and octave: { C4: 1, E4: 3 } */
  fingers?: Record<string, string | number>
  /** keys where the hand shifts position in a scale (thumb-under, cross-over),
   * marked on their finger badge */
  crossovers?: string[]
}>()
const emit = defineEmits<{ press: [key: string] }>()

const layout = computed(() => layoutKeys(from, to))

// White keys take tints at 32%, black keys at 70% (lit) mixed into the key;
// a landmark (Notes on the staff) is the right-hand accent at 60%.
// A black key to play (correct, revealed) takes the accent lifted by 15%
// white, which stands out at 3.6:1 from an unlit black key.
const WHITE_STATE: Record<KeyState, string> = {
  'lit-right':
    'bg-[color-mix(in_srgb,var(--piano-lit-right)_32%,var(--piano-white-key))]',
  'lit-left':
    'bg-[color-mix(in_srgb,var(--piano-lit-left)_32%,var(--piano-white-key))]',
  correct:
    'bg-piano-white-key bg-[linear-gradient(var(--piano-correct-tint),var(--piano-correct-tint))] ring-2 ring-inset ring-piano-correct',
  wrong:
    'bg-[color-mix(in_srgb,var(--piano-wrong)_32%,var(--piano-white-key))]',
  revealed: 'bg-piano-white-key ring-2 ring-inset ring-piano-correct',
  landmark:
    'bg-[color-mix(in_srgb,var(--piano-lit-right)_60%,var(--piano-white-key))]',
}
const BLACK_STATE: Record<KeyState, string> = {
  'lit-right':
    'bg-[color-mix(in_srgb,var(--piano-lit-right)_70%,var(--piano-black-key))]',
  'lit-left':
    'bg-[color-mix(in_srgb,var(--piano-lit-left)_70%,var(--piano-black-key))]',
  correct:
    'bg-[color-mix(in_srgb,var(--piano-correct)_85%,var(--piano-white-key))] ring-2 ring-inset ring-piano-key-edge',
  wrong:
    'bg-[color-mix(in_srgb,var(--piano-wrong)_70%,var(--piano-black-key))]',
  revealed:
    'bg-piano-black-key ring-2 ring-inset ring-[color-mix(in_srgb,var(--piano-correct)_85%,var(--piano-white-key))]',
  landmark:
    'bg-[color-mix(in_srgb,var(--piano-lit-right)_85%,var(--piano-black-key))]',
}

function press(id: string) {
  if (!readonly) emit('press', id)
}
function spoken(id: string) {
  return id.replace('#', '♯')
}
</script>

<template>
  <div
    :class="[
      'relative h-full w-full touch-manipulation select-none',
      disabled && 'opacity-40',
    ]"
  >
    <div class="flex h-full gap-0.5">
      <button
        v-for="k in layout.whites"
        :key="k.id"
        type="button"
        :aria-label="spoken(k.id)"
        :aria-disabled="readonly || undefined"
        :disabled="disabled"
        :class="[
          'relative flex flex-1 items-end justify-center rounded-b-[6px] border border-t-0 border-piano-key-edge pb-2.5 text-label',
          k.name !== 'C'
            ? 'font-medium text-piano-label'
            : labels === 'c-octaves' && k.id !== 'C4'
              ? 'font-semibold text-piano-label-c'
              : 'font-bold text-piano-label-c',
          keys[k.id] ? WHITE_STATE[keys[k.id]] : 'bg-piano-white-key',
          !readonly &&
            !disabled &&
            !keys[k.id] &&
            'pointer-fine:hover:bg-piano-white-key-hover active:bg-piano-white-key-pressed pointer-fine:active:bg-piano-white-key-pressed',
          readonly ? 'cursor-default' : 'disabled:cursor-not-allowed',
        ]"
        @click="press(k.id)"
      >
        <span
          v-if="fingers[k.id] !== undefined"
          :class="[
            'absolute bottom-9 left-1/2 grid size-5 -translate-x-1/2 place-items-center rounded-full bg-piano-white-key text-[11px] font-bold text-piano-label-c shadow-knob',
            crossovers.includes(k.id) && 'ring-2 ring-piano-correct',
          ]"
        >
          <Icon
            v-if="crossovers.includes(k.id)"
            name="corner-right-up"
            :size="12"
            :stroke-width="2.5"
            class="absolute -top-4 text-piano-correct"
          />
          {{ fingers[k.id] }}
        </span>
        <span
          v-if="labels === 'octaves' && k.name === 'C'"
          aria-hidden="true"
          class="-mb-1 text-[9px] font-semibold text-piano-label"
          >{{ k.id }}</span
        >
        <span v-else-if="labels === 'c-octaves'" aria-hidden="true">{{
          k.name === 'C' ? k.id : k.name
        }}</span>
        <span v-else-if="labels === true" aria-hidden="true">{{
          k.name
        }}</span>
      </button>
    </div>
    <button
      v-for="b in layout.blacks"
      :key="b.id"
      type="button"
      :aria-label="spoken(b.id)"
      :aria-disabled="readonly || undefined"
      :disabled="disabled"
      :class="[
        'absolute top-0 h-[60%] rounded-b-xs',
        keys[b.id] ? BLACK_STATE[keys[b.id]] : 'bg-piano-black-key',
        !readonly &&
          !disabled &&
          !keys[b.id] &&
          'pointer-fine:hover:bg-piano-black-key-hover active:bg-piano-black-key-pressed pointer-fine:active:bg-piano-black-key-pressed',
        readonly ? 'cursor-default' : 'disabled:cursor-not-allowed',
      ]"
      :style="{ left: `${b.left}%`, width: `${b.width}%` }"
      @click="press(b.id)"
    >
      <span
        v-if="fingers[b.id] !== undefined"
        :class="[
          'absolute bottom-1.5 left-1/2 grid size-5 -translate-x-1/2 place-items-center rounded-full bg-piano-white-key text-[11px] font-bold text-piano-label-c shadow-knob',
          crossovers.includes(b.id) && 'ring-2 ring-piano-correct',
        ]"
      >
        <Icon
          v-if="crossovers.includes(b.id)"
          name="corner-right-up"
          :size="12"
          :stroke-width="2.5"
          class="absolute -top-4 text-piano-correct"
        />
        {{ fingers[b.id] }}
      </span>
    </button>
  </div>
</template>
