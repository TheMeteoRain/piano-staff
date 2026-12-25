<script setup lang="ts">
// The "Follow playhead" chip (DESIGN.md, Practice sheet gestures), as on
// web: shown while the learner has scrolled the music away from following
// playback; a card pill with an accent locate icon and label, and a small
// chevron pointing to where the playhead is. Pressing it follows again.
import { usePressed } from '@/shared/lib/pressed'
import { Icon } from '@/shared/ui/icon'

defineProps<{ side?: 'up' | 'down' | 'left' | 'right' }>()
const emit = defineEmits<{ press: [] }>()
const { pressed, onTouch } = usePressed()
</script>

<template>
  <StackLayout
    orientation="horizontal"
    :class="['follow-chip', { 'follow-chip-pressed': pressed }]"
    accessible="true"
    accessibilityRole="button"
    accessibilityLabel="Follow playhead"
    @tap="emit('press')"
    @touch="onTouch"
  >
    <Icon name="locate-fixed" :size="18" class="follow-chip-glyph" />
    <Label text="Follow playhead" class="follow-chip-label" />
    <Icon
      v-if="side"
      :name="`chevron-${side}`"
      :size="16"
      class="follow-chip-side"
    />
  </StackLayout>
</template>

<style>
.follow-chip {
  height: 44;
  padding: 0 14;
  border-radius: 8;
  border-width: 1;
  border-color: var(--hair);
  background-color: var(--card);
  box-shadow: var(--elevation-raised);
}
.follow-chip-pressed {
  background-color: var(--accent-soft-solid);
}
.follow-chip-glyph,
.follow-chip-label,
.follow-chip-side {
  vertical-align: center;
}
.follow-chip-glyph,
.follow-chip-label {
  color: var(--accent);
}
.follow-chip-label {
  margin-left: 8;
  font-family: Figtree-SemiBold;
  font-size: 14;
}
.follow-chip-side {
  margin-left: 8;
  color: var(--ink-2);
}
</style>
