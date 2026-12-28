<script setup lang="ts">
// The "Follow playhead" chip (DESIGN.md, Practice sheet gestures): shown
// while the learner has scrolled the music away from following playback; a
// card pill with an accent locate icon and label, and a small chevron
// pointing to where the playhead is. Pressing it follows again. On a touch
// screen Place playhead stands before it: pressed, it asks for a measure,
// the next tap on the music puts the playhead there, and Cancel takes the
// place of Follow playhead meanwhile.
import { Icon } from '@/shared/ui/icon'

defineProps<{
  side?: 'up' | 'down' | 'left' | 'right'
  /** offers Place playhead */
  place?: boolean
}>()
const placing = defineModel<boolean>('placing', { default: false })
const emit = defineEmits<{ press: [] }>()

const CHIP =
  'inline-flex h-10 items-center gap-2 rounded-control border px-3.5 text-control font-semibold whitespace-nowrap shadow-raised pointer-coarse:h-11'
const CARD =
  'border-hair bg-card pointer-fine:hover:bg-accent-soft-solid active:bg-accent-soft-solid'
</script>

<template>
  <div class="flex justify-end gap-2">
    <button
      v-if="place"
      type="button"
      :class="[
        CHIP,
        placing
          ? 'border-transparent bg-accent text-on-accent'
          : [CARD, 'text-accent'],
      ]"
      :aria-pressed="placing"
      data-testid="place-playhead"
      @click="placing = !placing"
    >
      <Icon name="pointer" :size="18" />
      {{ placing ? 'Tap a measure' : 'Place playhead' }}
    </button>
    <button
      v-if="placing"
      type="button"
      :class="[CHIP, CARD, 'text-ink']"
      @click="placing = false"
    >
      Cancel
    </button>
    <button
      v-else
      type="button"
      :class="[CHIP, CARD, 'text-accent']"
      data-testid="follow-playhead"
      @click="emit('press')"
    >
      <Icon name="locate-fixed" :size="18" />
      Follow playhead
      <Icon
        v-if="side"
        :name="`chevron-${side}`"
        :size="16"
        class="text-ink-2"
      />
    </button>
  </div>
</template>
