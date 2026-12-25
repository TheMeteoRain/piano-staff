<script setup lang="ts">
// The input panel (DESIGN.md, Score editor): the status line, naming where
// the caret is and how full its measure is (or the selection, or the note
// under the mouse), with the keys for what can be done next as kbd chips;
// then the on-screen piano (C2–B6 on desktop), which adds the key pressed.
// The selected note's keys are lit. On phone the line ends with an octave
// switch (‹ C4–B5 ›) that moves the two-octave piano. Its height is the
// host's.
import { Icon } from '@/shared/ui/icon'
import { PianoKeyboard } from '@/shared/ui/piano-keyboard'

export interface StatusPart {
  text: string
  /** in 700 ink */
  strong?: boolean
  /** in 600 accent (700 with strong) */
  accent?: boolean
  /** in 600 ember: a measure that doesn't add up */
  warn?: boolean
  /** what comes before it, in place of " · " (" → ") */
  sep?: string
}
export interface KeyHint {
  keys: string
  does: string
}

defineProps<{
  /** the status line's parts, shown with " · " between them */
  status: StatusPart[]
  hints: KeyHint[]
  /** keys lit, by name and octave ("A4", "C#5") */
  lit: string[]
  /** the piano's lowest and highest keys */
  from: string
  to: string
  /** phone: the octave switch, and which ways it can move */
  octaves?: { down: boolean; up: boolean }
}>()
const emit = defineEmits<{ press: [key: string]; octave: [step: -1 | 1] }>()
const SWITCH =
  'relative grid size-7 place-items-center rounded-sm text-ink disabled:opacity-40 before:absolute before:-inset-2 before:content-[""]'

</script>

<template>
  <section
    class="flex flex-col gap-2.5 rounded-card border border-hair bg-card px-4 py-3 shadow-raised"
    aria-label="Input"
  >
    <div class="flex h-[22px] items-center gap-2">
      <p class="min-w-0 truncate text-meta text-ink-2" data-testid="status-line">
        <template v-for="(part, i) in status" :key="i"
          ><template v-if="i">{{ part.sep ?? ' · ' }}</template
          ><span
            :class="[
              (part.strong || part.accent || part.warn) && (part.strong ? 'font-bold' : 'font-semibold'),
              part.warn ? 'text-warn' : part.accent ? 'text-accent' : part.strong && 'text-ink',
            ]"
            >{{ part.text }}</span
          ></template
        >
      </p>
      <ul
        class="ms-auto hidden shrink-0 items-center gap-4 @rail/shell:flex pointer-coarse:hidden"
        aria-label="Keys"
      >
        <li
          v-for="hint in hints"
          :key="hint.keys"
          class="flex items-center gap-1.5 text-label text-ink-2"
        >
          <kbd
            class="inline-flex h-5 items-center rounded-xs border border-hair-strong bg-thumb px-[5px] font-sans text-tab font-semibold text-ink-2"
            >{{ hint.keys }}</kbd
          >
          {{ hint.does }}
        </li>
      </ul>
      <div
        v-if="octaves"
        class="ms-auto flex h-7 shrink-0 items-center rounded-control border border-hair"
        role="group"
        aria-label="Piano octaves"
      >
        <button
          type="button"
          aria-label="Octave down"
          :disabled="!octaves.down"
          :class="SWITCH"
          @click="emit('octave', -1)"
        >
          <Icon name="chevron-left" :size="16" />
        </button>
        <span
          class="w-[60px] text-center text-label font-semibold text-ink tabular-nums"
          data-testid="octaves"
          >{{ from }}–{{ to }}</span
        >
        <button
          type="button"
          aria-label="Octave up"
          :disabled="!octaves.up"
          :class="SWITCH"
          @click="emit('octave', 1)"
        >
          <Icon name="chevron-right" :size="16" />
        </button>
      </div>
    </div>
    <div class="min-h-0 flex-1">
      <PianoKeyboard
        :from="from"
        :to="to"
        labels="c-octaves"
        :keys="Object.fromEntries(lit.map((k) => [k, 'correct' as const]))"
        @press="emit('press', $event)"
      />
    </div>
  </section>
</template>
