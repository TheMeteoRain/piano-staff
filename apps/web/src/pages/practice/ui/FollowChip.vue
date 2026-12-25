<script setup lang="ts">
// The "Follow playhead" chip (DESIGN.md, Practice sheet gestures): shown
// while the learner has scrolled the music away from following playback; a
// card pill with an accent locate icon and label, and a small chevron
// pointing to where the playhead is. Pressing it follows again.
import { Icon } from '@/shared/ui/icon'

defineProps<{ side?: 'up' | 'down' | 'left' | 'right' }>()
const emit = defineEmits<{ press: [] }>()
</script>

<template>
  <button
    type="button"
    class="inline-flex h-10 items-center gap-2 rounded-control border border-hair bg-card px-3.5 text-control font-semibold whitespace-nowrap text-accent shadow-raised pointer-fine:hover:bg-accent-soft-solid pointer-coarse:h-11"
    data-testid="follow-playhead"
    @click="emit('press')"
  >
    <Icon name="locate-fixed" :size="18" />
    Follow playhead
    <Icon v-if="side" :name="`chevron-${side}`" :size="16" class="text-ink-2" />
  </button>
</template>
