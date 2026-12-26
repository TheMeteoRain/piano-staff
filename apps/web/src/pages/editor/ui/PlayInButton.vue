<script setup lang="ts">
// The top bar's Play it in (DESIGN.md, Score editor › Play it in; Penpot
// `Desktop / Editor · play it in · recording`): the record mark and its
// label (a 44px icon on portrait tablet). At rest it opens its popover:
// the tempo to record at (the piece's own, or slower), the split point (keys
// below it go to the lower staff), the line saying it records from the
// on-screen piano when no MIDI keyboard is connected, and Start. While it
// counts in or records it takes the accent wash and border, and a press
// stops.
import { computed, ref, useTemplateRef } from 'vue'
import { PopoverAnchor, PopoverArrow, PopoverContent, PopoverPortal, PopoverRoot } from 'reka-ui'
import { ownPress } from '@/shared/lib/own-press'
import { Button } from '@/shared/ui/button'
import { Icon } from '@/shared/ui/icon'
import { Stepper } from '@/shared/ui/stepper'
import RecordMark from './RecordMark.vue'

const props = defineProps<{
  /** counting in or recording */
  active: boolean
  /** the icon alone, 44px */
  compact: boolean
  /** the piece's written tempo at the caret, in its beat unit */
  bpm?: number
  /** a MIDI keyboard is connected */
  midi: boolean
}>()
const emit = defineEmits<{ open: []; start: []; stop: [] }>()
/** a share of the piece's tempo */
const tempo = defineModel<number>('tempo', { required: true })
/** a MIDI number: keys below it go to the lower staff */
const split = defineModel<number>('split', { required: true })

const open = ref(false)
const NAMES = ['C', 'C♯', 'D', 'D♯', 'E', 'F', 'F♯', 'G', 'G♯', 'A', 'A♯', 'B']
const keyName = (midi: number) => `${NAMES[midi % 12]}${Math.floor(midi / 12) - 1}`
const tempoText = (f: number) =>
  props.bpm ? String(Math.round(props.bpm * f)) : `${Math.round(f * 100)}%`
const tempoLine = computed(() =>
  tempo.value >= 1 ? 'The score’s own' : `${Math.round(tempo.value * 100)}% of the score’s`,
)

function press() {
  if (props.active) return emit('stop')
  open.value = !open.value
  if (open.value) emit('open')
}
function start() {
  open.value = false
  emit('start')
}
const button = useTemplateRef('button')
const onButton = ownPress(() => button.value)
</script>

<template>
  <PopoverRoot v-model:open="open">
    <PopoverAnchor as-child>
      <button
        ref="button"
        type="button"
        :aria-pressed="active"
        :aria-expanded="open"
        :aria-label="compact ? (active ? 'Stop recording' : 'Play it in') : undefined"
        :title="active ? 'Stop · Space' : 'Play it in from the caret'"
        :class="[
          'flex shrink-0 items-center justify-center gap-2 rounded-control border text-control font-semibold transition-colors duration-150',
          compact ? 'size-11' : 'h-10 px-3 pointer-coarse:h-11',
          active || open
            ? 'border-accent bg-accent-soft text-accent'
            : 'border-transparent text-ink pointer-fine:hover:bg-accent-soft',
        ]"
        data-testid="play-it-in"
        @click="press"
      >
        <RecordMark />
        <template v-if="!compact">Play it in</template>
      </button>
    </PopoverAnchor>
    <PopoverPortal>
      <PopoverContent
        side="bottom"
        align="center"
        :side-offset="12"
        :collision-padding="16"
        class="z-50 flex w-[300px] flex-col gap-4 rounded-card border border-hair bg-card p-4 text-ink shadow-raised outline-none data-[state=open]:animate-pop-in"
        @interact-outside="onButton"
        data-testid="play-it-in-popover"
      >
        <p class="text-meta text-ink-2">
          A measure of count-in on the metronome, then what you play is written from the caret.
        </p>
        <div class="flex items-center gap-3">
          <div class="min-w-0 flex-1">
            <p class="text-control font-semibold">Tempo</p>
            <p class="text-meta text-ink-2" data-testid="play-in-tempo-line">{{ tempoLine }}</p>
          </div>
          <Stepper
            v-model="tempo"
            :min="0.5"
            :max="1"
            :step="0.05"
            :format="tempoText"
            aria-label="Tempo"
          />
        </div>
        <div class="flex items-center gap-3">
          <div class="min-w-0 flex-1">
            <p class="text-control font-semibold">Split point</p>
            <p class="text-meta text-ink-2">Lower keys go to the lower staff</p>
          </div>
          <Stepper
            v-model="split"
            :min="36"
            :max="84"
            :format="keyName"
            aria-label="Split point"
          />
        </div>
        <p
          v-if="!midi"
          class="flex items-start gap-2 text-meta text-ink-2"
          data-testid="play-in-no-midi"
        >
          <Icon name="keyboard-music" :size="16" class="mt-px shrink-0" />
          No MIDI keyboard connected: it records from the on-screen piano.
        </p>
        <Button label="Start" class="w-full" data-testid="play-in-start" @press="start" />
        <PopoverArrow class="fill-card stroke-hair" :width="16" :height="8" />
      </PopoverContent>
    </PopoverPortal>
  </PopoverRoot>
</template>
