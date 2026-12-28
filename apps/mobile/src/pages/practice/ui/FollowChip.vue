<script setup lang="ts">
// The "Follow playhead" chip (DESIGN.md, Practice sheet gestures), as on
// web: shown while the learner has scrolled the music away from following
// playback; a card pill with an accent locate icon and label, and a small
// chevron pointing to where the playhead is. Pressing it follows again.
// Place playhead stands before it: pressed, it asks for a measure, the next
// tap on the music puts the playhead there, and Cancel takes the place of
// Follow playhead meanwhile.
import { usePressed } from '@/shared/lib/pressed'
import { Icon } from '@/shared/ui/icon'

defineProps<{ side?: 'up' | 'down' | 'left' | 'right' }>()
const placing = defineModel<boolean>('placing', { default: false })
const emit = defineEmits<{ press: [] }>()
const { pressed, onTouch } = usePressed()
const { pressed: placePressed, onTouch: onPlaceTouch } = usePressed()

function press() {
  if (placing.value) placing.value = false
  else emit('press')
}
</script>

<template>
  <StackLayout orientation="horizontal">
    <StackLayout
      orientation="horizontal"
      :class="[
        'follow-chip',
        'follow-chip-place',
        {
          'follow-chip-placing': placing,
          'follow-chip-pressed': placePressed && !placing,
        },
      ]"
      accessible="true"
      accessibilityRole="button"
      :accessibilityLabel="placing ? 'Tap a measure' : 'Place playhead'"
      @tap="placing = !placing"
      @touch="onPlaceTouch"
    >
      <Icon name="pointer" :size="18" class="follow-chip-glyph" />
      <Label
        :text="placing ? 'Tap a measure' : 'Place playhead'"
        class="follow-chip-label"
      />
    </StackLayout>
    <StackLayout
      orientation="horizontal"
      :class="['follow-chip', { 'follow-chip-pressed': pressed }]"
      accessible="true"
      accessibilityRole="button"
      :accessibilityLabel="placing ? 'Cancel' : 'Follow playhead'"
      @tap="press"
      @touch="onTouch"
    >
      <Label
        v-if="placing"
        text="Cancel"
        class="follow-chip-label follow-chip-cancel"
      />
      <template v-else>
        <Icon name="locate-fixed" :size="18" class="follow-chip-glyph" />
        <Label text="Follow playhead" class="follow-chip-label" />
        <Icon
          v-if="side"
          :name="`chevron-${side}`"
          :size="16"
          class="follow-chip-side"
        />
      </template>
    </StackLayout>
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
.follow-chip-placing {
  border-color: var(--accent);
  background-color: var(--accent);
}
.follow-chip-placing .follow-chip-glyph,
.follow-chip-placing .follow-chip-label {
  color: var(--on-accent);
}
.follow-chip-place {
  margin-right: 8;
}
.follow-chip-cancel {
  margin-left: 0;
  color: var(--ink);
}
</style>
